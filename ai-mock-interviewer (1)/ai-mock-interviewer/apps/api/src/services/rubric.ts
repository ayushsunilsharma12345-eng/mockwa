export type Coverage = "yes" | "partial" | "no";

export interface Dimensions {
  correctness: number;
  completeness: number;
  clarity: number;
  depth: number;
}

export interface Evaluation {
  keyPoints: { point: string; covered: Coverage }[];
  dimensions: Dimensions;
  /** 0..1 share of key points covered (partial counts half) */
  coverage: number;
  /** 0..100, computed here from the sub-scores (never trusted from the model) */
  overall: number;
}

/** Documented weights - change them here and everything (UI, summaries, evaluation harness) follows. */
export const WEIGHTS = { coverage: 0.4, correctness: 0.25, completeness: 0.15, clarity: 0.1, depth: 0.1 } as const;

export const coverageScore = (kp: { covered: Coverage }[]) =>
  kp.length === 0 ? 0 : kp.reduce((s, k) => s + (k.covered === "yes" ? 1 : k.covered === "partial" ? 0.5 : 0), 0) / kp.length;

export const computeOverall = (coverage: number, d: Dimensions): number =>
  Math.round(
    100 *
      (WEIGHTS.coverage * coverage +
        WEIGHTS.correctness * (d.correctness / 5) +
        WEIGHTS.completeness * (d.completeness / 5) +
        WEIGHTS.clarity * (d.clarity / 5) +
        WEIGHTS.depth * (d.depth / 5)),
  );

const clamp5 = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(5, Math.max(0, Math.round(n))) : 0;
};
const coerceCoverage = (v: unknown): Coverage => {
  const s = String(v ?? "").toLowerCase();
  return s === "yes" || s === "partial" ? s : "no";
};

/** Validate/clamp raw model JSON into an Evaluation. Missing key points count as "no". */
export function normalizeEvaluation(raw: unknown, expectedPoints: string[]): Evaluation {
  if (typeof raw !== "object" || raw === null) throw new Error("Evaluation is not an object");
  const r = raw as { keyPoints?: { point?: unknown; covered?: unknown }[]; dimensions?: Partial<Record<keyof Dimensions, unknown>> };
  if (!r.dimensions || typeof r.dimensions !== "object") throw new Error("Evaluation is missing dimensions");

  const keyPoints = expectedPoints.map((point, i) => ({ point, covered: coerceCoverage(r.keyPoints?.[i]?.covered) }));
  const dimensions: Dimensions = {
    correctness: clamp5(r.dimensions.correctness),
    completeness: clamp5(r.dimensions.completeness),
    clarity: clamp5(r.dimensions.clarity),
    depth: clamp5(r.dimensions.depth),
  };
  const coverage = coverageScore(keyPoints);
  return { keyPoints, dimensions, coverage, overall: computeOverall(coverage, dimensions) };
}
