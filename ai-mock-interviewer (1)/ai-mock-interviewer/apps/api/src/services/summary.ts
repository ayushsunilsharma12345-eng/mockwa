import type { Dimensions, Evaluation } from "./rubric.ts";

export interface AnsweredQuestion {
  position: number;
  topic: string;
  text: string;
  overall: number;
  evaluation: Evaluation;
}

export interface InterviewSummary {
  answered: number;
  total: number;
  averageOverall: number;
  averageCoverage: number;
  dimensions: Dimensions;
  weakestTopics: { topic: string; average: number }[];
  perQuestion: { position: number; topic: string; overall: number }[];
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const round1 = (n: number) => Math.round(n * 10) / 10;

export function summarize(answered: AnsweredQuestion[], total: number): InterviewSummary {
  const byTopic = new Map<string, number[]>();
  for (const a of answered) byTopic.set(a.topic, [...(byTopic.get(a.topic) ?? []), a.overall]);
  const dim = (k: keyof Dimensions) => round1(mean(answered.map((a) => a.evaluation.dimensions[k])));

  return {
    answered: answered.length,
    total,
    averageOverall: round1(mean(answered.map((a) => a.overall))),
    averageCoverage: round1(100 * mean(answered.map((a) => a.evaluation.coverage))),
    dimensions: { correctness: dim("correctness"), completeness: dim("completeness"), clarity: dim("clarity"), depth: dim("depth") },
    weakestTopics: [...byTopic.entries()]
      .map(([topic, v]) => ({ topic, average: round1(mean(v)) }))
      .sort((a, b) => a.average - b.average)
      .slice(0, 3),
    perQuestion: [...answered].sort((a, b) => a.position - b.position).map((a) => ({ position: a.position, topic: a.topic, overall: a.overall })),
  };
}
