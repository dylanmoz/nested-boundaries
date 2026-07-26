/**
 * nested-boundaries — the Recursive Deep Modules convention as a plugin.
 *
 * One plugin object, loadable by both linters:
 *   ESLint (flat config):
 *     import nestedBoundaries from "nested-boundaries";
 *     plugins: { "nested-boundaries": nestedBoundaries },
 *     rules:   { "nested-boundaries/imports": "error" }
 *   oxlint (.oxlintrc.json):
 *     "jsPlugins": [{ "name": "nested-boundaries", "specifier": "nested-boundaries" }],
 *     "rules":     { "nested-boundaries/imports": "error" }
 */
import { createRequire } from "node:module";

import { importsRule } from "./rule.js";

const { version } = createRequire(import.meta.url)("../package.json") as {
  version: string;
};

const plugin = {
  meta: { name: "nested-boundaries", version },
  rules: { imports: importsRule },
};

export default plugin;
