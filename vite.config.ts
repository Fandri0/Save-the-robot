import { defineConfig } from "vite";
import playgamaBridge from "@playgama/bridge/vite";

export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: mode === "playgama" ? [playgamaBridge({ mode: "local" }), {
    name: "drawguard-playgama-entry",
    transformIndexHtml: {
      order: "pre",
      handler: html => html
        .replace('/src/main.ts', '/src/playgama-start.ts')
        .replace('<main id="game-shell"', '<main hidden id="game-shell"'),
    },
  }] : [],
}));
