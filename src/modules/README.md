# Recursive Deep Modules

This tree follows the Recursive Deep Modules convention: modules nest fractally, each
exposes a small public surface, and tooling enforces every boundary **from paths alone**.
Vocabulary (Module, Entry Point, Internals, Home Module, Parent Scope, Root Scope) is
defined in [CONTEXT.md](../../CONTEXT.md).

## Copy-me

```text
src/
  app.ts                        ← Root Scope (wiring only)
  modules/
    logger/                     ← Module, visible to the whole tree
      index.ts                  ← Entry Point (any root-level file is one)
    checkout/
      index.ts                  ← Entry Point
      client.ts                 ← another Entry Point (multiple allowed)
      lib/                      ← Internals (any non-modules/, non-tests/ folder)
        totals.ts
      tests/                    ← Test Files (black-box; the only place *.test.ts may live)
        checkout.test.ts
      modules/                  ← Sub-Modules (private to checkout)
        taxes/
          index.ts
          lib/calc.ts
          tests/taxes.test.ts
```

Style: relative imports within a module, the `@/*` alias for anything outside.
All rules apply to `import type` exactly as to value imports — except R5's
type-only-cycle exemption.

## The rules

**R1 — Entry-point boundary.** From outside a module, only its root-level files are
importable. Everything in its subfolders is off-limits. A file is public because of
where it sits, not because of any declaration — so avoid barrels: don't re-export a
sub-module or internals wholesale from `index.ts`; add a second entry-point file when
a distinct surface is needed.

**R2 — Visibility is the parent subtree.** A module's entry points are importable from
any file, at any depth, inside the module or source root that owns its `modules/`
folder (Go `internal/` semantics). Outside that subtree the module is invisible — even
its entry points. Reaching a sibling's sub-module or any grandchild directly is an
error; go through the chain.

**R3 — Intra-module freedom.** Files sharing a Home Module import each other freely.
The Home Module is the *innermost* module containing a file: files of a sub-module are
not "inside" the parent for rule purposes.

**R4 — Black-box tests.** A test file may import its home module's entry points,
sibling files in the same `tests/` folder, and entry points of modules visible from its
location that are outside its home module. It may never import its home module's
internals or sub-modules. `*.test.ts(x)` / `*.spec.ts(x)` files may only exist inside a
`tests/` folder. If a test wants to fake a sub-module, give the module's interface a
port type instead; if you itch to test an internal directly, promote it to a
sub-module.

**R5 — No cycles, any granularity.** File-level and module-level cycles are errors
everywhere, including within one module. Exception: a cycle in which **every** edge is
`import type` is legal (erased at runtime).

**R6 — No upward imports.** Module code may never import an ancestor module (any
surface) or a Root Scope file. Imports flow down and sideways, never up. Shared code
lives in modules (e.g. a top-level `config` module); the root scope is pure wiring;
data flows up via return values, or shared types get pushed down into a child.

**R7 — Structural grammar.** A `modules/` directory may only sit directly at a Module
root or the source root. A Module may not be named `modules` or `tests`, and no
directory inside `src/` may be named `src`. `tests/` folders sit directly at a Module
root (or the source root) only.

## Enforcement

Three tools, wired into `pnpm lint:boundaries` (see the repo README for the full
matrix): the `@boundaries/eslint-plugin` policies in [.oxlintrc.json](../../.oxlintrc.json)
(R1–R4, R6), dependency-cruiser (R5 + cross-checks), and
[scripts/check-structure.mjs](../../scripts/check-structure.mjs) (R4 placement, R7).
`pnpm prove` runs the violation suite that demonstrates every rule fires.
