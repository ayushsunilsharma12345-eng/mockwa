// Mirrors the API's response shapes (the API is the source of truth).
export type Coverage = "yes" | "partial" | "no";
export interface Evaluation {
  keyPoints: { point: string; covered: Coverage }[];
  dimensions: { correctness: number; completeness: number; clarity: number; depth: number };
  coverage: number;
  overall: number;
}
export interface QuestionView {
  id: string;
  position: number;
  text: string;
  topic: string;
  difficulty: string;
  answer: { text: string; overall: number; evaluation: Evaluation; feedback: string } | null;
}
export interface InterviewView { id: string; role: string; level: string; status: string; questions: QuestionView[] }
export interface InterviewListItem { id: string; role: string; level: string; status: string; numQuestions: number; answered: number; averageOverall: number; createdAt: string }
export interface Summary {
  answered: number;
  total: number;
  averageOverall: number;
  averageCoverage: number;
  dimensions: Evaluation["dimensions"];
  weakestTopics: { topic: string; average: number }[];
  perQuestion: { position: number; topic: string; overall: number }[];
}
export const ROLES = ["backend", "frontend", "fullstack", "data-ml", "devops"] as const;
export const LEVELS = ["junior", "mid", "senior"] as const;
