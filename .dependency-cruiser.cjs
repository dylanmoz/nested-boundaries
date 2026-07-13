/**
 * dependency-cruiser config for the Recursive Deep Modules convention.
 *
 * Primary enforcement of R1/R2/R3/R4/R6 lives in the boundaries plugin
 * (.oxlintrc.json). This config owns R5 (cycles) — the one rule the plugin
 * has no equivalent for — and adds depth-indexed cross-checks for R1/R6.
 * Cross-check rules are generated in a loop up to MAX_DEPTH because a single
 * static regex cannot correlate every ancestor prefix at unbounded depth.
 */

const MAX_DEPTH = 16;

/** Regex source for the root path of a module nested exactly `depth` levels deep. */
function moduleRoot(depth) {
  return `src/modules/[^/]+${`(?:/modules/[^/]+)`.repeat(depth - 1)}`;
}

const crossChecks = [];

for (let depth = 1; depth <= MAX_DEPTH; depth++) {
  crossChecks.push(
    // R6a: code inside a module's modules/ subtree may not import the
    // ancestor module's own files (its entry points or internals).
    {
      name: `r6-no-ancestor-import-d${depth}`,
      severity: "error",
      comment: `R6 cross-check (depth ${depth}): sub-module code may not import upward into an ancestor module`,
      from: { path: `^(${moduleRoot(depth)})/modules/` },
      to: { path: "^$1/(?!modules/)" },
    },
    // R1: a module's internals are importable only from inside that module.
    // Exact for importers at depth >= `depth`; importers outside every module
    // are covered by r1-root-scope-entry-points-only below.
    {
      name: `r1-no-foreign-internals-d${depth}`,
      severity: "error",
      comment: `R1 cross-check (depth ${depth}): internals of a module are private to it`,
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
    // R5: no cycles, any granularity. A cycle whose every edge is
    // `import type` is exempt (erased at runtime).
    {
      name: "r5-no-circular",
      severity: "error",
      comment: "R5: dependency cycles are banned unless every edge is type-only",
      from: {},
      to: { circular: true, dependencyTypesNot: ["type-only"] },
    },
    // R6b: module code may never import root-scope files.
    {
      name: "r6-no-root-scope-import",
      severity: "error",
      comment: "R6: imports flow down and sideways, never up into the root scope",
      from: { path: "^src/modules/" },
      to: { path: "^src/(?!modules/)" },
    },
    // R1/R2 from the root scope: only top-level modules' entry points.
    {
      name: "r1-root-scope-entry-points-only",
      severity: "error",
      comment:
        "R1/R2: root-scope files may import only root-level files of top-level modules",
      from: { path: "^src/", pathNot: "^src/modules/" },
      to: { path: "^src/modules/[^/]+/.+", pathNot: "^src/modules/[^/]+/[^/]+$" },
    },
    ...crossChecks,
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true,
  },
};
