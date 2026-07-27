/**
 * The `nested-boundaries/imports` rule: @boundaries/eslint-plugin's
 * `dependencies` rule with the convention's settings and policies baked in.
 *
 * The base rule reads its element descriptors from `context.settings` and its
 * policies from `context.options` — normally supplied by the host linter
 * config. We instead hand it a view of the context where exactly those two
 * properties are ours: `Object.create(context)` delegates every other read
 * (report, filename, cwd, ...) to the real context via the prototype chain.
 * Nothing is mutated; adopters get the full convention from a bare "error".
 *
 * (A Proxy cannot do this: the real context's own properties are read-only
 * and non-configurable, so returning different values violates JS invariants.)
 */
import type { Rule } from "eslint";

import boundariesModule from "@boundaries/eslint-plugin";

import { RULE_OPTIONS, SETTINGS } from "./policy.js";

// @boundaries/eslint-plugin ships CJS; depending on the loader the plugin
// object arrives either directly or under `.default`. Handle both.
const boundariesPlugin = ((boundariesModule as { default?: unknown }).default ??
  boundariesModule) as { rules: Record<string, Rule.RuleModule> };

const baseRule = boundariesPlugin.rules["dependencies"]!;

export const importsRule: Rule.RuleModule = {
  meta: {
    ...baseRule.meta,
    // Editors surface meta.docs.url as the clickable link on a diagnostic;
    // point it at the convention doc, not the wrapped rule's generic docs.
    docs: {
      ...baseRule.meta?.docs,
      description:
        "Enforce the Recursive Deep Modules convention: entry-point boundaries, visibility, upward imports, black-box tests.",
      url: "https://github.com/dylanmoz/nested-boundaries/blob/main/packages/nested-boundaries/MODULE-BOUNDARIES.md",
    },
    // The base rule's schema would reject "error"-with-no-options being our
    // entire public surface; the wrapper takes no options (yet).
    schema: [],
  },
  create(context) {
    const wrapped: Rule.RuleContext = Object.create(context, {
      settings: { value: SETTINGS, enumerable: true },
      options: { value: RULE_OPTIONS, enumerable: true },
    });
    return baseRule.create(wrapped);
  },
};
