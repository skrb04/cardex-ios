import { defineConfig } from "vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";

// Plain client-side SPA build for the Capacitor iOS shell — no SSR, no Nitro
// server. The built `dist/` is bundled straight into the native app so it
// launches offline; only Supabase calls (and the two Edge Functions) touch
// the network.
export default defineConfig({
  // Relative asset paths: works whether this build is served from a domain
  // root (Capacitor's local scheme) or a sub-path (e.g. a hosted preview).
  base: "./",
  plugins: [
    tsConfigPaths(),
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    viteReact(),
    tailwindcss(),
  ],
});
