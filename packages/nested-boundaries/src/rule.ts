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

import { DOC_HINT, SOURCE_ROOT } from "./constants.js";
import { RULE_OPTIONS, settingsForProject } from "./policy.js";
import { inferEnforcementRoot } from "./source-root.js";

// @boundaries/eslint-plugin ships CJS; depending on the loader the plugin
// object arrives either directly or under `.default`. Handle both.
const boundariesPlugin = ((boundariesModule as { default?: unknown }).default ??
  boundariesModule) as { rules: Record<string, Rule.RuleModule> };

const baseRule = boundariesPlugin.rules["dependencies"]!;
const noUnknownFilesRule = boundariesPlugin.rules["no-unknown-files"]!;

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
    const enforcementRoot = inferEnforcementRoot(context.filename, context.cwd);
    // Config files, scripts, and any other files genuinely outside a lowercase
    // source tree are outside the convention and remain untouched.
    if (!enforcementRoot) return {};

    const settings = settingsForProject(enforcementRoot.projectRoot);
    const wrapped: Rule.RuleContext = Object.create(context, {
      // @boundaries/elements requires absolute filenames whenever root-path is
      // configured. Compatibility layers may expose relative properties or
      // legacy getter methods, so normalize every path surface it can read.
      filename: { value: enforcementRoot.filename, enumerable: true },
      physicalFilename: { value: enforcementRoot.filename, enumerable: true },
      getFilename: { value: () => enforcementRoot.filename },
      getPhysicalFilename: { value: () => enforcementRoot.filename },
      settings: { value: settings, enumerable: true },
      options: { value: RULE_OPTIONS, enumerable: true },
    });

    // The wrapped dependencies rule intentionally skips unknown files. Once a
    // source root has been inferred that would be a false-green configuration
    // failure, so run the engine's classification guard with a package-specific
    // diagnostic instead of silently returning no visitors.
    const diagnosticContext: Rule.RuleContext = Object.create(wrapped, {
      report: {
        value: (descriptor: Rule.ReportDescriptor) =>
          context.report({
            ...descriptor,
            message: `nested-boundaries could not classify this file after inferring project root '${enforcementRoot.projectRoot}' from its last exact lowercase '${SOURCE_ROOT}' path segment. Check the linter filename and package layout; enforcement was not applied. ${DOC_HINT}`,
          }),
      },
    });

    return {
      ...baseRule.create(wrapped),
      ...noUnknownFilesRule.create(diagnosticContext),
    };
  },
};
