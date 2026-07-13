/**
 * dependency-cruiser rules for the Recursive Deep Modules convention.
 * The rules and vocabulary are documented in MODULE-BOUNDARIES.md at the
 * package root. Rule names here carry rN- prefixes tying them back to the
 * numbered rules in that file (R1 entry points, R5 cycles, R6 upward
 * imports).
 *
 * This tool plays two distinct roles:
 *
 *   1. Sole enforcer of the cycle ban, R5 (`r5-no-circular` below). The
 *      boundaries plugin in .oxlintrc.json has no cycle detection.
 *
 *   2. Independent cross-check of the entry-point (R1) and no-upward-import
 *      (R6) rules, for which the boundaries plugin is the primary enforcer.
 *      The redundancy is deliberate: the two tools implement the same rules
 *      from scratch, so a config bug in one is caught by the other.
 *
 * The cross-checks come in two flavors because of a regex limitation:
 * dependency-cruiser correlates the importer and the target through a single
 * `$1` capture group, which can only pin a module prefix at one fixed nesting
 * depth per rule. Rules that need that correlation are therefore generated in
 * a loop, one pair per depth (see MAX_DEPTH). Rules that don't need a capture
 * (the root-scope ones) are written once and hold at any depth.
 */

/**
 * How deep the generated cross-check rules reach. Depth 1 is src/modules/x,
 * depth 2 is src/modules/x/modules/y, and so on. The value is arbitrary, not
 * a dependency-cruiser limit: the loop can generate rules for any depth, and
 * each extra depth merely adds two more rules for every dependency to be
 * matched against (a small linear lint-time cost). Modules nested deeper than
 * MAX_DEPTH lose only this redundant cross-check — the boundaries plugin
 * enforces the same rules at unbounded depth. 16 is simply far beyond any
 * nesting a sane tree will reach.
 */
const MAX_DEPTH = 16;

/** Regex source for the root path of a module nested exactly `depth` levels deep. */
function moduleRoot(depth) {
  return `src/modules/[^/]+${`(?:/modules/[^/]+)`.repeat(depth - 1)}`;
}

const depthIndexedCrossChecks = [];

for (let depth = 1; depth <= MAX_DEPTH; depth++) {
  depthIndexedCrossChecks.push(
    // R6 cross-check: code inside a module's modules/ subtree may not import
    // upward into the ancestor module's own files (entry points or
    // internals). `$1` is the ancestor module at this depth.
    {
      name: `r6-no-ancestor-import-d${depth}`,
      severity: "error",
      comment: `R6 cross-check (depth ${depth}): sub-module code may not import upward into an ancestor module`,
      from: { path: `^(${moduleRoot(depth)})/modules/` },
      to: { path: "^$1/(?!modules/)" },
    },
    // R1 cross-check: a module's internals (non-root, non-modules/ files) are
    // importable only from inside that module. `$1` is the importer's module
    // at this depth; targets under any *other* same-depth module's internals
    // are flagged. Importers outside every module are covered by
    // r1-root-scope-entry-points-only instead.
    {
      name: `r1-no-foreign-internals-d${depth}`,
      severity: "error",
      comment: `R1 cross-check (depth ${depth}): a module's internals are private to it`,
      from: { path: `^(${moduleRoot(depth)})/` },
      to: {
        path: `^${moduleRoot(depth)}/(?!modules/)[^/]+/`,
        pathNot: "^$1/",
      },
    },
  );
}

module.exports = {
  forbidden: [
    // R5 (primary, this tool only): no dependency cycles, at any granularity.
    // A cycle in which EVERY edge is `import type` is exempt — such cycles
    // are erased at compile time and mutually recursive types are legitimate.
    {
      name: "r5-no-circular",
      severity: "error",
      comment: "R5: dependency cycles are banned unless every edge is type-only",
      from: {},
      to: { circular: true, dependencyTypesNot: ["type-only"] },
    },
    // R6 cross-check, exact at any depth: module code may never import
    // root-scope files (anything under src/ that is not inside src/modules/).
    {
      name: "r6-no-root-scope-import",
      severity: "error",
      comment: "R6: imports flow down and sideways, never up into the root scope",
      from: { path: "^src/modules/" },
      to: { path: "^src/(?!modules/)" },
    },
    // R1/R2 cross-check, exact at any depth: root-scope files may only import
    // root-level files of top-level modules (one path segment after the
    // module name). Anything deeper is either a module's internals (R1) or a
    // nested module that is invisible from the root scope (R2).
    {
      name: "r1-root-scope-entry-points-only",
      severity: "error",
      comment:
        "R1/R2: root-scope files may import only root-level files of top-level modules",
      from: { path: "^src/", pathNot: "^src/modules/" },
      to: { path: "^src/modules/[^/]+/.+", pathNot: "^src/modules/[^/]+/[^/]+$" },
    },
    ...depthIndexedCrossChecks,
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    // Resolve the @/* alias (tsconfig "paths") so aliased imports are
    // attributed to their real files before the rules above run.
    tsConfig: { fileName: "tsconfig.json" },
    // Analyze imports as written in the TypeScript source, before compilation
    // erases type-only imports. Without this, `import type` edges are simply
    // invisible; with it they exist and carry the "type-only" dependency type
    // that r5-no-circular exempts.
    tsPreCompilationDeps: true,
  },
};
