import { For } from "solid-js";
import type { Evaluation } from "~/lib/types";

const COLOR = { yes: "text-emerald-400", partial: "text-amber-400", no: "text-red-400" } as const;
const LABEL = { yes: "Covered", partial: "Partly", no: "Missed" } as const;

export default function ScoreCard(props: { evaluation: Evaluation }) {
  const dims = () => Object.entries(props.evaluation.dimensions) as [string, number][];
  return (
    <div class="space-y-4 rounded-lg border border-slate-800 bg-slate-900/60 p-4" data-testid="score-card">
      <div class="flex items-end justify-between">
        <div>
          <div class="text-xs uppercase tracking-wide text-slate-400">Overall</div>
          <div class="text-4xl font-semibold">{props.evaluation.overall}<span class="text-lg text-slate-500">/100</span></div>
        </div>
        <div class="text-right text-xs text-slate-400">Key-point coverage<br /><span class="text-base text-slate-200">{Math.round(props.evaluation.coverage * 100)}%</span></div>
      </div>
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <For each={dims()}>
          {([name, value]) => (
            <div>
              <div class="flex justify-between text-xs capitalize text-slate-400"><span>{name}</span><span>{value}/5</span></div>
              <div class="mt-1 h-1.5 rounded bg-slate-800"><div class="h-1.5 rounded bg-emerald-500" style={{ width: `${(value / 5) * 100}%` }} /></div>
            </div>
          )}
        </For>
      </div>
      <ul class="space-y-1 text-sm">
        <For each={props.evaluation.keyPoints}>
          {(k) => <li class="flex gap-2"><span class={`w-14 shrink-0 text-xs font-medium ${COLOR[k.covered]}`}>{LABEL[k.covered]}</span><span class="text-slate-300">{k.point}</span></li>}
        </For>
      </ul>
    </div>
  );
}
