# Architecture

```
 Browser (SolidStart)                       Elysia API (Bun)                        Postgres (Neon) + pgvector
 ┌──────────────────┐   POST /interviews    ┌────────────────────────┐   cosine kNN   ┌──────────────────────┐
 │ setup form       │ ────────────────────► │ 1. embed role+topic    │ ─────────────► │ questions (embedding)│
 │ interview room   │                       │ 2. retrieve top-k refs │ ◄───────────── │  HNSW vector index   │
 │ summary report   │ ◄──────────────────── │ 3. LLM writes question │                └──────────────────────┘
 └──────────────────┘   questions (no rubric)│ 4. store rubric        │ ───────────────► interviews / interview_questions
        │                                    └────────────────────────┘
        │ POST /interviews/:id/questions/:qid/answer
        ▼
 ┌──────────────────────────────────────────────────────────────────┐
 │  scoreAnswer()  ── JSON rubric scoring (temperature 0) ──┐        │
 │  streamFeedback() ── token stream ──► SSE `token` events │ parallel │
 │                                                          ▼        │
 │  SSE: token… → score (rubric result) → done {ttftMs,totalMs}      │──► answers (+ttft, provider, model)
 └──────────────────────────────────────────────────────────────────┘
```

## Retrieval-augmented question generation
1. The knowledge base (`apps/api/data/questions.json`, loadable with `bun run seed`) holds reference questions, each
   with rubric **key points**. Text `topic + prompt + keyPoints` is embedded and stored in a `vector(N)` column with an
   HNSW cosine index.
2. For each interview slot the API embeds `"{level} {role} interview question about {topic}"`, filters by role and
   fetches the nearest `k=4` references (`1 - cosine_distance` similarity).
3. The LLM receives those references **as guidance only** and writes a new question plus 3-6 key points as JSON. The
   output is validated (`parseGenerated`); if the model fails or returns junk, the best reference is used verbatim so a
   candidate never ends up without a question.

## Scoring rubric
The model only judges *evidence*: for each key point `yes | partial | no`, and four 0-5 dimensions (correctness,
completeness, clarity, depth). The **overall score is computed in code**, never taken from the model:

`overall = 100 × (0.40·coverage + 0.25·correctness/5 + 0.15·completeness/5 + 0.10·clarity/5 + 0.10·depth/5)`

where `coverage = (yes + 0.5·partial) / #points`. Weights live in `services/rubric.ts`.

## Streaming design
- The answer endpoint returns `text/event-stream` built from a `ReadableStream`.
- Rubric scoring and feedback generation start **at the same time**; tokens stream while the score is still being
  computed, and the `score` event is sent when both are done. Time-to-first-token is measured server-side (request
  start → first LLM token) and stored per answer.
- A client disconnect aborts the upstream LLM request.

## Security and cost controls
- Candidate text is untrusted: it is wrapped in delimiter tags, delimiter look-alikes are neutralised, the system prompt
  says to ignore instructions inside `<answer>`, and the model's output is validated/clamped. This reduces, but cannot
  eliminate, prompt-injection risk - keep the server-side overall computation and never trust model arithmetic.
- Rubric key points are not returned to the candidate until the question is answered.
- Per-user sliding-window rate limit on LLM-backed endpoints (`RATE_LIMIT_PER_MIN`; per-process, use Redis for
  multiple instances). Input length is capped at 6,000 characters.
- Passwords hashed with Bun's argon2id; JWT (7-day) for sessions.

## Design decisions (good interview answers)
| Decision | Why | Trade-off |
|---|---|---|
| pgvector in the same Postgres | One datastore, transactional, filter by role in SQL | Not as scalable as a dedicated vector DB at very large scale |
| LLM provider abstraction | Swap OpenAI-compatible endpoints, run local models, test offline | Lowest common denominator feature set |
| Score computed in code | Deterministic, auditable, weights are tunable | Depends on the model's per-point judgments |
| LLM-as-judge + human-agreement harness | Quality is measured, not assumed | Needs hand-graded samples (the expensive part) |
| SSE over WebSocket | One-way token stream, plain HTTP, auto-proxy friendly | POST + fetch streaming instead of `EventSource` |

## Honest limitations
- `LLM_PROVIDER=mock` is a keyword-overlap stand-in for development and tests. It is **not AI** and must never be used
  for quality or latency claims (the stats code excludes its rows).
- The shipped knowledge base is a 30-question starter set. Scale it (`bun run seed your.json`) before quoting a size.
- The agreement figure is only meaningful once you add real human-graded samples (>= 30) and run `bun run eval`.
- The code was written without being executed end to end in the authoring environment (no network, Docker or Bun
  there): the pure logic and the test files were run under Node; the rest was syntax-checked only. Expect a short
  first-run debugging pass.
