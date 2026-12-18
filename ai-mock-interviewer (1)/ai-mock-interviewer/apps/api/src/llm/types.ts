export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface CompleteOptions {
  json?: boolean;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface LLM {
  readonly name: string; // "mock" | "openai-compatible"
  readonly model: string;
  readonly isMock: boolean;
  embed(texts: string[]): Promise<number[][]>;
  complete(messages: ChatMessage[], opts?: CompleteOptions): Promise<string>;
  /** Yields text deltas as they arrive. */
  stream(messages: ChatMessage[], opts?: CompleteOptions): AsyncGenerator<string, void, void>;
}
