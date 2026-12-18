import { asc, cosineDistance, eq, sql } from "drizzle-orm";
import { db, schema } from "../db/client.ts";
import type { LLM } from "../llm/types.ts";
import { ragDuration } from "../metrics.ts";

export interface Retrieved {
  id: string;
  slug: string;
  prompt: string;
  topic: string;
  difficulty: string;
  keyPoints: string[];
  similarity: number;
}

/** Embed the interview context and fetch the nearest reference questions for the role (pgvector cosine). */
export async function retrieveReferences(llm: LLM, p: { role: string; level: string; topic: string; k?: number }): Promise<Retrieved[]> {
  const started = performance.now();
  const [vec] = await llm.embed([`${p.level} ${p.role} interview question about ${p.topic}`]);
  const distance = cosineDistance(schema.questions.embedding, vec);
  const rows = await db
    .select({
      id: schema.questions.id,
      slug: schema.questions.slug,
      prompt: schema.questions.prompt,
      topic: schema.questions.topic,
      difficulty: schema.questions.difficulty,
      keyPoints: schema.questions.keyPoints,
      similarity: sql<number>`1 - (${distance})`,
    })
    .from(schema.questions)
    .where(eq(schema.questions.role, p.role))
    .orderBy(asc(distance))
    .limit(p.k ?? 4);
  ragDuration.observe((performance.now() - started) / 1000);
  return rows.map((r) => ({ ...r, similarity: Number(r.similarity) }));
}

export async function listTopics(role: string): Promise<string[]> {
  const rows = await db.selectDistinct({ topic: schema.questions.topic }).from(schema.questions).where(eq(schema.questions.role, role));
  return rows.map((r) => r.topic);
}

export async function countQuestions(): Promise<number> {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.questions);
  return row.n;
}
