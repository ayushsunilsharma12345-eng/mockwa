import type { LLM } from "../llm/types.ts";
import { llmDuration, llmErrors } from "../metrics.ts";
import { extractJson } from "./json.ts";
import { feedbackMessages, scoreMessages } from "./prompts.ts";
import { normalizeEvaluation, type Evaluation } from "./rubric.ts";

export interface EvalInput {
  question: string;
  keyPoints: string[];
  answer: string;
}

/** Structured rubric scoring (temperature 0). Retries once if the model returns malformed JSON. */
export async function scoreAnswer(llm: LLM, input: EvalInput): Promise<Evaluation> {
  const started = performance.now();
  let lastError: unknown;
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const raw = await llm.complete(scoreMessages(input), { json: true, temperature: 0, maxTokens: 600 });
        return normalizeEvaluation(extractJson(raw), input.keyPoints);
      } catch (err) {
        lastError = err;
      }
    }
    llmErrors.inc({ op: "score" });
    throw lastError instanceof Error ? lastError : new Error("scoring failed");
  } finally {
    llmDuration.observe({ op: "score" }, (performance.now() - started) / 1000);
  }
}

/** Streams coach-style feedback tokens. */
export const streamFeedback = (llm: LLM, input: EvalInput, signal?: AbortSignal) =>
  llm.stream(feedbackMessages(input), { temperature: 0.3, maxTokens: 300, signal });
