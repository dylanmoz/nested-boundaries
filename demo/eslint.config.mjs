// The complete ESLint wiring for nested-boundaries: name the plugin, turn on
// the rule. All convention settings and policies ship inside the plugin.
import tsParser from "@typescript-eslint/parser";
import nestedBoundaries from "nested-boundaries";

export default [
  {
    files: ["src/**/*.ts"],
    plugins: { "nested-boundaries": nestedBoundaries },
    languageOptions: { parser: tsParser, ecmaVersion: "latest", sourceType: "module" },
    rules: { "nested-boundaries/imports": "error" },
  },
];
