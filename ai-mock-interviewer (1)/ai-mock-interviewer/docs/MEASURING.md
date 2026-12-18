# Measuring the resume parameters

Every number must come from your own runs with a **real model** - never from `LLM_PROVIDER=mock`.

## 1. Knowledge base size
Load your full question set: `bun run seed path/to/questions.json` (same schema as `apps/api/data/questions.json`,
>= 3 key points each). `/admin/stats` reports `questionsInBank`.

## 2. Agreement with human grades
1. `cp eval/human_graded.template.json eval/human_graded.json`, delete the `_example` entry.
2. Collect **>= 30** genuine answers (friends, classmates, or yourself answering at different quality levels).
3. Grade each answer 0-100 yourself **before** looking at AI scores; two graders averaged is better.
4. Configure a real model in `.env`, then `bun run eval`. It prints and saves (`eval/results.json`):
   % within ±10 points of the human grade, MAE, bias, Pearson and Spearman.
5. Quote the definition with the number: "within ±10 points of human grades on N answers".

## 3. Streaming latency (time to first token)
Use the app with the real model (several sessions, different times of day). Each answer stores `ttft_ms`.
`/admin/stats` returns p50/p95 over real-model answers from non-bench accounts.

## 4. Backend latency at N concurrent sessions
```bash
RATE_LIMIT_PER_MIN=100000 bun run dev:api          # raise the per-user cap for the test only
k6 run -e API=http://localhost:4000 -e VUS=25 bench/k6/sessions.js
```
The `name:read` endpoints (no LLM) give the backend's own p95. State the VU count with it. With a real model the
`create`/`answer` p95 include provider latency (and cost money / hit provider rate limits - keep VUS modest).

## 5. Real usage
"Completed N interview sessions with N users during testing" must be real people. Ask testers to sign up and finish
interviews on the deployed app; `bench+...@example.com` load-test accounts are excluded automatically.

## 6. Collect everything
```bash
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD=... bun run bench    # writes bench/results/RESUME_VALUES.md
```
(Make yourself admin first: `UPDATE users SET role = 'admin' WHERE email = 'you@example.com';`)
