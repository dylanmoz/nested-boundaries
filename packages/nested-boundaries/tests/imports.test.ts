/**
 * Layer-1 unit tests: the full relationship algebra of the imports rule,
 * exercised in-process with ESLint's RuleTester against the small on-disk
 * tree in tests/fixtures (targets must physically exist for the import
 * resolver; importers are virtual filenames).
 *
 * Runs against the BUILT plugin (dist/), same artifact adopters load — the
 * package test script builds first. Message wording is asserted by the
 * repo-level violation suite; here we assert legality only.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

import { RuleTester } from "eslint";

import plugin from "../dist/index.js";

// The per-file settings infer the fixture root and its own tsconfig just as
// they do in an adopter. chdir keeps RuleTester's relative filenames and the
// physical resolver targets anchored to this fixture codebase.
const fixtureRoot = fileURLToPath(new URL("./fixtures", import.meta.url));
process.chdir(fixtureRoot);

const tester = new RuleTester({
  languageOptions: { ecmaVersion: "latest", sourceType: "module" },
});

/** A bare side-effect import creates the dependency edge under test. */
const imports = (specifier: string) => `import "${specifier}";`;

tester.run("imports", plugin.rules.imports, {
  valid: [
    // intra-module freedom: files sharing a Home Module
    { filename: "src/modules/alpha/lib/probe.ts", code: imports("./inner") },
    { filename: "src/modules/alpha/index.ts", code: imports("./lib/inner") },
    // a module may import its direct child's entry point
    { filename: "src/modules/alpha/index.ts", code: imports("./modules/child") },
    // ...its sibling's entry point
    { filename: "src/modules/alpha/index.ts", code: imports("../beta") },
    // ...and an uncle's entry point, from any depth
    { filename: "src/modules/alpha/modules/child/lib/probe.ts", code: imports("@/modules/beta") },
    {
      filename: "src/modules/alpha/modules/child/modules/grand/index.ts",
      code: imports("@/modules/beta"),
    },
    // root scope imports a top-level module's entry point
    { filename: "src/app.ts", code: imports("@/modules/alpha") },
    // root-scope files import each other freely — this is what makes the
    // rule vacuously green on an unmigrated codebase (see ADOPTION.md)
    { filename: "src/probe.ts", code: imports("@/app") },
    // tests may import their own module's entry points and sibling test files
    { filename: "src/modules/alpha/tests/probe.test.ts", code: imports("../index") },
    { filename: "src/modules/alpha/tests/probe.test.ts", code: imports("./helper") },
    // the source root is the outermost module, so a root tests/ folder works
    // the same way: it may import root-scope files...
    { filename: "src/tests/probe.test.ts", code: imports("../app") },
    // external packages and node builtins are always importable
    { filename: "src/modules/alpha/lib/probe.ts", code: imports("node:path") },
    // Absolute filenames are normalized to the same inferred source root.
    {
      filename: path.join(fixtureRoot, "src/modules/alpha/lib/absolute-probe.ts"),
      code: imports("./inner"),
    },
    // Files with no exact lowercase src segment stay outside enforcement.
    {
      filename: path.join(fixtureRoot, "scripts/probe.ts"),
      code: imports("@/modules/beta/lib/hidden"),
    },
  ],
  invalid: [
    // another module's internals (entry-point boundary)
    {
      filename: "src/modules/alpha/lib/probe.ts",
      code: imports("@/modules/beta/lib/hidden"),
      errors: 1,
    },
    // The same boundary applies when the linter supplies an absolute filename.
    {
      filename: path.join(fixtureRoot, "src/modules/alpha/lib/absolute-probe.ts"),
      code: imports("@/modules/beta/lib/hidden"),
      errors: 1,
    },
    // own child's internals — visibility stops at the child's entry points
    {
      filename: "src/modules/alpha/index.ts",
      code: imports("./modules/child/lib/deep"),
      errors: 1,
    },
    // a sibling's sub-module (nephew) — not visible
    {
      filename: "src/modules/alpha/index.ts",
      code: imports("@/modules/beta/modules/nephew"),
      errors: 1,
    },
    // own grandchild (descendant) — must go through the chain
    {
      filename: "src/modules/alpha/index.ts",
      code: imports("./modules/child/modules/grand"),
      errors: 1,
    },
    // upward: child to parent entry point
    {
      filename: "src/modules/alpha/modules/child/index.ts",
      code: imports("../../index"),
      errors: 1,
    },
    // upward: grandchild to distant ancestor
    {
      filename: "src/modules/alpha/modules/child/modules/grand/index.ts",
      code: imports("@/modules/alpha"),
      errors: 1,
    },
    // upward: module code to a root-scope file
    { filename: "src/modules/alpha/lib/probe.ts", code: imports("@/app"), errors: 1 },
    // Each source tree is an independent universe; a relative path may not
    // escape it even though bare workspace-package imports are external.
    { filename: "src/app.ts", code: imports("../outside"), errors: 1 },
    // root scope reaching into a module's internals
    { filename: "src/probe.ts", code: imports("@/modules/alpha/lib/inner"), errors: 1 },
    // black-box tests: no white-boxing internals
    {
      filename: "src/modules/alpha/tests/probe.test.ts",
      code: imports("../lib/inner"),
      errors: 1,
    },
    // black-box tests: no importing the module's sub-modules
    {
      filename: "src/modules/alpha/tests/probe.test.ts",
      code: imports("../modules/child"),
      errors: 1,
    },
    // ...but never a top-level module: those are the root scope's
    // sub-modules, black-boxed from its tests like any other module's
    { filename: "src/tests/probe.test.ts", code: imports("@/modules/alpha"), errors: 1 },
    // nothing outside a tests/ folder imports a test file
    { filename: "src/modules/alpha/index.ts", code: imports("./tests/helper"), errors: 1 },
  ],
});
