import tsParser from "@typescript-eslint/parser";
import nestedBoundaries from "nested-boundaries";

export default [
  {
    files: ["packages/*/src/**/*.ts"],
    plugins: { "nested-boundaries": nestedBoundaries },
    languageOptions: { parser: tsParser, ecmaVersion: "latest", sourceType: "module" },
    rules: { "nested-boundaries/imports": "error" },
  },
];
