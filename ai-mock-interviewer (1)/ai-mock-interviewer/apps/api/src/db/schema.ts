import { index, integer, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid, vector } from "drizzle-orm/pg-core";
import { config } from "../config.ts";

export const roleEnum = pgEnum("user_role", ["user", "admin"]);
export const statusEnum = pgEnum("interview_status", ["in_progress", "completed"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull().default("user"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/** The RAG knowledge base: reference questions with rubric key points and an embedding. */
export const questions = pgTable(
  "questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    role: text("role").notNull(),
    topic: text("topic").notNull(),
    difficulty: text("difficulty").notNull(),
    prompt: text("prompt").notNull(),
    keyPoints: jsonb("key_points").$type<string[]>().notNull(),
    embedding: vector("embedding", { dimensions: config.llm.embeddingDim }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("questions_role_idx").on(t.role),
    index("questions_embedding_idx").using("hnsw", t.embedding.op("vector_cosine_ops")),
  ],
);

export const interviews = pgTable("interviews", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id),
  role: text("role").notNull(),
  level: text("level").notNull(),
  status: statusEnum("status").notNull().default("in_progress"),
  numQuestions: integer("num_questions").notNull(),
  generationMs: integer("generation_ms"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  completedAt: timestamp("completed_at"),
});

export const interviewQuestions = pgTable(
  "interview_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    interviewId: uuid("interview_id").notNull().references(() => interviews.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    text: text("text").notNull(),
    topic: text("topic").notNull(),
    difficulty: text("difficulty").notNull(),
    keyPoints: jsonb("key_points").$type<string[]>().notNull(),
    sourceQuestionIds: jsonb("source_question_ids").$type<string[]>().notNull(),
  },
  (t) => [uniqueIndex("iq_interview_position_idx").on(t.interviewId, t.position)],
);

export const answers = pgTable(
  "answers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    interviewQuestionId: uuid("interview_question_id").notNull().references(() => interviewQuestions.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id),
    answer: text("answer").notNull(),
    evaluation: jsonb("evaluation").notNull(),
    overall: integer("overall").notNull(),
    feedback: text("feedback").notNull(),
    ttftMs: integer("ttft_ms"),
    totalMs: integer("total_ms"),
    llmProvider: text("llm_provider").notNull(), // "mock" rows are excluded from quality / latency statistics
    llmModel: text("llm_model").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("answers_question_idx").on(t.interviewQuestionId)],
);

export type InterviewQuestion = typeof interviewQuestions.$inferSelect;
