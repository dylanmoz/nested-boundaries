/**
 * Cycles-only dependency-cruiser preset — the one enforcement job the linter
 * plugin cannot do. Adopters reference it from their own config:
 *
 *   // .dependency-cruiser.cjs
 *   module.exports = {
 *     extends: "nested-boundaries/dependency-cruiser",
 *     options: { tsConfig: { fileName: "tsconfig.json" } },
 *   };
 *
 * Deliberately nothing else: every other convention rule is enforced by the
 * `nested-boundaries/imports` lint rule, and duplicating them here would give
 * adopters two diagnostics for one violation.
 */
import { DOC_HINT } from "./constants.js";

const preset = {
  forbidden: [
    {
      name: "no-cycles",
      severity: "error" as const,
      comment:
        "Import cycles are forbidden at every granularity — between files or " +
        "between modules. Cycles in which every edge is a type-only import " +
        `are exempt (they vanish at compile time). ${DOC_HINT}`,
      from: {},
      to: {
        circular: true,
        // A cycle only counts when at least one edge survives compilation;
        // dependency-cruiser tags pure `import type` edges as "type-only"
        // (requires tsPreCompilationDeps below to see them at all).
        dependencyTypesNot: ["type-only"],
      },
    },
  ],
  options: {
    doNotFollow: { path: ["node_modules"] },
    // Analyze imports as written in the TypeScript source, before
    // compilation erases type-only edges — this is what lets the exemption
    // above distinguish them.
    tsPreCompilationDeps: true,
  },
};

export default preset;
