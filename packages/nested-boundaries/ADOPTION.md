# Adopting nested-boundaries in an existing codebase

A migration playbook for bringing an existing, unstructured codebase under the
Recursive Deep Modules convention ([MODULE-BOUNDARIES.md](./MODULE-BOUNDARIES.md))
— incrementally, one module at a time, with every commit green. It is written
to be executed by an AI agent working on the human's behalf; the judgment
calls it cannot make alone are marked **ask the human**.

## Why incremental adoption works

Three properties of the enforcement make a gradual migration safe:

1. **The lint rule is vacuously green on day one.** With no `modules/` folder,
   every file under the source root is root scope, imports between root-scope
   files are unrestricted, and the rule reports nothing. Enforcement grows
   exactly as fast as `modules/` does — code is fully policed from the moment
   it moves in, and never before.
2. **Legacy code may consume migrated modules immediately.** Root scope may
   import any top-level module's entry points, so each carved module is
   usable by the untouched remainder the moment it lands. There is no big
   bang and no parallel world.
3. **The rules dictate the order.** A module may never import root-scope code
   (R6). Therefore a piece of code can only become a module once everything
   it imports is an npm package, a Node builtin, or an already-migrated
   module. **Migrate bottom-up, dependencies first.** This is the one law of
   the whole migration; everything else is procedure.

## Phase 0 — install and triage (one session)

Wire up the enforcement tools per the [README](./README.md). Then run each and triage
what is already red — only three kinds of pre-existing debt can be:

- **Colocated test files** (`*.test.*` / `*.spec.*` under the source root but
  outside `tests/` folders), flagged by `check-structure`. Mechanical fix:
  move them to a directory **outside the source root** (e.g. a top-level
  `tests-legacy/`, mirroring the tree; point the test runner at it). Files
  outside the source root are invisible to every tool here, so this makes the
  structure check green without touching test content. Each test migrates
  back into its module's `tests/` folder — rewritten black-box — when its
  subject becomes a module.
- **Directories named `modules`, `tests`, or `src`** in positions the grammar
  reserves (R7), flagged by `check-structure`. Rename them.
- **Pre-existing import cycles**, flagged by `depcruise` (or Biome's
  `noImportCycles`, if that is your cycles tool — its diagnostics are per-file,
  so the quarantine trick below applies to `depcruise` only). Breaking cycles is
  its own workstream (extract the shared piece downward, or make backward
  edges `import type` where only types flow). If the knot is large, **ask the
  human** whether to fix cycles first or quarantine them by pointing the
  cycles script at the migrated subtree: `depcruise src/modules` instead of
  `depcruise src` (the path is just the CLI argument; the preset is
  unchanged). The scoped run starts green and cycle-checks every module the
  moment it lands; cycles wholly inside legacy root-scope code go unreported
  until you widen back. Nothing about migrated code is lost: while the lint
  rule is green a module cannot import root-scope code, so no cycle can span
  the boundary. Widening back to `depcruise src` is part of finishing the
  migration.

From the end of phase 0 onward, **every commit must leave typecheck, tests,
and every enforcement tool green.** That invariant is what makes the
migration pausable at any point.

## Phase 1+ — the carving loop

Repeat until the root scope is wiring only:

**1. Select a candidate.** Scan root-scope code for a cohesive capability —
something you can name with a domain noun (`invoice-rendering`, `session`,
`rate-limits`), not a layer or a grab bag. Then verify the law: every import
in the candidate's files must resolve to an npm package, a builtin, or an
existing module. Rank candidates by fewest legacy dependencies; leaves first.

**2. Design its surface before moving anything.** Grep for every place the
rest of the codebase uses the candidate's exports — the set actually used
from outside is the starting surface, and it is usually far smaller than what
the files export. Write the entry point(s) to expose exactly that, with
named, purposeful exports. If the surface comes out enormous, the candidate
is probably two modules or is not cohesive — reconsider before proceeding.

**3. Move the code.** Create `src/modules/<name>/`; entry point(s) at the
root, implementation in internals folders (`lib/` or any name). Update all
outside importers to the entry point. Root-relative aliases or relative
imports both work; match the codebase's style.

**4. Migrate its tests black-box.** The candidate's tests move to
`<name>/tests/`, importing only the entry points. A test that needs an
internal is a design signal, not an obstacle: either the internal deserves
promotion to a sub-module (with its own `tests/`), or the behavior should be
observable through the surface, or the test is testing an implementation
detail and should say so to the human. **Ask the human** before promoting or
deleting.

**5. Verify and commit.** Typecheck, test suite, your linter(s), the cycles
check, `check-structure` — all green, one commit per module.

**When a candidate needs legacy code:** either migrate that dependency first
(recurse — this is the normal case), or invert the dependency: have the
module accept the capability as a parameter through its entry-point types
instead of importing it. Never copy legacy code into a module to break the
tie without telling the human.

**When to nest:** don't force sub-modules early. Nest when a module's
internals grow a cohesive cluster with its own testing needs — that is what
sub-module promotion is for. A first pass that produces a flat
`src/modules/` with no nesting is a fine outcome.

## Anti-patterns — the ways to comply without benefiting

An agent can satisfy every rule and still produce a worthless structure.
These are all technically legal and all defeat the purpose:

- **The mega-module.** Moving everything into `src/modules/app/` makes the
  convention a no-op. A module should be one capability; if you cannot state
  its purpose in a sentence without "and", split it.
- **Barrel entry points.** `export * from "./lib/whatever"` republishes the
  internals wholesale and the boundary hides nothing. Entry points are
  designed surfaces: named exports someone outside actually needs. Treat
  `export *` as banned.
- **Everything at the module root.** Every root-level file is public, so a
  module whose files all sit at its root has no internals — move
  implementation into subfolders and keep the root minimal.
- **The `utils` / `shared` / `common` module.** A dumping ground with no
  cohesion accretes forever. Split by what the code is *for* (a `config`
  module is fine; a `helpers` module is not).
- **Layers as modules.** Mapping `controllers/`, `services/`, `models/` to
  modules recreates horizontal layering — every feature still smears across
  all of them. Modules are vertical: a capability with its interface,
  logic, and persistence inside.
- **Disable comments.** Standard `eslint-disable` / oxlint / `biome-ignore`
  suppressions work mechanically, but a migration that leans on them is
  hiding its backlog. Leave code in the root scope until it can genuinely move.

## Definition of done

The source root contains wiring and composition only; every capability lives
in a module; `tests-legacy/` (or equivalent) is empty and deleted; every
enforcement tool runs in CI, with `depcruise` back on the full source root if
it was scoped down during triage. From then on, MODULE-BOUNDARIES.md is the
day-to-day reference and this file is history.
