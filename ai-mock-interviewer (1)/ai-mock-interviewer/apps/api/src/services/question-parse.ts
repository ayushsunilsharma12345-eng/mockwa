import type { Retrieved } from "../rag/retrieve.ts";

export interface GeneratedQuestion {
  text: string;
  topic: string;
  difficulty: "easy" | "medium" | "hard";
  keyPoints: string[];
  sourceQuestionIds: string[];
}

/** Validate a model-generated question. Returns null when the output is unusable (caller falls back). */
export function parseGenerated(raw: unknown, topic: string, sourceIds: string[]): GeneratedQuestion | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as { question?: unknown; keyPoints?: unknown; difficulty?: unknown; topic?: unknown };
  if (typeof r.question !== "string") return null;
  const text = r.question.trim();
  if (text.length < 15 || text.length > 700) return null;
  if (!Array.isArray(r.keyPoints)) return null;
  const keyPoints = r.keyPoints.filter((p): p is string => typeof p === "string" && p.trim().length > 0).map((p) => p.trim()).slice(0, 6);
  if (keyPoints.length < 3) return null;
  const d = String(r.difficulty ?? "medium").toLowerCase();
  const difficulty = d === "easy" || d === "hard" ? d : "medium";
  return { text, topic: typeof r.topic === "string" && r.topic.trim() ? r.topic.trim() : topic, difficulty, keyPoints, sourceQuestionIds: sourceIds };
}

/** Fall back to the best-matching reference question verbatim. */
export function fromReference(ref: Retrieved, sourceIds: string[]): GeneratedQuestion {
  return {
    text: ref.prompt,
    topic: ref.topic,
    difficulty: (ref.difficulty as GeneratedQuestion["difficulty"]) ?? "medium",
    keyPoints: ref.keyPoints,
    sourceQuestionIds: sourceIds,
  };
}

export function shuffle<T>(items: T[], rand: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Pick `count` topics, cycling through the available ones when more are requested than exist. */
export function pickTopics(available: string[], requested: string[] | undefined, count: number): string[] {
  const pool = requested?.length ? available.filter((t) => requested.includes(t)) : available;
  const base = shuffle(pool.length ? pool : available);
  if (base.length === 0) return [];
  return Array.from({ length: count }, (_, i) => base[i % base.length]);
}

export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
