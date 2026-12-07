import { defineConfig } from "vitest/config";

// Unit tests for plain game logic (each game's rules.ts and the like).
// Kept apart from vite.config.ts so tests don't start the Cloudflare
// Worker plugin. Test files sit next to the code they test: foo.test.ts.

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "party/**/*.test.ts"],
  },
});
