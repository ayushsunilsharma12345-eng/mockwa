// Enables the pgvector extension (Neon: run once; the local docker-compose does this automatically).
import { sql } from "./client.ts";

await sql`CREATE EXTENSION IF NOT EXISTS vector`;
console.log("pgvector extension ready");
await sql.end();
