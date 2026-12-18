import { A, useParams } from "@solidjs/router";
import { createResource, For, Show } from "solid-js";
import { api } from "~/lib/api";

export default function SummaryPage() {
  const params = useParams();
  const [summary] = createResource(() => params.id, (id) => api.summary(id));
  return (
    <Show when={summary()} fallback={<p class="text-slate-400">Loading report…</p>}>
      {(s) => (
        <div class="space-y-6">
          <div class="rounded-lg border border-slate-800 bg-slate-900/60 p-6">
            <div class="text-xs uppercase tracking-wide text-slate-400">Average score</div>
            <div class="text-5xl font-semibold">{s().averageOverall}<span class="text-xl text-slate-500">/100</span></div>
            <div class="mt-2 text-sm text-slate-400">{s().answered} of {s().total} questions answered · {s().averageCoverage}% key-point coverage</div>
          </div>

          <div class="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <For each={Object.entries(s().dimensions)}>
              {([name, value]) => (
                <div class="rounded-lg border border-slate-800 p-3">
                  <div class="text-xs capitalize text-slate-400">{name}</div>
                  <div class="text-xl font-semibold">{value}<span class="text-sm text-slate-500">/5</span></div>
                </div>
              )}
            </For>
          </div>

          <Show when={s().weakestTopics.length}>
            <div>
              <h2 class="mb-2 text-sm font-medium uppercase tracking-wide text-slate-400">Focus areas</h2>
              <For each={s().weakestTopics}>
                {(t) => <div class="flex justify-between border-b border-slate-800 py-2 text-sm"><span>{t.topic}</span><span class="text-amber-300">{t.average}</span></div>}
              </For>
            </div>
          </Show>

          <div>
            <h2 class="mb-2 text-sm font-medium uppercase tracking-wide text-slate-400">By question</h2>
            <For each={s().perQuestion}>
              {(q) => <div class="flex justify-between border-b border-slate-800 py-2 text-sm"><span>{q.position}. {q.topic}</span><span class="font-semibold">{q.overall}</span></div>}
            </For>
          </div>
          <A href="/" class="inline-block text-emerald-400 hover:underline">← Back to dashboard</A>
        </div>
      )}
    </Show>
  );
}
