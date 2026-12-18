import { Elysia, t } from "elysia";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { config } from "../config.ts";
import { db, schema } from "../db/client.ts";
import { authPlugin } from "../auth/rbac.ts";
import { getLLM } from "../llm/index.ts";
import { activeStreams, answersEvaluated, interviewsCreated, llmDuration, llmErrors, llmFirstToken } from "../metrics.ts";
import { scoreAnswer, streamFeedback } from "../services/evaluator.ts";
import { generateQuestions } from "../services/interviewer.ts";
import { SlidingWindowLimiter } from "../services/ratelimit.ts";
import type { Evaluation } from "../services/rubric.ts";
import { summarize, type AnsweredQuestion } from "../services/summary.ts";

const limiter = new SlidingWindowLimiter(config.rateLimitPerMin, 60_000);
const enc = new TextEncoder();

const roleT = t.Union([t.Literal("backend"), t.Literal("frontend"), t.Literal("fullstack"), t.Literal("data-ml"), t.Literal("devops")]);
const levelT = t.Union([t.Literal("junior"), t.Literal("mid"), t.Literal("senior")]);

async function ownedInterview(id: string, userId: string) {
  return db.query.interviews.findFirst({ where: and(eq(schema.interviews.id, id), eq(schema.interviews.userId, userId)) });
}

async function maybeComplete(interviewId: string) {
  const [row] = await db
    .select({ total: sql<number>`count(${schema.interviewQuestions.id})::int`, answered: sql<number>`count(${schema.answers.id})::int` })
    .from(schema.interviewQuestions)
    .leftJoin(schema.answers, eq(schema.answers.interviewQuestionId, schema.interviewQuestions.id))
    .where(eq(schema.interviewQuestions.interviewId, interviewId));
  if (row.total > 0 && row.answered >= row.total)
    await db.update(schema.interviews).set({ status: "completed", completedAt: new Date() }).where(eq(schema.interviews.id, interviewId));
}

async function loadAnswered(interviewId: string): Promise<AnsweredQuestion[]> {
  const rows = await db
    .select({ position: schema.interviewQuestions.position, topic: schema.interviewQuestions.topic, text: schema.interviewQuestions.text, overall: schema.answers.overall, evaluation: schema.answers.evaluation })
    .from(schema.interviewQuestions)
    .innerJoin(schema.answers, eq(schema.answers.interviewQuestionId, schema.interviewQuestions.id))
    .where(eq(schema.interviewQuestions.interviewId, interviewId));
  return rows.map((r) => ({ ...r, evaluation: r.evaluation as Evaluation }));
}

export const interviewRoutes = new Elysia({ prefix: "/interviews" })
  .use(authPlugin)
  .onBeforeHandle(({ user, status }) => {
    if (!user) return status(401, { error: "Authentication required" });
  })

  // ---- create: RAG retrieval + LLM question generation -------------------------------------
  .post(
    "/",
    async ({ body, user, status, set }) => {
      const rl = limiter.check(user!.id);
      if (!rl.ok) {
        set.headers["retry-after"] = String(Math.ceil(rl.retryAfterMs / 1000));
        return status(429, { error: "Too many requests, slow down." });
      }
      const started = performance.now();
      let generated;
      try {
        generated = await generateQuestions(getLLM(), { role: body.role, level: body.level, topics: body.topics, count: body.numQuestions });
      } catch (err) {
        llmErrors.inc({ op: "generate" });
        console.error("question generation failed", err);
        return status(503, { error: err instanceof Error ? err.message : "Could not generate questions" });
      }
      if (generated.length === 0) return status(503, { error: "No questions could be generated for this role." });

      const generationMs = Math.round(performance.now() - started);
      const [interview] = await db
        .insert(schema.interviews)
        .values({ userId: user!.id, role: body.role, level: body.level, numQuestions: generated.length, generationMs })
        .returning();
      const rows = await db
        .insert(schema.interviewQuestions)
        .values(generated.map((q, i) => ({ interviewId: interview.id, position: i + 1, text: q.text, topic: q.topic, difficulty: q.difficulty, keyPoints: q.keyPoints, sourceQuestionIds: q.sourceQuestionIds })))
        .returning();
      interviewsCreated.inc();
      // Key points are the rubric: never sent to the candidate before they answer.
      return {
        id: interview.id, role: interview.role, level: interview.level, generationMs,
        questions: rows.sort((a, b) => a.position - b.position).map((q) => ({ id: q.id, position: q.position, text: q.text, topic: q.topic, difficulty: q.difficulty })),
      };
    },
    {
      body: t.Object({
        role: roleT,
        level: levelT,
        topics: t.Optional(t.Array(t.String({ maxLength: 80 }), { maxItems: 10 })),
        numQuestions: t.Integer({ minimum: 1, maximum: 10 }),
      }),
    },
  )

  // ---- list ---------------------------------------------------------------------------------
  .get("/", async ({ user }) => {
    const list = await db.select().from(schema.interviews).where(eq(schema.interviews.userId, user!.id)).orderBy(desc(schema.interviews.createdAt)).limit(50);
    if (list.length === 0) return { interviews: [] };
    const stats = await db
      .select({
        interviewId: schema.interviewQuestions.interviewId,
        answered: sql<number>`count(${schema.answers.id})::int`,
        average: sql<number>`coalesce(avg(${schema.answers.overall}), 0)::float`,
      })
      .from(schema.interviewQuestions)
      .leftJoin(schema.answers, eq(schema.answers.interviewQuestionId, schema.interviewQuestions.id))
      .where(inArray(schema.interviewQuestions.interviewId, list.map((i) => i.id)))
      .groupBy(schema.interviewQuestions.interviewId);
    const byId = new Map(stats.map((s) => [s.interviewId, s]));
    return {
      interviews: list.map((i) => ({
        id: i.id, role: i.role, level: i.level, status: i.status, numQuestions: i.numQuestions, createdAt: i.createdAt,
        answered: byId.get(i.id)?.answered ?? 0, averageOverall: Math.round((byId.get(i.id)?.average ?? 0) * 10) / 10,
      })),
    };
  })

  // ---- detail (rubric key points are revealed only for answered questions) -------------------
  .get("/:id", async ({ params, user, status }) => {
    const interview = await ownedInterview(params.id, user!.id);
    if (!interview) return status(404, { error: "Interview not found" });
    const qs = await db.select().from(schema.interviewQuestions).where(eq(schema.interviewQuestions.interviewId, interview.id)).orderBy(asc(schema.interviewQuestions.position));
    const ans = qs.length ? await db.select().from(schema.answers).where(inArray(schema.answers.interviewQuestionId, qs.map((q) => q.id))) : [];
    const byQ = new Map(ans.map((a) => [a.interviewQuestionId, a]));
    return {
      id: interview.id, role: interview.role, level: interview.level, status: interview.status,
      questions: qs.map((q) => {
        const a = byQ.get(q.id);
        return {
          id: q.id, position: q.position, text: q.text, topic: q.topic, difficulty: q.difficulty,
          answer: a ? { text: a.answer, overall: a.overall, evaluation: a.evaluation as Evaluation, feedback: a.feedback } : null,
        };
      }),
    };
  })

  // ---- summary ------------------------------------------------------------------------------
  .get("/:id/summary", async ({ params, user, status }) => {
    const interview = await ownedInterview(params.id, user!.id);
    if (!interview) return status(404, { error: "Interview not found" });
    return summarize(await loadAnswered(interview.id), interview.numQuestions);
  })

  // ---- answer: scoring runs concurrently with streamed feedback (Server-Sent Events) --------
  .post(
    "/:id/questions/:qid/answer",
    async ({ params, body, user, status, set }) => {
      const rl = limiter.check(user!.id);
      if (!rl.ok) {
        set.headers["retry-after"] = String(Math.ceil(rl.retryAfterMs / 1000));
        return status(429, { error: "Too many requests, slow down." });
      }
      const interview = await ownedInterview(params.id, user!.id);
      if (!interview) return status(404, { error: "Interview not found" });
      const question = await db.query.interviewQuestions.findFirst({
        where: and(eq(schema.interviewQuestions.id, params.qid), eq(schema.interviewQuestions.interviewId, interview.id)),
      });
      if (!question) return status(404, { error: "Question not found" });
      if (await db.query.answers.findFirst({ where: eq(schema.answers.interviewQuestionId, question.id) }))
        return status(409, { error: "This question has already been answered" });

      const llm = getLLM();
      const input = { question: question.text, keyPoints: question.keyPoints, answer: body.answer };
      const started = performance.now();
      const scoring = scoreAnswer(llm, input); // starts immediately, in parallel with the feedback stream
      scoring.catch(() => {}); // surfaced below; avoids an unhandled rejection if the client disconnects first
      const abort = new AbortController();

      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          activeStreams.inc();
          const send = (event: string, data: unknown) => {
            try {
              controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
            } catch {
              /* client went away */
            }
          };
          let feedback = "";
          let ttftMs: number | null = null;
          try {
            for await (const token of streamFeedback(llm, input, abort.signal)) {
              if (ttftMs === null) {
                ttftMs = Math.round(performance.now() - started);
                llmFirstToken.observe(ttftMs / 1000);
              }
              feedback += token;
              send("token", { t: token });
            }
            llmDuration.observe({ op: "feedback" }, (performance.now() - started) / 1000);
            const evaluation = await scoring;
            const totalMs = Math.round(performance.now() - started);
            await db
              .insert(schema.answers)
              .values({ interviewQuestionId: question.id, userId: user!.id, answer: body.answer, evaluation, overall: evaluation.overall, feedback, ttftMs, totalMs, llmProvider: llm.name, llmModel: llm.model })
              .onConflictDoNothing();
            answersEvaluated.inc();
            await maybeComplete(interview.id);
            send("score", { evaluation });
            send("done", { ttftMs, totalMs, overall: evaluation.overall });
          } catch (err) {
            llmErrors.inc({ op: "feedback" });
            console.error("answer evaluation failed", err);
            send("error", { message: "Evaluation failed, please try again." });
          } finally {
            activeStreams.dec();
            try {
              controller.close();
            } catch {
              /* already closed */
            }
          }
        },
        cancel() {
          abort.abort();
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "X-Accel-Buffering": "no",
          "Access-Control-Allow-Origin": config.webUrl,
          Vary: "Origin",
        },
      });
    },
    { body: t.Object({ answer: t.String({ minLength: 1, maxLength: 6000 }) }) },
  );
