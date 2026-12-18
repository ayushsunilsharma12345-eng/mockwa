import { config } from "../config.ts";
import { MockLLM } from "./mock.ts";
import { OpenAICompatibleLLM } from "./openai.ts";
import type { LLM } from "./types.ts";

let instance: LLM | null = null;

export function getLLM(): LLM {
  if (instance) return instance;
  if (config.llm.provider === "openai-compatible") {
    const local = /localhost|127\.0\.0\.1/.test(config.llm.baseUrl);
    if (!config.llm.apiKey && !local) throw new Error("LLM_API_KEY is required for LLM_PROVIDER=openai-compatible");
    instance = new OpenAICompatibleLLM();
  } else {
    instance = new MockLLM();
  }
  return instance;
}
