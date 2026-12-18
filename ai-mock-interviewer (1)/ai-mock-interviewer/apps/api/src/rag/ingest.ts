import { db, schema } from "../db/client.ts";
import type { LLM } from "../llm/types.ts";
import type { QuestionSeed } from "./seed-schema.ts";

export const embeddingText = (q: QuestionSeed) => `${q.topic}. ${q.prompt} ${q.keyPoints.join(" ")}`;

/** Embed and upsert knowledge-base questions (idempotent by slug). */
export async function ingest(llm: LLM, seeds: QuestionSeed[], batchSize = 64): Promise<number> {
  let done = 0;
  for (let i = 0; i < seeds.length; i += batchSize) {
    const batch = seeds.slice(i, i + batchSize);
    const vectors = await llm.embed(batch.map(embeddingText));
    for (let j = 0; j < batch.length; j++) {
      const q = batch[j];
      await db
        .insert(schema.questions)
        .values({ ...q, embedding: vectors[j] })
        .onConflictDoUpdate({
          target: schema.questions.slug,
          set: { role: q.role, topic: q.topic, difficulty: q.difficulty, prompt: q.prompt, keyPoints: q.keyPoints, embedding: vectors[j] },
        });
      done++;
    }
  }
  return done;
}
