/**
 * Collects real measurements into bench/results/RESUME_VALUES.md, in the order of the AI Mock Interviewer
 * bullets on the resume. Anything it cannot measure is marked NOT MEASURED (never estimated).
 *
 *   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD=... bun run bench
 *
 * Inputs: eval/results.json (bun run eval), bench/results/k6-sessions.json (k6), the running API.
 */
const API = process.env.API_URL ?? "http://localhost:4000";
const NA = "NOT MEASURED";

const readJson = async (p: string): Promise<any | null> => { try { return await Bun.file(p).json(); } catch { return null; } };
const k6 = (s: any, metric: string, stat: string): number | null => {
  const m = s?.metrics?.[metric];
  const v = m?.values?.[stat] ?? m?.[stat];
  return typeof v === "number" ? v : null;
};
const fmt = (v: number | null | undefined, d = 0, unit = "") => (v === null || v === undefined ? NA : `${v.toFixed(d)}${unit}`);

const health = await fetch(`${API}/health`).then((r) => r.json()).catch(() => null) as { llm?: { provider: string; model: string; isMock: boolean } } | null;
const isMock = health?.llm?.isMock ?? true;
const llmLabel = health?.llm ? `${health.llm.provider}/${health.llm.model}` : "unknown";

let stats: any = null;
if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  const login = await fetch(`${API}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }) }).then((r) => r.json()).catch(() => null) as { token?: string } | null;
  if (login?.token) stats = await fetch(`${API}/admin/stats`, { headers: { Authorization: `Bearer ${login.token}` } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
}

const evalRes = await readJson("eval/results.json");
const sessions = await readJson("bench/results/k6-sessions.json");
const peakVus = sessions?.options?.scenarios?.sessions?.stages?.[1]?.target ?? null;

const mockNote = "Run was against the MOCK model: backend overhead only, not LLM latency.";
const rows: [string, string, string][] = [
  ["Questions in the RAG knowledge base", fmt(stats?.questionsInBank), "/admin/stats (needs ADMIN_EMAIL/ADMIN_PASSWORD)"],
  ["Agreement with human grades (±" + (evalRes?.tolerance ?? 10) + " pts)", evalRes && !evalRes.mock ? `${evalRes.withinTolerancePct}%` : evalRes?.mock ? "NOT VALID (mock model)" : NA, evalRes ? `n=${evalRes.n} samples, model ${evalRes.model}; MAE ${evalRes.mae}, Pearson ${evalRes.pearson}, Spearman ${evalRes.spearman}, bias ${evalRes.bias}` : "bun run eval after adding >= 30 human-graded answers"],
  ["Samples graded by humans", evalRes ? String(evalRes.n) : NA, evalRes && evalRes.n < 30 ? "Fewer than 30: too few to quote" : "eval/results.json"],
  ["Time to first token p50 (real LLM, real users)", fmt(stats?.real?.ttftP50Ms, 0, " ms"), "answers.ttft_ms, mock and bench users excluded"],
  ["Time to first token p95 (real LLM, real users)", fmt(stats?.real?.ttftP95Ms, 0, " ms"), "same source; also model " + llmLabel],
  ["Load-test TTFT p95 (this run)", isMock ? NA : fmt(k6(sessions, "answer_ttft_ms", "p(95)"), 0, " ms"), isMock ? mockNote : "k6 answer_ttft_ms"],
  ["Backend API p95 latency (non-LLM endpoints)", fmt(k6(sessions, "http_req_duration{name:read}", "p(95)"), 0, " ms"), isMock ? mockNote : "k6, endpoints tagged name:read"],
  ["Concurrent sessions (peak VUs) for that p95", fmt(peakVus), "k6 profile peak"],
  ["Answer endpoint p95, whole stream (this run)", fmt(k6(sessions, "http_req_duration{name:answer}", "p(95)"), 0, " ms"), isMock ? mockNote : "k6, includes LLM time"],
  ["Interviews completed by real users", fmt(stats?.real?.completedInterviews), "Excludes bench+...@example.com accounts"],
  ["Real users with a completed interview", fmt(stats?.real?.usersWithCompletedInterviews), "Excludes bench accounts"],
];

const md = [
  "# Measured values for the AI Mock Interviewer bullets",
  "",
  `Generated ${new Date().toISOString()}. API LLM: ${llmLabel}${isMock ? " (MOCK)" : ""}.`,
  "Quote only values that show a number; anything NOT MEASURED/NOT VALID must be measured first (or the bullet reworded).",
  "",
  "| Resume placeholder | Value | Source / caveat |",
  "|---|---|---|",
  ...rows.map(([a, b, c]) => `| ${a} | ${b} | ${c} |`),
  "",
].join("\n");
await Bun.write("bench/results/RESUME_VALUES.md", md);
console.log(md);
