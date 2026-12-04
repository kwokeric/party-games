import { globSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";

// Every page is a React page in src/. Each src/**/index.html is its own
// page, served at the same path minus "src" (src/index.html is the home
// page, src/games/imposter/index.html is /games/imposter/). public/ holds
// static files, served as-is (Vite copies them into the build untouched).
//
// The Cloudflare plugin runs the Worker and its Durable Objects (party/)
// inside Vite's dev server, so `npm run dev` is still one command.

const root = resolve(import.meta.dirname, "src");

const pages: Record<string, string> = Object.fromEntries(
  globSync("**/index.html", { cwd: root }).map((file) => [
    file.replace(/[\\/]?index\.html$/, "").replace(/\\/g, "/") || "home",
    resolve(root, file),
  ]),
);

export default defineConfig({
  root,
  publicDir: resolve(import.meta.dirname, "public"),
  server: { port: 8787 },
  preview: { port: 8787 },
  build: {
    outDir: resolve(import.meta.dirname, "dist"),
    emptyOutDir: true,
  },
  environments: {
    // Only the browser build gets the pages; the Worker build has its own
    // entry (party/index.ts, from wrangler.jsonc).
    client: {
      build: { rollupOptions: { input: pages } },
    },
  },
  plugins: [
    react(),
    cloudflare({ configPath: resolve(import.meta.dirname, "wrangler.jsonc") }),
  ],
});
