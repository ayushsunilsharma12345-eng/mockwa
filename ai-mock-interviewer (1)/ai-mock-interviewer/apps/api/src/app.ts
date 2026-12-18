import { Elysia } from "elysia";
import { cors } from "@elysiajs/cors";
import { sql } from "drizzle-orm";
import { config } from "./config.ts";
import { db } from "./db/client.ts";
import { getLLM } from "./llm/index.ts";
import { httpDuration, httpTotal, registry } from "./metrics.ts";
import { adminRoutes } from "./routes/admin.ts";
import { authRoutes } from "./routes/auth.ts";
import { interviewRoutes } from "./routes/interviews.ts";

/** Built without .listen() so it can also be mounted by a serverless adapter (see README). */
export const app = new Elysia()
  .use(cors({ origin: config.webUrl, allowedHeaders: ["Content-Type", "Authorization"] }))
  .derive({ as: "global" }, () => ({ startedAt: performance.now() }))
  .onAfterResponse({ as: "global" }, ({ request, set, route, startedAt }) => {
    if (route === "/metrics") return;
    const labels = { method: request.method, route: route || "unmatched", status: String(set.status ?? 200) };
    httpTotal.inc(labels);
    httpDuration.observe(labels, (performance.now() - startedAt) / 1000);
  })
  .get("/health", async () => {
    const pg = await db.execute(sql`select 1`).then(() => "ok", () => "down");
    const llm = getLLM();
    return { ok: pg === "ok", postgres: pg, llm: { provider: llm.name, model: llm.model, isMock: llm.isMock } };
  })
  .get("/metrics", async ({ set }) => {
    set.headers["content-type"] = registry.contentType;
    return registry.metrics();
  })
  .use(authRoutes)
  .use(interviewRoutes)
  .use(adminRoutes);

export type App = typeof app;
