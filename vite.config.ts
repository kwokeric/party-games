import { globSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";

// The site is moving to React one game at a time, so two kinds of pages
// live side by side:
//
// - public/  The original vanilla pages. Served exactly as written, with no
//            build step (Vite copies them into the build untouched).
// - src/     React pages. Each src/**/index.html is its own page, served at
//            the same path minus "src" (src/games/imposter/index.html is
//            /games/imposter/). Moving a game over means deleting its folder
//            from public/ and adding it here.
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

// The bundler refuses to run without at least one entry. Until the first
// React page exists, build an empty stand-in and drop it from the output,
// so the build is just public/ copied through.
const EMPTY_ENTRY = "\0empty-entry";
const emptyEntry: Plugin = {
  name: "empty-entry",
  resolveId: (id) => (id === EMPTY_ENTRY ? id : null),
  load: (id) => (id === EMPTY_ENTRY ? "export {};" : null),
  generateBundle(_options, bundle) {
    for (const [file, chunk] of Object.entries(bundle)) {
      if (chunk.type === "chunk" && chunk.facadeModuleId === EMPTY_ENTRY) delete bundle[file];
    }
  },
};
const hasPages = Object.keys(pages).length > 0;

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
      build: { rollupOptions: { input: hasPages ? pages : { empty: EMPTY_ENTRY } } },
    },
  },
  plugins: [
    react(),
    cloudflare({ configPath: resolve(import.meta.dirname, "wrangler.jsonc") }),
    ...(hasPages ? [] : [emptyEntry]),
  ],
});
