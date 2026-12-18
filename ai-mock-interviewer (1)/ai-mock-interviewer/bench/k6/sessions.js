// Concurrent interview sessions: create -> answer each question (SSE stream) -> read detail + summary.
//
//   RATE_LIMIT_PER_MIN=100000 bun run apps/api/src/index.ts     # raise the per-user cap for the test
//   k6 run -e API=http://localhost:4000 -e VUS=25 bench/k6/sessions.js
//
// IMPORTANT: with LLM_PROVIDER=mock this measures backend overhead only. Quote LLM-backed numbers only
// from a run against a real model, and note the provider/model next to them.
import http from "k6/http";
import { check, sleep } from "k6";
import { Trend, Rate } from "k6/metrics";

const API = __ENV.API || "http://localhost:4000";
const PEAK_VUS = Number(__ENV.VUS || 25);
const USERS = Math.min(PEAK_VUS, 20);
const ROLES = ["backend", "frontend", "fullstack", "data-ml", "devops"];
const ANSWER = "I would start by clarifying requirements, then explain the main trade-offs, mention caching, indexing, retries with idempotency, monitoring and a rollback plan, and finish with a concrete example from a past project.";

const ttft = new Trend("answer_ttft_ms", true); // server-reported time to first feedback token
const completed = new Rate("session_completed");

export const options = {
  scenarios: {
    sessions: {
      executor: "ramping-vus",
      stages: [
        { duration: "10s", target: Math.ceil(PEAK_VUS / 2) },
        { duration: "40s", target: PEAK_VUS },
        { duration: "10s", target: 0 },
      ],
    },
  },
  thresholds: {
    "http_req_duration{name:read}": ["p(95)<500"],
    session_completed: ["rate>0.95"],
    http_req_failed: ["rate<0.02"],
  },
  summaryTrendStats: ["avg", "med", "p(90)", "p(95)", "p(99)", "max"],
};

export function setup() {
  const json = { headers: { "Content-Type": "application/json" } };
  const run = Date.now();
  const tokens = [];
  for (let i = 0; i < USERS; i++) {
    const body = JSON.stringify({ email: `bench+${run}-${i}@example.com`, password: "benchmark-pass-1" });
    const res = http.post(`${API}/auth/register`, body, json);
    if (res.status !== 200) throw new Error(`register failed: ${res.status} ${res.body}`);
    tokens.push(res.json("token"));
  }
  return { tokens };
}

export default function (data) {
  const token = data.tokens[(__VU - 1) % data.tokens.length];
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

  const created = http.post(
    `${API}/interviews`,
    JSON.stringify({ role: ROLES[__ITER % ROLES.length], level: "mid", numQuestions: 2 }),
    { headers, tags: { name: "create" } },
  );
  if (!check(created, { "interview created": (r) => r.status === 200 })) {
    completed.add(false);
    return;
  }
  const interview = created.json();

  let ok = true;
  for (const q of interview.questions) {
    const res = http.post(`${API}/interviews/${interview.id}/questions/${q.id}/answer`, JSON.stringify({ answer: ANSWER }), { headers, tags: { name: "answer" } });
    const done = res.status === 200 && res.body.includes("event: done");
    ok = ok && done;
    const m = /"ttftMs":(\d+)/.exec(res.body || "");
    if (m) ttft.add(Number(m[1]));
  }
  http.get(`${API}/interviews/${interview.id}`, { headers, tags: { name: "read" } });
  http.get(`${API}/interviews/${interview.id}/summary`, { headers, tags: { name: "read" } });
  http.get(`${API}/interviews`, { headers, tags: { name: "read" } });
  completed.add(ok);
  sleep(0.5);
}

export function handleSummary(data) {
  return { "bench/results/k6-sessions.json": JSON.stringify(data, null, 2) };
}
