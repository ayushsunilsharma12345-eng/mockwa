/**
 * Load the RAG knowledge base:   bun run seed [path/to/questions.json]
 * Uses the configured embedding model (LLM_PROVIDER). Re-running updates existing questions by slug.
 */
import { readFile } from "node:fs/promises";
import { sql } from "../src/db/client.ts";
import { getLLM } from "../src/llm/index.ts";
import { ingest } from "../src/rag/ingest.ts";
import { validateSeeds } from "../src/rag/seed-schema.ts";

const file = process.argv[2] ?? new URL("../data/questions.json", import.meta.url).pathname;
const seeds = validateSeeds(JSON.parse(await readFile(file, "utf8")));
const llm = getLLM();
if (llm.isMock) console.warn("⚠ LLM_PROVIDER=mock: embeddings are keyword hashes, fine for development but not for real retrieval quality.");

const n = await ingest(llm, seeds);
console.log(`Ingested ${n} questions from ${file}`);
await sql.end();
