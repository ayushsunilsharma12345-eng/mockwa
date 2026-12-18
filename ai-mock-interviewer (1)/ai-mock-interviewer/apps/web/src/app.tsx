import { A, Router } from "@solidjs/router";
import { FileRoutes } from "@solidjs/start/router";
import { Show, Suspense } from "solid-js";
import { auth, logout } from "~/lib/auth";
import "./app.css";

export default function App() {
  return (
    <Router
      root={(props) => (
        <>
          <header class="border-b border-slate-800">
            <nav class="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
              <A href="/" class="text-lg font-semibold tracking-tight">
                Mock<span class="text-emerald-400">Interviewer</span>
              </A>
              <div class="flex items-center gap-4 text-sm">
                <Show when={auth.token()} fallback={<A href="/login" class="text-emerald-400 hover:underline">Sign in</A>}>
                  <span class="text-slate-400">{auth.email() ?? "signed in"}</span>
                  <button class="text-emerald-400 hover:underline" onClick={logout}>Sign out</button>
                </Show>
              </div>
            </nav>
          </header>
          <main class="mx-auto max-w-4xl px-4 py-6">
            <Suspense>{props.children}</Suspense>
          </main>
        </>
      )}
    >
      <FileRoutes />
    </Router>
  );
}
