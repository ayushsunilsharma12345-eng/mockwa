import { A, useParams } from "@solidjs/router";
import { createMemo, createResource, createSignal, For, Show } from "solid-js";
import ScoreCard from "~/components/ScoreCard";
import { api, streamAnswer } from "~/lib/api";
import type { Evaluation } from "~/lib/types";

export default function InterviewRoom() {
  const params = useParams();
  const [data, { refetch }] = createResource(() => params.id, (id) => api.interview(id));
  const [text, setText] = createSignal("");
  const [feedback, setFeedback] = createSignal("");
  const [evaluation, setEvaluation] = createSignal<Evaluation | null>(null);
  const [meta, setMeta] = createSignal<{ ttftMs: number | null; totalMs: number } | null>(null);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");

  const current = createMemo(() => data()?.questions.find((q) => !q.answer) ?? null);
  const answeredCount = () => data()?.questions.filter((q) => q.answer).length ?? 0;
  const justFinished = () => evaluation() !== null; // feedback for the current question is on screen

  const submit = async () => {
    const q = data()?.questions.find((x) => x.id === (current()?.id ?? ""));
    if (!q || !text().trim()) return;
    setBusy(true);
    setError("");
    setFeedback("");
    setEvaluation(null);
    setMeta(null);
    try {
      await streamAnswer(params.id, q.id, text(), {
        onToken: (t) => setFeedback((f) => f + t),
        onScore: setEvaluation,
        onDone: (m) => setMeta(m),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const next = async () => {
    setText("");
    setFeedback("");
    setEvaluation(null);
    setMeta(null);
    await refetch();
  };

  return (
    <Show when={data()} fallback={<p class="text-slate-400">Loading interview…</p>}>
      {(d) => (
        <div class="space-y-5">
          <div class="flex items-center justify-between text-sm text-slate-400">
            <span class="capitalize">{d().role} · {d().level}</span>
            <span>{answeredCount()} / {d().questions.length} answered</span>
          </div>

          <Show
            when={current()}
            fallback={
              <div class="space-y-3 rounded-lg border border-slate-800 bg-slate-900/50 p-6 text-center">
                <p class="text-lg font-medium">Interview complete 🎉</p>
                <A href={`/interview/${d().id}/summary`} class="inline-block rounded-md bg-emerald-500 px-4 py-2 font-medium text-slate-950">View your report</A>
              </div>
            }
          >
            {(q) => (
              <div class="space-y-4">
                <div class="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
                  <div class="mb-1 text-xs uppercase tracking-wide text-emerald-400">Question {q().position} · {q().topic} · {q().difficulty}</div>
                  <p class="text-lg">{q().text}</p>
                </div>

                <textarea
                  class="min-h-40 w-full rounded-md border border-slate-700 bg-slate-900 p-3 outline-none focus:border-emerald-500 disabled:opacity-60"
                  placeholder="Type your answer…"
                  maxLength={6000}
                  disabled={busy() || justFinished()}
                  value={text()}
                  onInput={(e) => setText(e.currentTarget.value)}
                />
                <Show when={error()}><p class="text-sm text-red-400">{error()}</p></Show>

                <Show when={!justFinished()}>
                  <button onClick={submit} disabled={busy() || !text().trim()} class="rounded-md bg-emerald-500 px-4 py-2 font-medium text-slate-950 hover:bg-emerald-400 disabled:opacity-50">
                    {busy() ? "Evaluating…" : "Submit answer"}
                  </button>
                </Show>

                <Show when={feedback()}>
                  <div class="rounded-lg border border-slate-800 bg-slate-900/60 p-4">
                    <div class="mb-1 text-xs uppercase tracking-wide text-slate-400">Feedback</div>
                    <p class="whitespace-pre-wrap text-slate-200" data-testid="feedback">{feedback()}<Show when={busy()}><span class="animate-pulse">▍</span></Show></p>
                    <Show when={meta()}>
                      <p class="mt-2 text-xs text-slate-500">first token in {meta()!.ttftMs ?? "–"} ms · total {meta()!.totalMs} ms</p>
                    </Show>
                  </div>
                </Show>
                <Show when={evaluation()}>{(ev) => <ScoreCard evaluation={ev()} />}</Show>
                <Show when={justFinished()}>
                  <button onClick={next} class="rounded-md border border-emerald-500 px-4 py-2 font-medium text-emerald-300 hover:bg-emerald-500/10">
                    {answeredCount() + 1 >= d().questions.length ? "Finish" : "Next question"}
                  </button>
                </Show>
              </div>
            )}
          </Show>

          <Show when={answeredCount() > 0}>
            <h2 class="pt-2 text-sm font-medium uppercase tracking-wide text-slate-400">Answered</h2>
            <For each={d().questions.filter((q) => q.answer)}>
              {(q) => (
                <div class="flex items-center justify-between rounded-lg border border-slate-800 px-4 py-2 text-sm">
                  <span class="truncate pr-4">{q.position}. {q.text}</span>
                  <span class="font-semibold text-emerald-300">{q.answer!.overall}</span>
                </div>
              )}
            </For>
          </Show>
        </div>
      )}
    </Show>
  );
}
