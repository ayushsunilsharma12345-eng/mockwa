import type { Level } from "../config.ts";
import type { LLM } from "../llm/types.ts";
import { llmDuration, llmErrors } from "../metrics.ts";
import { listTopics, retrieveReferences } from "../rag/retrieve.ts";
import { extractJson } from "./json.ts";
import { questionMessages } from "./prompts.ts";
import { fromReference, mapLimit, parseGenerated, pickTopics, type GeneratedQuestion } from "./question-parse.ts";

async function generateOne(llm: LLM, p: { role: string; level: Level; topic: string }): Promise<GeneratedQuestion> {
  const refs = await retrieveReferences(llm, { ...p, k: 4 });
  if (refs.length === 0) throw new Error(`The knowledge base has no questions for role "${p.role}". Run \`bun run seed\` first.`);
  const sourceIds = refs.map((r) => r.id);

  const started = performance.now();
  try {
    const raw = await llm.complete(questionMessages({ ...p, references: refs }), { json: true, temperature: 0.7, maxTokens: 500 });
    const parsed = parseGenerated(extractJson(raw), p.topic, sourceIds);
    if (parsed) return parsed;
    llmErrors.inc({ op: "generate" }); // model replied but the output failed validation
  } catch {
    llmErrors.inc({ op: "generate" });
  } finally {
    llmDuration.observe({ op: "generate" }, (performance.now() - started) / 1000);
  }
  return fromReference(refs[0], sourceIds); // never leave the candidate without a question
}

/** RAG question generation: retrieve similar reference questions per topic, then have the LLM write a tailored one. */
export async function generateQuestions(llm: LLM, p: { role: string; level: Level; topics?: string[]; count: number }): Promise<GeneratedQuestion[]> {
  const topics = pickTopics(await listTopics(p.role), p.topics, p.count);
  const generated = await mapLimit(topics, 3, (topic) => generateOne(llm, { role: p.role, level: p.level, topic }));
  const seen = new Set<string>();
  return generated.filter((q) => (seen.has(q.text) ? false : (seen.add(q.text), true)));
}
