import { config } from "../config.ts";
import { extractTag } from "../services/prompts.ts";
import type { ChatMessage, CompleteOptions, LLM } from "./types.ts";

function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const STOP = new Set(["the", "a", "an", "and", "or", "of", "to", "in", "for", "with", "is", "are", "how", "what", "do", "you", "it", "that", "this"]);
const words = (t: string) => (t.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => w.length > 1 && !STOP.has(w));

/** Hashed bag-of-words embedding: deterministic, unit length, similar texts get similar vectors. */
export function mockEmbed(text: string, dim = config.llm.embeddingDim): number[] {
  const v = new Array<number>(dim).fill(0);
  for (const w of words(text)) v[fnv1a(w) % dim] += 1;
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  if (norm === 0) v[0] = 1;
  else for (let i = 0; i < dim; i++) v[i] /= norm;
  return v;
}

function coverageOf(point: string, answer: string): "yes" | "partial" | "no" {
  const pw = [...new Set(words(point).filter((w) => w.length >= 4))];
  if (pw.length === 0) return "no";
  const aw = new Set(words(answer));
  const hit = pw.filter((w) => aw.has(w)).length / pw.length;
  return hit >= 0.5 ? "yes" : hit >= 0.25 ? "partial" : "no";
}

function task(messages: ChatMessage[]): string {
  const sys = messages.find((m) => m.role === "system")?.content ?? "";
  return /TASK:(\w+)/.exec(sys)?.[1] ?? "unknown";
}
const userText = (messages: ChatMessage[]) => messages.filter((m) => m.role === "user").map((m) => m.content).join("\n");

/**
 * Offline stand-in used for development and tests. It follows the same prompt contract as a real model but is
 * NOT an AI: scoring is keyword overlap. Never use it to measure scoring quality or latency.
 */
export class MockLLM implements LLM {
  readonly name = "mock";
  readonly model = "mock-v1";
  readonly isMock = true;

  async embed(texts: string[]): Promise<number[][]> {
    return texts.map((t) => mockEmbed(t));
  }

  async complete(messages: ChatMessage[], _opts: CompleteOptions = {}): Promise<string> {
    const user = userText(messages);
    switch (task(messages)) {
      case "generate_question": {
        const refs = JSON.parse(extractTag(user, "references") ?? "[]") as { prompt: string; keyPoints: string[]; difficulty: string; topic: string }[];
        const r = refs[0];
        if (!r) return JSON.stringify({ question: "Describe a system you designed and its trade-offs.", keyPoints: ["Requirements", "Trade-offs", "Scaling"], difficulty: "medium", topic: "design" });
        return JSON.stringify({ question: r.prompt, keyPoints: r.keyPoints, difficulty: r.difficulty, topic: r.topic });
      }
      case "score_answer": {
        const points = JSON.parse(extractTag(user, "key_points") ?? "[]") as string[];
        const answer = extractTag(user, "answer") ?? "";
        const kp = points.map((point) => ({ point, covered: coverageOf(point, answer) }));
        const cov = kp.length ? kp.reduce((s, k) => s + (k.covered === "yes" ? 1 : k.covered === "partial" ? 0.5 : 0), 0) / kp.length : 0;
        const n = words(answer).length;
        return JSON.stringify({
          keyPoints: kp,
          dimensions: {
            correctness: Math.round(cov * 5),
            completeness: Math.round((kp.filter((k) => k.covered !== "no").length / Math.max(kp.length, 1)) * 5),
            clarity: n >= 40 ? 4 : n >= 15 ? 3 : 2,
            depth: n >= 120 ? 4 : n >= 60 ? 3 : 2,
          },
        });
      }
      default:
        return "";
    }
  }

  async *stream(messages: ChatMessage[], _opts: CompleteOptions = {}): AsyncGenerator<string, void, void> {
    const user = userText(messages);
    const points = JSON.parse(extractTag(user, "key_points") ?? "[]") as string[];
    const answer = extractTag(user, "answer") ?? "";
    const missed = points.filter((p) => coverageOf(p, answer) === "no");
    const text =
      `[mock feedback] You covered ${points.length - missed.length} of ${points.length} expected points. ` +
      (missed.length ? `Consider also addressing: ${missed.slice(0, 2).join("; ")}. ` : "Nothing important was missing. ") +
      "Add a concrete example to make the answer stronger.";
    for (const piece of text.match(/\S+\s*/g) ?? []) {
      await sleep(3);
      yield piece;
    }
  }
}
