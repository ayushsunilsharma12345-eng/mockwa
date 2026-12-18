import { config } from "../config.ts";
import type { ChatMessage, CompleteOptions, LLM } from "./types.ts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Client for any server that implements the OpenAI-style /chat/completions and /embeddings endpoints. */
export class OpenAICompatibleLLM implements LLM {
  readonly name = "openai-compatible";
  readonly isMock = false;
  constructor(
    private readonly baseUrl = config.llm.baseUrl,
    private readonly apiKey = config.llm.apiKey,
    readonly model = config.llm.model,
    private readonly embeddingModel = config.llm.embeddingModel,
    private readonly embeddingDim = config.llm.embeddingDim,
  ) {}

  private async post(path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetch(`${this.baseUrl}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}) },
        body: JSON.stringify(body),
        signal,
      });
      if (res.ok) return res;
      if ((res.status === 429 || res.status >= 500) && attempt === 0) {
        await sleep(400); // one retry on rate limit / transient server errors
        continue;
      }
      throw new Error(`LLM request failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
    }
    throw new Error("unreachable");
  }

  async embed(texts: string[]): Promise<number[][]> {
    const body: Record<string, unknown> = { model: this.embeddingModel, input: texts };
    if (this.embeddingModel.startsWith("text-embedding-3")) body.dimensions = this.embeddingDim;
    const res = await this.post("/embeddings", body);
    const data = (await res.json()) as { data: { index: number; embedding: number[] }[] };
    const vectors = [...data.data].sort((a, b) => a.index - b.index).map((d) => d.embedding);
    if (vectors.some((v) => v.length !== this.embeddingDim))
      throw new Error(`Embedding size mismatch: expected ${this.embeddingDim}. Set EMBEDDING_DIM to the model's size and re-create the questions table.`);
    return vectors;
  }

  async complete(messages: ChatMessage[], opts: CompleteOptions = {}): Promise<string> {
    const res = await this.post(
      "/chat/completions",
      {
        model: this.model,
        messages,
        temperature: opts.temperature ?? 0.2,
        max_tokens: opts.maxTokens,
        ...(opts.json ? { response_format: { type: "json_object" } } : {}),
      },
      opts.signal,
    );
    const data = (await res.json()) as { choices: { message: { content: string | null } }[] };
    return data.choices[0]?.message?.content ?? "";
  }

  async *stream(messages: ChatMessage[], opts: CompleteOptions = {}): AsyncGenerator<string, void, void> {
    const res = await this.post(
      "/chat/completions",
      { model: this.model, messages, temperature: opts.temperature ?? 0.3, max_tokens: opts.maxTokens, stream: true },
      opts.signal,
    );
    if (!res.body) throw new Error("LLM returned no stream body");
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (payload === "[DONE]") return;
        try {
          const delta = JSON.parse(payload).choices?.[0]?.delta?.content;
          if (delta) yield delta as string;
        } catch {
          /* ignore keep-alive / partial lines */
        }
      }
    }
  }
}
