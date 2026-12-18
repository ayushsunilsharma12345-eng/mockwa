# AI Mock Interviewer

Practice technical interviews: role-specific questions are **generated with retrieval-augmented generation** over a
pgvector question bank, answers are **scored against a rubric** by an LLM, and feedback **streams in real time**.

**Stack:** TypeScript · Elysia (Bun) · SolidStart · Tailwind CSS v4 · Neon Postgres + pgvector · Drizzle ORM ·
OpenAI-compatible LLM API · SSE streaming · k6 · Vercel

Design, scoring formula and trade-offs: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Quick start

Prerequisites: [Bun](https://bun.sh) >= 1.2, Docker.

```bash
bun install
docker compose up -d                          # Postgres 16 + pgvector on :5433
cp .env.example .env                          # Bun loads .env from the repo root
echo "VITE_API_URL=http://localhost:4000" > apps/web/.env

bun run db:push                               # create tables (Drizzle)
bun run seed                                  # embed + load the 30-question starter knowledge base

bun run dev:api                               # http://localhost:4000
bun run dev:web                               # http://localhost:4001
```

It runs offline with `LLM_PROVIDER=mock`. For real AI, edit `.env`:

```
LLM_PROVIDER=openai-compatible
LLM_BASE_URL=https://api.openai.com/v1      # or Groq / Together / a local Ollama / vLLM server
LLM_API_KEY=...
LLM_MODEL=gpt-4o-mini
EMBEDDING_MODEL=text-embedding-3-small
EMBEDDING_DIM=1536
```
After changing the embedding model or dimension, recreate the `questions` table and re-run `bun run seed`.
On Neon, run `bun run db:init` once to enable the `vector` extension (the local compose does it automatically).

## Scripts

| Command | What it does |
|---|---|
| `bun test` | Unit tests (rubric, prompts, parsing, SSE parser, agreement stats, ...) |
| `bun run typecheck` | `tsc` for API and web |
| `bun run seed [file]` | Embed and upsert knowledge-base questions |
| `bun run eval` | Measure agreement between the AI scorer and your human grades |
| `bun run bench` | Aggregate benchmark output into `bench/results/RESUME_VALUES.md` |
| `bash scripts/push-to-github.sh <repo-url>` | Push this repo and its history |

Measurement walkthrough: [docs/MEASURING.md](docs/MEASURING.md).

## API

| Method | Path | Notes |
|---|---|---|
| POST | `/auth/register`, `/auth/login` | email + password -> JWT |
| POST | `/interviews` | `{role, level, numQuestions, topics?}` -> generated questions (rubric hidden) |
| GET | `/interviews`, `/interviews/:id`, `/interviews/:id/summary` | history, detail, report |
| POST | `/interviews/:id/questions/:qid/answer` | `text/event-stream`: `token`* -> `score` -> `done` |
| GET | `/admin/stats` | admin role: KB size, real usage, TTFT percentiles |
| GET | `/health`, `/metrics` | status incl. active LLM; Prometheus metrics |

Roles: `backend`, `frontend`, `fullstack`, `data-ml`, `devops`. Levels: `junior`, `mid`, `senior`.

## Deployment
- **Web:** SolidStart's Nitro preset is `vercel` (`apps/web/app.config.ts`). Set `VITE_API_URL` to the API URL.
- **API:** any Bun host. `apps/api/src/app.ts` exports the Elysia app without `.listen()` so it can also be mounted by a
  serverless adapter (e.g. Vercel's Bun runtime); streaming responses need a platform that supports them.
  Set `DATABASE_URL` (Neon pooled string), `JWT_SECRET`, `WEB_URL` and the LLM variables.

## Status
Written without being run end to end in its authoring environment (no network/Docker/Bun there). Pure logic and tests
were executed under Node; the rest was syntax-checked. Expect a short first-run debugging pass.
