/**
 * The baked-in policy stack for the Recursive Deep Modules convention.
 *
 * How this works: @boundaries/eslint-plugin classifies every file into an
 * "element" using the descriptors in SETTINGS, resolves every import, and
 * computes the structural relationship between importer and target (internal
 * / child / sibling / uncle / parent / ancestor / descendant / nephew — "the
 * target is the importer's X"). The dependencies rule then walks the policy
 * list top to bottom; EVERY policy is evaluated and THE LAST ONE THAT MATCHES
 * DECIDES. If none matches, `default` applies. So: broad allows first,
 * targeted overrides last.
 *
 * Adopters never see any of this — the wrapper rule in rule.ts hands these to
 * the underlying plugin no matter what the host linter config says, which is
 * what keeps adoption at two lines of config.
 */
import { createRequire } from "node:module";
import path from "node:path";

import { DOC_HINT, MODULES_DIR, SOURCE_ROOT, TESTS_DIR } from "./constants.js";

const require = createRequire(import.meta.url);

// Resolve the TypeScript import resolver from THIS package's own dependency
// tree and hand eslint-module-utils the absolute path. Resolving by bare name
// would depend on the resolver being hoisted into the adopter's node_modules,
// which strict layouts (pnpm) don't guarantee.
const TYPESCRIPT_RESOLVER = require.resolve("eslint-import-resolver-typescript");

const settingsByProjectRoot = new Map<string, Record<string, unknown>>();

/** Build the private boundaries-engine configuration for one source tree. */
export function settingsForProject(projectRoot: string): Record<string, unknown> {
  const cached = settingsByProjectRoot.get(projectRoot);
  if (cached) return cached;

  const settings = {
    // Element descriptors: how file paths map to elements. Patterns are
    // micromatch, matched against path suffixes right-to-left, so the INNERMOST
    // modules/<name> match wins (that is a file's Home Module) and every
    // enclosing match above it becomes a parent. This is what makes the
    // convention work at unbounded nesting depth with two descriptors.
    "boundaries/elements": [
      { type: "module", pattern: `${MODULES_DIR}/*`, capture: ["moduleName"] },
      // The source root is itself an element. Two reasons:
      // 1. the dependencies rule analyzes no imports from unclassified files,
      //    so root-scope files would otherwise be unchecked;
      // 2. it gives every top-level module a common parent, so the same
      //    relationship algebra covers the whole tree with no special cases.
      // Must stay suffix-matched (no `partialMatch: false`): a full-path
      // pattern would out-compete the innermost-module match and swallow every
      // file. check-structure bans directories named "src" inside the tree to
      // keep this suffix unambiguous.
      { type: "root", pattern: SOURCE_ROOT },
    ],
    // The wrapper infers this absolute package root from the linted file. It is
    // intentionally not the linter cwd: a monorepo-root invocation may visit
    // many independent workspace packages in one process.
    "boundaries/root-path": projectRoot,
    // Treat resolved imports outside this workspace package as package-level
    // dependencies. The policy below still rejects explicit relative escapes;
    // bare workspace-package imports consume the other package's interface.
    "boundaries/flag-as-external": { outsideRootPath: true },
    // Use the modern handlebars message templating and skip legacy-syntax
    // detection work.
    "boundaries/legacy-templates": false,
    "boundaries/legacy-warnings": false,
    // Resolve tsconfig path aliases (e.g. @/*) before applying policies.
    // Without a resolver, alias imports look like unresolvable external
    // packages and every policy below would wave them through.
    "import/resolver": {
      [TYPESCRIPT_RESOLVER]: { project: path.join(projectRoot, "tsconfig.json") },
    },
  };

  settingsByProjectRoot.set(projectRoot, settings);
  return settings;
}

export const RULE_OPTIONS = [
  {
    // Anything not explicitly allowed below is an error.
    default: "disallow",
    // Without this the rule skips same-module imports entirely, which would
    // silently disable the black-box-test policies below.
    checkInternals: true,
    // Unknown local targets are files outside the inferred source tree (or a
    // resolver/classification failure). They must not become silent skips.
    checkUnknownLocals: true,
    // Message for imports rejected by `default` (no policy matched):
    // reaching into a module's subfolders, or importing a module that is not
    // visible from the importing file.
    message: `Blocked import of '{{to.element.path}}/{{to.element.fileInternalPath}}' from '{{from.element.path}}/{{from.element.fileInternalPath}}'. Only a module's root-level files (its entry points) may be imported, and only from inside the directory subtree that owns the module's ${MODULES_DIR}/ folder. Import the entry point of the nearest visible module instead. ${DOC_HINT}`,
    policies: [
      // npm packages and node builtins are always importable.
      { allow: { to: { module: { origin: ["external", "core"] } } } },

      // An outside-root target is external so bare workspace-package imports
      // use package interfaces. Do not let that classification turn an
      // explicit relative escape into a boundary bypass.
      {
        disallow: {
          to: { module: { origin: "external" } },
          dependency: { source: ["./**", "../**"] },
        },
        message: `Blocked import of a file outside this workspace package's source tree. Import another workspace package by its bare package name so its public interface remains the boundary. ${DOC_HINT}`,
      },

      // Intra-module freedom: files sharing a Home Module import each other
      // freely. (Test-file exceptions are carved out further down.)
      { allow: { dependency: { relationship: { to: "internal" } } } },

      // A module may import its direct sub-modules...
      // fileInternalPath "*" means "root-level file of the target module"
      // (micromatch * cannot cross a slash) — this is the entry-point
      // boundary: subfolder files never match, so they are never allowed.
      {
        allow: {
          dependency: { relationship: { to: "child" } },
          to: { element: { fileInternalPath: "*" } },
        },
      },

      // ...its sibling modules (same modules/ folder)...
      {
        allow: {
          dependency: { relationship: { to: "sibling" } },
          to: { element: { fileInternalPath: "*" } },
        },
      },

      // ...and "uncles": siblings of any ancestor. This is how deeply nested
      // code reaches top-level modules like a logger. Everything else
      // (nephew = a sibling's sub-module, descendant = own grandchild, or no
      // relationship at all) stays forbidden via `default`.
      {
        allow: {
          dependency: { relationship: { to: "uncle" } },
          to: { element: { fileInternalPath: "*" } },
        },
      },

      // OVERRIDE: never import upward — not an ancestor module, not the root
      // scope — even though ancestors' entry points would be "visible" by the
      // rules above.
      {
        disallow: { dependency: { relationship: { to: ["parent", "ancestor"] } } },
        message: `Blocked upward import: '{{from.element.path}}/{{from.element.fileInternalPath}}' imports its ancestor '{{to.element.path}}/{{to.element.fileInternalPath}}'. Imports flow down into sub-modules and sideways to visible modules, never up. Pass data up through return values, or move the shared code into a module both sides can see. ${DOC_HINT}`,
      },

      // OVERRIDE: tests are black-box. A file inside a module's tests/
      // folder may not import the module's internals or sub-modules.
      {
        from: { element: { fileInternalPath: `${TESTS_DIR}/**` } },
        disallow: { dependency: { relationship: { to: ["internal", "child"] } } },
        message: `Blocked white-box import: tests are black-box, so a test may import its module's entry points, sibling files in the same ${TESTS_DIR}/ folder, and visible outside modules — never its module's internals or sub-modules. Need this import? Promote the internal to a sub-module, or inject the dependency through the entry point. ${DOC_HINT}`,
      },

      // OVERRIDE: nothing imports test files...
      {
        disallow: { to: { element: { fileInternalPath: `${TESTS_DIR}/**` } } },
        message: `Blocked import of a test file: files inside a ${TESTS_DIR}/ folder may only be imported by sibling test files in the same folder. ${DOC_HINT}`,
      },

      // ...except a test importing its own module's entry points ("*") or
      // its sibling test files ("tests/**"). Being last, this wins over the
      // two disallows above for exactly these two cases.
      {
        from: { element: { fileInternalPath: `${TESTS_DIR}/**` } },
        allow: {
          dependency: { relationship: { to: "internal" } },
          to: { element: { fileInternalPath: ["*", `${TESTS_DIR}/**`] } },
        },
      },
    ],
  },
];
