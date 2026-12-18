import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { config } from "../config.ts";
import * as schema from "./schema.ts";

// Works with local Postgres and with Neon (pooled connection string).
export const sql = postgres(config.databaseUrl, { max: 10, idle_timeout: 20 });
export const db = drizzle(sql, { schema });
export { schema };
