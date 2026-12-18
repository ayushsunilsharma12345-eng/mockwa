import { useNavigate } from "@solidjs/router";
import { createSignal, Show } from "solid-js";
import { api } from "~/lib/api";
import { auth } from "~/lib/auth";

export default function Login() {
  const navigate = useNavigate();
  const [mode, setMode] = createSignal<"login" | "register">("login");
  const [email, setEmail] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [error, setError] = createSignal("");
  const [busy, setBusy] = createSignal(false);

  const submit = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const s = mode() === "login" ? await api.login(email(), password()) : await api.register(email(), password());
      auth.set(s.token, s.user.email);
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const input = "w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 outline-none focus:border-emerald-500";
  return (
    <div class="mx-auto max-w-sm space-y-4">
      <h1 class="text-2xl font-semibold">{mode() === "login" ? "Sign in" : "Create account"}</h1>
      <form class="space-y-3" onSubmit={submit}>
        <input class={input} type="email" placeholder="Email" required value={email()} onInput={(e) => setEmail(e.currentTarget.value)} />
        <input class={input} type="password" placeholder="Password (min 8 characters)" minLength={8} required value={password()} onInput={(e) => setPassword(e.currentTarget.value)} />
        <Show when={error()}><p class="text-sm text-red-400">{error()}</p></Show>
        <button disabled={busy()} class="w-full rounded-md bg-emerald-500 px-3 py-2 font-medium text-slate-950 hover:bg-emerald-400 disabled:opacity-60">
          {busy() ? "Please wait…" : mode() === "login" ? "Sign in" : "Create account"}
        </button>
      </form>
      <button class="text-sm text-emerald-400 hover:underline" onClick={() => setMode(mode() === "login" ? "register" : "login")}>
        {mode() === "login" ? "No account? Register" : "Have an account? Sign in"}
      </button>
    </div>
  );
}
