const env = (k: string, d: string): string => process.env[k] ?? d;

export const config = {
  port: Number(env("PORT", "4000")),
  webUrl: env("WEB_URL", "http://localhost:4001"),
  jwtSecret: env("JWT_SECRET", "dev-only-secret-change-me"),
  databaseUrl: env("DATABASE_URL", "postgres://mock:mock@localhost:5433/mock"),
  llm: {
    provider: env("LLM_PROVIDER", "mock") as "mock" | "openai-compatible",
    baseUrl: env("LLM_BASE_URL", "https://api.openai.com/v1").replace(/\/$/, ""),
    apiKey: env("LLM_API_KEY", ""),
    model: env("LLM_MODEL", "gpt-4o-mini"),
    embeddingModel: env("EMBEDDING_MODEL", "text-embedding-3-small"),
    embeddingDim: Number(env("EMBEDDING_DIM", "1536")),
  },
  rateLimitPerMin: Number(env("RATE_LIMIT_PER_MIN", "30")),
} as const;

export const ROLES = ["backend", "frontend", "fullstack", "data-ml", "devops"] as const;
export type InterviewRole = (typeof ROLES)[number];
export const LEVELS = ["junior", "mid", "senior"] as const;
export type Level = (typeof LEVELS)[number];
