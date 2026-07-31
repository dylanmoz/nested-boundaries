/**
 * One fixture per rule per direction. Each fixture is an overlay of file
 * contents applied to the clean demo tree (paths relative to demo/); `expect`
 * names every tool that must fail and a regex its output must match. A
 * fixture with `passes: true` must leave every tool green (the legality
 * proof for type-only cycles).
 *
 * oxlint and eslint expectations are always paired with the same regex: both
 * linters run the identical nested-boundaries plugin with its baked-in
 * policies, and the suite proves the parity holds. biome runs the shipped
 * GritQL implementation of those boundary policies. Project-wide cycles are
 * asserted through check-structure for all three linter choices; depcruise
 * expectations retain compatibility coverage for the legacy preset.
 *
 * Probe files use re-export one-liners (`export { x } from "target"`) so they
 * introduce a dependency edge without tripping unrelated lint rules.
 */

export const fixtures = [
  {
    id: "r1-root-scope-to-internals",
    description: "root scope reaches into a module's internals",
    files: {
      "src/probe.ts": 'export { subtotal as probe } from "@/modules/checkout/lib/totals";\n',
    },
    expect: {
      biome: /root-level files/,
      oxlint: /root-level files/,
      eslint: /root-level files/,
    },
  },
  {
    id: "r1-cross-module-internals",
    description: "a module reaches into a sibling module's internals (also the R3 negative)",
    files: {
      "src/modules/auth/lib/probe.ts":
        'export { subtotal as probe } from "@/modules/checkout/lib/totals";\n',
    },
    expect: {
      biome: /root-level files/,
      oxlint: /root-level files/,
      eslint: /root-level files/,
    },
  },
  {
    id: "r2-aunt-to-niece",
    description: "a top-level module imports a sibling's sub-module entry point",
    files: {
      "src/modules/auth/lib/probe.ts":
        'export { taxFor as probe } from "@/modules/checkout/modules/taxes";\n',
    },
    expect: {
      biome: /invisible module/,
      oxlint: /root-level files/,
      eslint: /root-level files/,
    },
  },
  {
    id: "r2-root-to-grandchild",
    description: "root scope bypasses checkout and imports its sub-module entry point",
    files: {
      "src/probe.ts": 'export { taxFor as probe } from "@/modules/checkout/modules/taxes";\n',
    },
    expect: {
      biome: /invisible module/,
      oxlint: /root-level files/,
      eslint: /root-level files/,
    },
  },
  {
    id: "r2-sibling-submodule-nephew",
    description: "a module imports its sibling's sub-module (nephew) entry point",
    files: {
      "src/modules/checkout/modules/shipping/lib/probe.ts":
        'export { vatRate as probe } from "../../taxes/modules/vat";\n',
    },
    expect: {
      biome: /invisible module/,
      oxlint: /root-level files/,
      eslint: /root-level files/,
    },
  },
  {
    id: "r2-grandchild-entry-descendant",
    description: "a module imports its grandchild's entry point instead of going through the chain",
    files: {
      "src/modules/checkout/probe.ts":
        'export { vatRate as probe } from "./modules/taxes/modules/vat";\n',
    },
    expect: {
      biome: /invisible module/,
      oxlint: /root-level files/,
      eslint: /root-level files/,
    },
  },
  {
    id: "r4-test-to-own-internals",
    description: "a test file white-boxes its home module's internals",
    files: {
      "src/modules/checkout/tests/probe.test.ts":
        'export { subtotal as probe } from "../lib/totals";\n',
    },
    expect: {
      biome: /black-box/,
      oxlint: /black-box/,
      eslint: /black-box/,
    },
  },
  {
    id: "r4-test-to-own-submodule",
    description: "a test file imports its home module's sub-module",
    files: {
      "src/modules/checkout/tests/probe.test.ts":
        'export { taxFor as probe } from "../modules/taxes";\n',
    },
    expect: {
      biome: /black-box/,
      oxlint: /black-box/,
      eslint: /black-box/,
    },
  },
  {
    id: "r4-root-test-to-top-level-module",
    description:
      "a root-scope test imports a top-level module (the source root is the outermost module; its tests/ is black-box like any other)",
    files: {
      "src/tests/wiring.test.ts": 'export { createLogger as probe } from "@/modules/logger";\n',
    },
    expect: {
      biome: /black-box/,
      oxlint: /black-box/,
      eslint: /black-box/,
    },
  },
  {
    id: "r4-import-of-test-file",
    description: "non-test module code imports a file from its own tests/ folder",
    files: {
      "src/modules/checkout/probe.ts": 'export { sampleCart as probe } from "./tests/fixtures";\n',
    },
    expect: {
      biome: /import of a test file/,
      oxlint: /import of a test file/,
      eslint: /import of a test file/,
    },
  },
  {
    id: "r4-colocated-test-file",
    description: "a test-pattern file exists outside a tests/ folder",
    files: {
      "src/modules/checkout/lib/colocated.test.ts": "export {};\n",
    },
    expect: {
      structure: /\[R4\].*colocated\.test\.ts/,
    },
  },
  {
    id: "r4-colocated-test-at-module-root",
    description: "a test-pattern file sits at a Module root instead of in tests/",
    files: {
      "src/modules/checkout/root-colocated.test.ts": "export {};\n",
    },
    expect: {
      structure: /\[R4\].*root-colocated\.test\.ts/,
    },
  },
  {
    id: "r4-stray-tests-dir",
    description: "a tests/ folder sits inside a module's internals",
    files: {
      "src/modules/checkout/lib/tests/probe.test.ts": "export {};\n",
    },
    expect: {
      structure: /\[R4\].*lib\/tests/,
    },
  },
  {
    id: "r5-sibling-module-cycle",
    description:
      "two sibling modules import each other's entry points (boundary-legal, cycle-illegal)",
    files: {
      "src/modules/checkout/modules/taxes/index.ts": [
        'import { roundToCents } from "./lib/calc";',
        'import { vatRate } from "./modules/vat";',
        'import { shippingFor } from "../shipping";',
        "",
        "export function taxFor(subtotal: number, region: string): number {",
        "  return roundToCents(subtotal * vatRate(region)) + shippingFor(0, region) * 0;",
        "}",
        "",
      ].join("\n"),
    },
    expect: {
      depcruise: /no-cycles/,
      structure: /\[R5\].*(?:File|Module) dependency cycle/,
    },
  },
  {
    id: "r5-intra-module-file-cycle",
    description: "two files inside one module form a value cycle",
    files: {
      "src/modules/checkout/lib/cycle-a.ts":
        'import { b } from "./cycle-b";\nexport const a: number = b + 1;\n',
      "src/modules/checkout/lib/cycle-b.ts":
        'import { a } from "./cycle-a";\nexport const b: number = a + 1;\n',
    },
    expect: {
      depcruise: /no-cycles/,
      structure: /\[R5\].*File dependency cycle/,
    },
  },
  {
    id: "r5-type-only-cycle-is-legal",
    description: "a cycle in which every edge is `import type` must pass every tool",
    files: {
      "src/modules/checkout/lib/shape-a.ts":
        'import type { B } from "./shape-b";\nexport interface A {\n  b: B | null;\n}\n',
      "src/modules/checkout/lib/shape-b.ts":
        'import type { A } from "./shape-a";\nexport interface B {\n  a: A | null;\n}\n',
    },
    passes: true,
  },
  {
    id: "r5-disconnected-module-cycle",
    description: "disconnected file dependencies form a cycle after grouping files by Home Module",
    files: {
      "src/modules/checkout/modules/shipping/lib/module-cycle-probe.ts":
        'export { taxFor as probe } from "../../taxes";\n',
      "src/modules/checkout/modules/taxes/lib/module-cycle-probe.ts":
        'export { shippingFor as probe } from "../../shipping";\n',
    },
    expect: {
      structure: /\[R5\].*Module dependency cycle/,
    },
  },
  {
    id: "r6-child-to-ancestor-entry",
    description: "a sub-module imports its ancestor module's entry point",
    files: {
      "src/modules/checkout/modules/taxes/lib/probe.ts":
        'export { checkout as probe } from "../../../index";\n',
    },
    expect: {
      biome: /upward import/,
      oxlint: /upward import/,
      eslint: /upward import/,
    },
  },
  {
    id: "r6-module-to-root-scope",
    description: "module code imports a root-scope file",
    files: {
      "src/modules/auth/lib/probe.ts": 'export { main as probe } from "@/app";\n',
    },
    expect: {
      biome: /upward import/,
      oxlint: /upward import/,
      eslint: /upward import/,
    },
  },
  {
    id: "r7-stray-modules-dir",
    description: "a modules/ directory sits inside a module's internals",
    files: {
      "src/modules/checkout/lib/modules/sneaky/index.ts": "export const sneaky = true;\n",
    },
    expect: {
      structure: /\[R7\].*lib\/modules/,
    },
  },
  {
    id: "r7-module-named-modules",
    description: 'a Module is named "modules"',
    files: {
      "src/modules/checkout/modules/modules/index.ts": "export const nope = true;\n",
    },
    expect: {
      structure: /\[R7\].*named "modules"/,
    },
  },
  {
    id: "r7-module-named-tests",
    description: 'a Module is named "tests"',
    files: {
      "src/modules/tests/index.ts": "export const nope = true;\n",
    },
    expect: {
      structure: /\[R7\].*named "tests"/,
    },
  },
  {
    id: "r7-loose-code-in-modules-dir",
    description: "a loose code file sits directly inside a modules/ directory",
    files: {
      "src/modules/loose.ts": "export const loose = true;\n",
    },
    expect: {
      structure: /\[R7\].*only Module directories/,
    },
  },
  {
    id: "r7-modules-inside-tests",
    description: "a modules/ directory sits inside a tests/ folder",
    files: {
      "src/modules/checkout/tests/modules/probe.ts": "export const probe = true;\n",
    },
    expect: {
      structure: /\[R7\].*inside a tests\/ folder/,
    },
  },
  {
    id: "r7-dir-named-src",
    description: 'a directory inside the source tree is named "src"',
    files: {
      "src/modules/checkout/lib/src/probe.ts": "export const probe = true;\n",
    },
    expect: {
      structure: /\[R7\].*named "src"/,
    },
  },
];
