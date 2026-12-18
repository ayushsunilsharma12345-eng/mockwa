import { A, useNavigate } from "@solidjs/router";
import { createResource, createSignal, For, Show } from "solid-js";
import { api } from "~/lib/api";
import { auth } from "~/lib/auth";
import { LEVELS, ROLES } from "~/lib/types";

const LABEL: Record<string, string> = { backend: "Backend", frontend: "Frontend", fullstack: "Full-stack", "data-ml": "Data / ML", devops: "DevOps" };

export default function Home() {
  const navigate = useNavigate();
  const [role, setRole] = createSignal<string>("backend");
  const [level, setLevel] = createSignal<string>("mid");
  const [count, setCount] = createSignal(3);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const [history] = createResource(() => auth.token(), (t) => (t ? api.listInterviews().catch(() => []) : []));

  const start = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const created = await api.createInterview({ role: role(), level: level(), numQuestions: count() });
      navigate(`/interview/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the interview");
      setBusy(false);
    }
  };

  const select = "rounded-md border border-slate-700 bg-slate-900 px-3 py-2 outline-none focus:border-emerald-500";
  return (
    <Show
      when={auth.token()}
      fallback={
        <div class="mx-auto max-w-md space-y-3 py-16 text-center">
          <h1 class="text-3xl font-semibold">Practice technical interviews</h1>
          <p class="text-slate-400">Role-specific questions grounded in a curated question bank, scored against a rubric with instant streamed feedback.</p>
          <A href="/login" class="inline-block rounded-md bg-emerald-500 px-4 py-2 font-medium text-slate-950">Sign in to start</A>
        </div>
      }
    >
      <form onSubmit={start} class="grid gap-3 rounded-lg border border-slate-800 bg-slate-900/50 p-4 sm:grid-cols-4">
        <label class="flex flex-col gap-1 text-xs text-slate-400">Role
          <select class={select} value={role()} onChange={(e) => setRole(e.currentTarget.value)}>
            <For each={ROLES}>{(r) => <option value={r}>{LABEL[r]}</option>}</For>
          </select>
        </label>
        <label class="flex flex-col gap-1 text-xs text-slate-400">Level
          <select class={select} value={level()} onChange={(e) => setLevel(e.currentTarget.value)}>
            <For each={LEVELS}>{(l) => <option value={l}>{l}</option>}</For>
          </select>
        </label>
        <label class="flex flex-col gap-1 text-xs text-slate-400">Questions
          <select class={select} value={count()} onChange={(e) => setCount(Number(e.currentTarget.value))}>
            <For each={[1, 2, 3, 5, 8]}>{(n) => <option value={n}>{n}</option>}</For>
          </select>
        </label>
        <button disabled={busy()} class="self-end rounded-md bg-emerald-500 px-4 py-2 font-medium text-slate-950 hover:bg-emerald-400 disabled:opacity-60">
          {busy() ? "Preparing questions…" : "Start interview"}
        </button>
      </form>
      <Show when={error()}><p class="mt-3 text-sm text-red-400">{error()}</p></Show>

      <h2 class="mb-2 mt-8 text-sm font-medium uppercase tracking-wide text-slate-400">Your interviews</h2>
      <div class="space-y-2">
        <For each={history()} fallback={<p class="text-sm text-slate-500">Nothing yet - start your first interview above.</p>}>
          {(i) => (
            <A href={i.status === "completed" ? `/interview/${i.id}/summary` : `/interview/${i.id}`} class="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/50 px-4 py-3 hover:border-emerald-500/60">
              <div>
                <div class="font-medium">{LABEL[i.role] ?? i.role} · <span class="capitalize">{i.level}</span></div>
                <div class="text-xs text-slate-400">{new Date(i.createdAt).toLocaleString()} · {i.answered}/{i.numQuestions} answered</div>
              </div>
              <div class="text-right">
                <div class="text-lg font-semibold">{i.answered ? i.averageOverall : "–"}</div>
                <div class="text-xs text-slate-400">{i.status === "completed" ? "completed" : "in progress"}</div>
              </div>
            </A>
          )}
        </For>
      </div>
    </Show>
  );
}
