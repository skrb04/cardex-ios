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
  // Relative asset paths for the Capacitor bundle (works from its local file
  // scheme). Hosted web deploys (Vercel sets VERCEL=1 at build time) use an
  // absolute root base instead, since relative paths break on a refresh of a
  // multi-segment route like /car/some-slug.
  base: process.env["VERCEL"] ? "/" : "./",
  plugins: [
    tsConfigPaths(),
    // The whole app ships bundled in the native shell (no network fetch per
    // route), so splitting each screen into its own lazily-imported chunk
    // only adds an async-import stall the first time you tap into it each
    // session — with none of the bandwidth-saving upside it'd have on a
    // network-hosted site. Ship it as one bundle so every tab switch is
    // instant from the first tap.
    tanstackRouter({ target: "react", autoCodeSplitting: false }),
    viteReact(),
    tailwindcss(),
  ],
});
