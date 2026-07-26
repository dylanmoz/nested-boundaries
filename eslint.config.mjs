/**
 * ESLint flat config for the Recursive Deep Modules convention.
 *
 * The policy stack (element descriptors, settings, and the
 * boundaries/dependencies rule) is authored once, in .oxlintrc.json, and this
 * adapter lifts it out so both linters enforce the identical configuration —
 * they cannot drift. A codebase that uses only ESLint copies BOTH files: this
 * one and .oxlintrc.json — despite its name, that file is just the policy
 * stack in plain JSONC. Rename it to taste (update the path below) and delete
 * its oxlint-only `jsPlugins` and `ignorePatterns` keys.
 */
import fs from "node:fs";

import boundaries from "@boundaries/eslint-plugin";
import tsParser from "@typescript-eslint/parser";
import { parse as parseJsonc } from "jsonc-parser";

const oxlintrc = parseJsonc(
  fs.readFileSync(new URL("./.oxlintrc.json", import.meta.url), "utf8"),
);

// Everything namespaced for the boundaries plugin, plus the import resolver
// it uses to resolve the @/* alias. Oxlint-only settings don't exist; this
// filter just keeps the adapter honest if unrelated settings appear later.
const boundariesSettings = Object.fromEntries(
  Object.entries(oxlintrc.settings).filter(
    ([key]) => key.startsWith("boundaries/") || key === "import/resolver",
  ),
);

export default [
  {
    files: ["src/**/*.ts"],
    plugins: { boundaries },
    languageOptions: {
      parser: tsParser,
      ecmaVersion: "latest",
      sourceType: "module",
    },
    settings: boundariesSettings,
    rules: {
      "boundaries/dependencies": oxlintrc.rules["boundaries/dependencies"],
    },
  },
];
