import { createRoot, createSignal } from "solid-js";
import { isServer } from "solid-js/web";

const TOKEN_KEY = "mi_token";
const EMAIL_KEY = "mi_email";

const read = (k: string): string | null => {
  if (isServer) return null;
  try { return localStorage.getItem(k); } catch { return null; }
};
const write = (k: string, v: string | null) => {
  if (isServer) return;
  try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* storage unavailable */ }
};

export const auth = createRoot(() => {
  const [token, setToken] = createSignal<string | null>(null);
  const [email, setEmail] = createSignal<string | null>(null);
  // Hydrate after mount so SSR and the first client render agree.
  if (!isServer) setTimeout(() => { setToken(read(TOKEN_KEY)); setEmail(read(EMAIL_KEY)); }, 0);
  return {
    token,
    email,
    set(t: string, e: string | null) { write(TOKEN_KEY, t); write(EMAIL_KEY, e); setToken(t); setEmail(e); },
    clear() { write(TOKEN_KEY, null); write(EMAIL_KEY, null); setToken(null); setEmail(null); },
  };
});
export const logout = () => auth.clear();
