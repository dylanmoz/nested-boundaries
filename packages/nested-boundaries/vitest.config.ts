import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // ESLint's RuleTester discovers `describe`/`it` on globalThis.
    globals: true,
    include: ["tests/**/*.test.ts"],
  },
});
