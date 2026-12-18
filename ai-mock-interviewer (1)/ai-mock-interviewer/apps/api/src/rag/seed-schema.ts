import { ROLES } from "../config.ts";

export interface QuestionSeed {
  slug: string;
  role: string;
  topic: string;
  difficulty: "easy" | "medium" | "hard";
  prompt: string;
  keyPoints: string[];
}

/** Validate one knowledge-base entry; throws with a helpful message. */
export function validateSeed(x: unknown, index = 0): QuestionSeed {
  const fail = (msg: string): never => {
    throw new Error(`questions[${index}]: ${msg}`);
  };
  if (typeof x !== "object" || x === null) return fail("not an object");
  const q = x as Record<string, unknown>;
  const str = (k: string) => (typeof q[k] === "string" && (q[k] as string).trim() ? (q[k] as string).trim() : fail(`"${k}" must be a non-empty string`));
  const slug = str("slug");
  const role = str("role");
  if (!(ROLES as readonly string[]).includes(role)) fail(`role must be one of ${ROLES.join(", ")}`);
  const difficulty = str("difficulty");
  if (!["easy", "medium", "hard"].includes(difficulty)) fail('difficulty must be "easy", "medium" or "hard"');
  const kp = q.keyPoints;
  if (!Array.isArray(kp) || kp.length < 3 || kp.some((p) => typeof p !== "string" || !p.trim())) fail('"keyPoints" needs at least 3 non-empty strings');
  return { slug, role, topic: str("topic"), difficulty: difficulty as QuestionSeed["difficulty"], prompt: str("prompt"), keyPoints: (kp as string[]).map((p) => p.trim()) };
}

export function validateSeeds(items: unknown): QuestionSeed[] {
  if (!Array.isArray(items)) throw new Error("Question file must contain a JSON array");
  const seeds = items.map((x, i) => validateSeed(x, i));
  const dup = seeds.map((s) => s.slug).find((s, i, arr) => arr.indexOf(s) !== i);
  if (dup) throw new Error(`Duplicate slug: ${dup}`);
  return seeds;
}
