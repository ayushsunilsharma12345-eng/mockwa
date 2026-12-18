import { defineConfig } from "@solidjs/start/config";
import tailwindcss from "@tailwindcss/vite";

// Nitro preset "vercel" builds for Vercel. Change it to deploy elsewhere (e.g. "node-server", "cloudflare_module").
export default defineConfig({
  ssr: true,
  server: { preset: "vercel" },
  vite: { plugins: [tailwindcss()] },
});
