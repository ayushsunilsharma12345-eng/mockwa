import { auth } from "./auth";
import { parseSse } from "./sse";
import type { Evaluation, InterviewListItem, InterviewView, Summary } from "./types";

export const BASE: string = (import.meta.env.VITE_API_URL as string | undefined) ?? "http://localhost:4000";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = auth.token();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { ...init, headers: { ...headers, ...(init.headers as object) } });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(res.status, data.error ?? res.statusText);
  return data;
}

interface Session { token: string; user: { id: string; email: string; role: string } }
export interface CreatedInterview { id: string; generationMs: number; questions: { id: string; position: number; text: string; topic: string; difficulty: string }[] }

export const api = {
  register: (email: string, password: string) => request<Session>("/auth/register", { method: "POST", body: JSON.stringify({ email, password }) }),
  login: (email: string, password: string) => request<Session>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  createInterview: (body: { role: string; level: string; numQuestions: number; topics?: string[] }) =>
    request<CreatedInterview>("/interviews", { method: "POST", body: JSON.stringify(body) }),
  listInterviews: () => request<{ interviews: InterviewListItem[] }>("/interviews").then((r) => r.interviews),
  interview: (id: string) => request<InterviewView>(`/interviews/${id}`),
  summary: (id: string) => request<Summary>(`/interviews/${id}/summary`),
};

export interface StreamHandlers {
  onToken(text: string): void;
  onScore(evaluation: Evaluation): void;
  onDone(meta: { ttftMs: number | null; totalMs: number; overall: number }): void;
}

/** POST an answer and consume the Server-Sent Events response (fetch + ReadableStream, since EventSource cannot POST). */
export async function streamAnswer(interviewId: string, questionId: string, answer: string, h: StreamHandlers, signal?: AbortSignal): Promise<void> {
  const res = await fetch(`${BASE}/interviews/${interviewId}/questions/${questionId}/answer`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.token() ?? ""}` },
    body: JSON.stringify({ answer }),
    signal,
  });
  if (!res.ok || !res.body) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(res.status, data.error ?? res.statusText);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const { events, rest } = parseSse(buffer);
    buffer = rest;
    for (const ev of events) {
      if (ev.event === "token") h.onToken((ev.data as { t: string }).t);
      else if (ev.event === "score") h.onScore((ev.data as { evaluation: Evaluation }).evaluation);
      else if (ev.event === "done") h.onDone(ev.data as { ttftMs: number | null; totalMs: number; overall: number });
      else if (ev.event === "error") throw new Error((ev.data as { message?: string }).message ?? "Evaluation failed");
    }
  }
}
