import client from "prom-client";

export const registry = new client.Registry();
client.collectDefaultMetrics({ register: registry });

export const httpDuration = new client.Histogram({
  name: "http_request_duration_seconds", help: "HTTP request latency",
  labelNames: ["method", "route", "status"] as const,
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10], registers: [registry],
});
export const httpTotal = new client.Counter({
  name: "http_requests_total", help: "Total HTTP requests",
  labelNames: ["method", "route", "status"] as const, registers: [registry],
});
export const llmFirstToken = new client.Histogram({
  name: "llm_first_token_seconds", help: "Time from request start to the first streamed feedback token",
  buckets: [0.05, 0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 5, 10], registers: [registry],
});
export const llmDuration = new client.Histogram({
  name: "llm_operation_duration_seconds", help: "LLM-backed operation latency",
  labelNames: ["op"] as const, // generate | score | feedback | embed
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 30], registers: [registry],
});
export const llmErrors = new client.Counter({
  name: "llm_errors_total", help: "LLM call failures", labelNames: ["op"] as const, registers: [registry],
});
export const ragDuration = new client.Histogram({
  name: "rag_retrieval_duration_seconds", help: "Vector retrieval latency (embed + pgvector query)",
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5], registers: [registry],
});
export const interviewsCreated = new client.Counter({ name: "interviews_created_total", help: "Interviews created", registers: [registry] });
export const answersEvaluated = new client.Counter({ name: "answers_evaluated_total", help: "Answers evaluated", registers: [registry] });
export const activeStreams = new client.Gauge({ name: "active_sse_streams", help: "Open feedback streams", registers: [registry] });
