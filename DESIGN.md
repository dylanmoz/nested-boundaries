# Recursive Deep Modules — Design & Implementation Plan

Read [CONTEXT.md](./CONTEXT.md) first for the vocabulary (Module, Entry Point, Internals, Home Module, Parent Scope, Root Scope, Upward Import, Test File, Black-Box Rule, Type-Only Cycle). This document records the settled design, the tooling research findings, and the implementation plan for the proving-ground repo. All decisions below were settled in a grilling session on 2026-07-11; do not re-litigate them without the user.

## Goal

A folder convention for TypeScript codebases where modules nest fractally and tooling enforces the boundaries **from paths alone** — no per-module configuration, tags, or aliases, at unbounded nesting depth. The deliverable of this repo is a **proving ground**: a small demo tree plus enforcement tooling plus a violation suite proving every rule fires. Extraction into a reusable tool comes later only if the idea survives.

Inspiration: the `setup-ts-deep-modules` skill (flat packages enforced with dependency-cruiser). This project deletes its "packages are flat; a package may not contain another package" constraint and generalizes every rule to unbounded recursion. Philosophical grounding: the `/codebase-design` skill (deep modules, seams, interface-as-test-surface).

## The structure

```
src/
  app.ts                        ← Root Scope (wiring only)
  modules/                      ← modules/ folder at the source root (blessed position)
    logger/                     ← Module (visible to the whole tree)
      index.ts                  ← Entry Point (any root-level file is one)
    checkout/                   ← Module
      index.ts                  ← Entry Point
      client.ts                 ← another Entry Point (multiple allowed; barrels discouraged)
      lib/                      ← Internals (any non-modules/, non-tests/ subfolder)
        totals.ts
      tests/                    ← Test Files (black-box; only place *.test.ts may live)
        checkout.test.ts
      modules/                  ← modules/ folder at a Module root (blessed position)
        taxes/                  ← Sub-Module (private to checkout)
          index.ts
          lib/calc.ts
          tests/taxes.test.ts
        shipping/               ← Sub-Module (sibling of taxes)
          index.ts
          lib/rates.ts
```

- **One compilation unit.** Modules are a path convention: one `package.json`, one `tsconfig`. Not npm workspaces (workspace tooling can't nest packages inside packages' source trees).
- **Terminology is `modules/`, not `packages/`** — deliberately renamed from the original draft to avoid collision with npm packages.
- A file's **Home Module** is the _innermost_ module containing it (critical: files in `taxes/` do NOT count as "inside checkout" for rule purposes).

## The rules

An import is evaluated as (importing file F, resolved target file T). All rules apply to `import type` as much as value imports, except where noted in R5.

**R1 — Entry-point boundary.** From outside a module M, only M's root-level files are importable. Anything in M's subfolders is off-limits.

- ✅ `src/app.ts` → `src/modules/checkout/index.ts`
- ❌ `src/app.ts` → `src/modules/checkout/lib/totals.ts`

**R2 — Visibility = parent-subtree (Go `internal/` semantics).** M's entry points are importable from any file, at any depth, inside M's Parent Scope (the module or source root owning M's `modules/` folder). Outside it, M is invisible — even its entry points.

- ✅ `checkout/modules/shipping/lib/rates.ts` → `checkout/modules/taxes/index.ts` (deep inside a sibling, still within checkout)
- ✅ `checkout/modules/taxes/lib/calc.ts` → `src/modules/logger/index.ts` (sideways to a top-level module — logger's parent scope is the root)
- ❌ `src/modules/auth/index.ts` → `checkout/modules/taxes/index.ts` (auth is outside taxes' parent scope)
- ❌ `src/app.ts` → `checkout/modules/taxes/index.ts` (root bypassing checkout)
- ❌ anyone → `checkout/modules/taxes/modules/vat/index.ts` from outside taxes (grandchild entry points are invisible; go through the chain)

**R3 — Intra-module freedom.** Files sharing a Home Module import each other freely (subject to R4/R5).

- ✅ `checkout/index.ts` → `checkout/lib/totals.ts`
- ❌ `checkout/modules/taxes/lib/calc.ts` → `checkout/lib/totals.ts` (different home modules — this is R1/R6 territory, not intra-module)

**R4 — Black-box tests (strict).** A Test File may import: its home module's entry points, sibling files in the same `tests/` folder, and entry points of modules visible from its location that are _outside_ its home module. It may never import its home module's Internals **or its home module's Sub-Modules** (sub-modules are private decomposition; they have their own `tests/`). Placement rule: `*.test.ts(x)` / `*.spec.ts(x)` files may only exist inside a `tests/` folder — colocated tests are banned (no legal white-box path).

- ✅ `checkout/tests/checkout.test.ts` → `checkout/index.ts`, `checkout/tests/fixture.ts`, `src/modules/auth/index.ts`
- ❌ `checkout/tests/checkout.test.ts` → `checkout/lib/totals.ts`, `checkout/modules/taxes/index.ts`
- ❌ `checkout/lib/totals.test.ts` existing at all
- Rationale: if a test needs to fake a sub-module, the module's interface should accept the dependency (consumer-defined port type exported from the module's own entry point; structural typing means the test imports nothing from the sub-module). The urge to test an internal directly is the signal to promote it to a sub-module.

**R5 — No cycles, any granularity.** File-level and module-level cycles are errors everywhere, including within one module. Exemption: a cycle in which **every** edge is `import type` is legal (erased at runtime, and mutually recursive types are legitimate). Note R6 already kills parent↔child cycles; R5's real work is sibling cycles and intra-module file cycles.

**R6 — No upward imports.** Module code may never import (a) any ancestor module, any surface, or (b) any Root Scope file. Imports flow down (parent→child) and sideways (entry points), never up. Consequences: shared code lives in modules (e.g. a top-level `config` module), root scope is pure wiring, every module is a liftable subtree. Data flows up via return values/parameters, or shared types get pushed down into the child.

**R7 — Structural grammar.** A `modules/` directory may only sit directly at a Module root or the source root; anywhere else (e.g. `checkout/lib/modules/`) is an error — not interpreted, not ignored. A Module may not be named `modules` or `tests` (`lib` is allowed). These keep sub-module enumeration one-`ls` cheap and regexes unambiguous.

## Path aliases

Wanted: root alias `@/*` → `src/*` (tsconfig `paths`), possibly plus a branded alias `@<package-name>/*` → `src/*` later. Start with `@/*` only (one spelling per import). **Fallback decision on record: if alias resolution proves very difficult with the chosen tooling, dropping aliases and going relative-only is acceptable.** Enforcement tooling must resolve the alias before applying path rules — a tool blind to the alias is blind to most sideways imports. Style: relative imports within a module, alias for anything outside.

## Tooling research (verified 2026-07-11 against local clones)

**Host-repo constraint: the eventual target repo uses oxlint + oxfmt, not ESLint.** Oxlint has ESLint-compatible JS-plugin support covering a subset of the ESLint rule API; compatibility of any given plugin is unverified until tested.

**dependency-cruiser** — group matching (`$1`) captures in `from.path`, usable in `to.path`/`to.pathNot`; implementation (`src/utl/regex-util.mjs`, `extractGroups`) runs a **single greedy `.exec()`** — one capture value per dependency, no alternative splits. Consequence: "same innermost module" IS expressible (greedy capture of `^(src/modules/[^/]+(?:/modules/[^/]+)*)/`), but the ancestor ban and full sideways-visibility need _every_ ancestor prefix simultaneously — **not expressible in one static rule at unbounded depth**. Workaround: config is a `.cjs` JS module, so generate depth-indexed rules in a loop (depth cap ~16). Native and exact for R5: `no-circular` + `dependencyTypesNot: ["type-only"]` (docs use exactly this example). Resolves tsconfig `paths` via `options.tsConfig`. CLI-only (no editor feedback). Structure-only checks (R7, test placement) are weak — dependency rules only fire on files participating in imports.

**eslint-plugin-boundaries v4** — rewritten around standalone engine `@boundaries/elements` (separate package in the monorepo). Elements are matched by micromatch patterns (e.g. `modules/*`), form real hierarchies with `parents` chains, and dependencies get computed structural relationships: `internal`, `child`, `descendant`, `sibling`, `parent`, `ancestor`, `uncle`, `nephew` (see `packages/elements/src/Descriptor/Dependency/DependencyDescriptor.ts`). **Recursive same-type nesting is a tested first-class scenario** — integration fixtures use `.../modules/notification/modules/email/...` paths with populated parent chains (`packages/elements/src/__test__/describeElement.integration.spec.ts` ~line 343). Rule translation: allow `child`/`sibling`/`uncle`/`internal`; forbid `ancestor`/`parent` (R6), `descendant` beyond child (R2 grandchild case), `nephew` (R2 sibling-sub-module case). Plugin rules include `element-types`, `entry-point` (which files are importable from outside — R1), `no-private`. No cycle rule (R5 needs dependency-cruiser regardless). Risks to verify: oxlint jsPlugins compatibility (plugin uses settings + import resolution machinery); relationship value for top-level↔top-level modules (both have empty `parents` — sibling check requires non-null parents, so the relationship may be `null`; rules must handle it); `entry-point` rule config for "all root files" + alias resolution under oxlint.

**Ruled out:** Nx and Turborepo `boundaries` (operate on real workspace packages with per-package tags — wrong unit, violates zero-config); Biome `noPrivateImports` (JSDoc per-symbol visibility, different model); oxlint built-in rules (nothing path-hierarchical); `eslint-plugin-project-structure` (unevaluated — parked).

## Recommended stack (Option A) — what "implement the recommended stack" means

1. Scaffold the proving-ground repo: `package.json` (pnpm), `tsconfig.json` (strict; `paths: {"@/*": ["./src/*"]}`), vitest for tests, oxlint + oxfmt to mirror the host repo.
2. Build the example tree above (checkout/taxes/shipping/auth/logger + root `app.ts`), each module visibly deep (entry point delegating to internals), tests black-box per R4.
3. **Experiment #1 — oxlint compatibility:** configure oxlint to load `eslint-plugin-boundaries` v4 as a JS plugin (check current oxlint docs for jsPlugins config syntax — unverified). Element descriptor: `{ type: "module", pattern: "modules/*", mode: "folder" }` (or v4 equivalent); rules allowing `internal/child/sibling/uncle` targets on entry points only, forbidding the rest. Verify: recursion depth ≥3, alias imports, top-level↔top-level (null relationship) semantics.
4. If the plugin won't run under oxlint: **fallback A′** — write a thin custom oxlint JS rule that delegates hierarchy math to `@boundaries/elements` directly (~100 lines of glue; the engine is lint-tool-agnostic). If `@boundaries/elements` itself misbehaves, fallback B below.
5. Rule 5 via dependency-cruiser either way: `.dependency-cruiser.cjs` with `no-circular` + `dependencyTypesNot: ["type-only"]`, `options.tsConfig` for the alias. Also add its entry-point/internals rules as a CI cross-check where expressible (they're depth-limited; that's acceptable for a cross-check).
6. R4 placement + R7 grammar (stray `modules/`, reserved names): small custom checks — either part of the custom oxlint rule or a ~50-line node script in the lint pipeline (dependency-cruiser can't see import-less files).
7. Scripts: `lint:boundaries` running the whole stack; a `check` umbrella with typecheck + tests.
8. **Prove the rules bite** (completion criterion, from the inspiration skill): a violation suite — one fixture per rule per direction (R1 outsider→internals; R2 aunt→niece, root→grandchild, outsider→sibling-sub-module (`nephew`), grandchild entry from outside (`descendant`); R3 cross-module internals; R4 test→own internals, test→own sub-module, colocated test file; R5 value cycle sibling-level, file-level, plus a type-only cycle that must PASS; R6 child→ancestor entry, module→root-scope file; R7 stray `modules/`, module named `modules`/`tests`). Runner asserts: clean tree passes, each fixture fails with the expected rule, revert, passes again. A rules matrix README documents which tool catches which rule.
9. Document the convention: `src/modules/README.md` (copy-me snippet + one paragraph per rule, discourage barrels) + pointer line from repo `CLAUDE.md`/`AGENTS.md` (per the inspiration skill).

## Fallback stack (Option B) — dependency-cruiser only

If both the plugin and `@boundaries/elements` fail: `.dependency-cruiser.cjs` generating depth-indexed rule sets in a loop (depths 1..16) for R1/R2/R3/R6; native `no-circular` for R5; separate node script for R4-placement/R7. Costs: depth cap, no editor feedback, hairy generated regexes, structural blind spots. Keeps everything in one battle-tested tool with zero oxlint coupling.

## Implementation outcome (2026-07-12)

Option A implemented in full; no fallback needed. `pnpm prove` runs the violation suite — all fixtures behave as expected; `pnpm check` is the umbrella. Findings that supersede or sharpen the research above:

- **The plugin rewrite shipped under a new name.** "eslint-plugin-boundaries v4" was released as `@boundaries/eslint-plugin` **v7.0.2** (engine `@boundaries/elements` 3.0.1). Same architecture as researched: element descriptors, computed relationships, `boundaries/dependencies` policy rule (`element-types`/`entry-point` are deprecated shims).
- **Experiment #1 verdict: the plugin runs under oxlint 1.73 `jsPlugins`, fully.** oxlint's JS-plugin runtime provides `context.settings`/`filename`/`physicalFilename`/`cwd`; the `.oxlintrc.json` `settings` key passes arbitrary plugin-namespaced keys through (JSON-serialized, deep-frozen). Alias resolution works via `"import/resolver": { "typescript": ... }` (eslint-module-utils loads `eslint-import-resolver-typescript` in-process). Recursion depth 3 (checkout→taxes→vat), alias imports, and `export … from` re-export edges all verified. `ESLINT_PLUGIN_BOUNDARIES_DEBUG=1` works for diagnosis.
- **The root scope must itself be an element**: `{ "type": "root", "pattern": "src" }`. The `dependencies` rule analyzes no dependencies from files that match no descriptor, so root-scope files were invisible until classified. Bonus: the hierarchy gains a single top, top-level modules get a real parent, and the researched "null relationship between top-level modules" problem dissolves — everything reduces to relationship algebra (allow `internal`/`child`/`sibling`/`uncle` targets, entry points only; forbid `parent`/`ancestor`; default disallow). Pitfall: the root descriptor must use suffix matching (default `partialMatch: true`); with `partialMatch: false` it shadows the innermost-module walk and swallows every file. Consequent guard: no directory named `src` inside the tree (enforced by the structure script).
- **`relationship.from`/`relationship.to` name each side's role** — `relationship.to: "child"` means _the target is the child_. The website doc table reads inverted; verified against `DependencyDescriptor.ts`. Policies here select on the target's role (`relationship.to`).
- **`checkInternals: true` is required.** The `dependencies` rule skips same-element dependencies by default, which silently disables R4's internals ban (caught by the violation suite).
- **Environment:** dependency-cruiser's bin follows the Node release cycle and refuses odd-numbered Node releases (initially hit on Node 25; resolved by moving to Node 24, pinned in `.nvmrc` — a wrapper that bypassed the version gate existed briefly and was removed). TypeScript resolved to the native 7.0.2 compiler, which lacks the JS compiler API — dependency-cruiser then cruises 0 modules silently; pinned `typescript@^5.9`.
- **Structure script owns more than planned:** R4 placement, R7 grammar (stray `modules/`, reserved names, loose files in `modules/`), plus the `src`-name guard; `tests/` folders are blessed only directly at a module root or the source root.
- **Convention doc moved and renamed** (deviation from step 9): it lives at `MODULE-BOUNDARIES.md` at the package root, not `src/modules/README.md`, and is written codebase-agnostic and self-contained (vocabulary inlined, fix guidance per rule) — it is the portable artifact a host codebase carries, and the file every enforcement error message points to.
- **ESLint parity (2026-07-13):** the same policy stack also runs under ESLint natively — `eslint.config.mjs` parses `.oxlintrc.json` (JSONC) and lifts out `settings` + the `boundaries/dependencies` rule, so the two linters share one source of truth and cannot drift. ESLint 10 + `@typescript-eslint/parser`; the violation suite asserts every boundary fixture is caught by both linters with the same message. Host codebases can adopt with either linter (or both); dependency-cruiser and the structure script are linter-agnostic.

## Open items (decide during implementation, low stakes)

- Escape hatch policy (are `oxlint-disable` / depcruise-ignore comments acceptable? lean: allow standard disable comments — visible and greppable — but the violation suite must not use them).
- Branded alias `@<package-name>/*` addition after `@/*` works.
- Exact test-pattern list (`*.test.ts`, `*.test.tsx`, `*.spec.ts`, `*.spec.tsx`).
- Whether `tests/` may contain subfolders (lean: yes, everything under `tests/` is a Test File).
- Package manager for the proving ground assumed pnpm; adjust if the user prefers otherwise.

## The package pivot (2026-07-25)

The proving ground graduated into a publishable package: **`nested-boundaries`**, a pnpm monorepo (`packages/nested-boundaries` + `demo/`). Decisions, each settled with the user:

- **Distribution is a wrapper plugin, not shared config.** The plugin re-exports `@boundaries/eslint-plugin`'s `dependencies` rule as `nested-boundaries/imports` with the settings and policies baked in: `create(context)` delegates to the base rule through `Object.create(context)` with own `settings`/`options` properties (a `Proxy` violates JS invariants — the real context's own properties are read-only and non-configurable). Adoption in either linter is two lines; the policy stack has exactly one home. This dissolved the earlier "single source of truth" adapter (`eslint.config.mjs` parsing `.oxlintrc.json`), which is gone.
- **oxlint `extends` does not merge `settings` through to JS plugins** (oxlint 1.73; `jsPlugins` and `rules` do merge). Verified empirically; it produces a silent false-green, which is why config-sharing approaches were abandoned in favor of the wrapper.
- **The import resolver implementation is baked by absolute path**: `settings["import/resolver"]` keys `require.resolve("eslint-import-resolver-typescript")` from the package's own dependency tree, so adopters on strict layouts (pnpm) need no hoisting luck. The project-specific tsconfig and source-tree root are now inferred per file as recorded in "Per-file workspace roots" below.
- **Folder names are single constants** (`constants.ts`: `modules`, `tests`, `src`) threaded through the rule, the structure walker, and messages — a future configurable folder name (e.g. NestJS codebases preferring another word) is additive, not breaking. Deferred until a real adopter asks.
- **The depcruise cross-check rules were retired.** The depth-indexed R1/R6 regex rules existed to validate the plugin semantics during development (two independent implementations against correlated misunderstanding). With the violation suite as oracle they only produced duplicate diagnostics; the shipped preset (`nested-boundaries/dependency-cruiser`) is cycles-only. Note: dependency-cruiser resolves `extends` with `exportsFields: []` (ignores package exports maps), so the package ships a physical `dependency-cruiser.js` shim at its root.
- **No `init` command, no copied doc.** The README carries the adoption steps; the convention doc ships in the tarball and every diagnostic points at `node_modules/nested-boundaries/MODULE-BOUNDARIES.md` directly (changed 2026-07-26 — the original copy-to-repo-root step left a stale copy after upgrades, and the demo never even did it; the rule's `meta.docs.url` carries the GitHub link for editor clicks). The bin has one namespaced subcommand (`nested-boundaries check-structure [root]`) so future subcommands never break scripts.
- **Three test layers** (updated for Biome, 2026-08-07), each catching what the others can't: (1) `RuleTester` unit tests enumerate the relationship algebra in-process against the built plugin (`packages/nested-boundaries/tests`, fixtures tree + `process.chdir`); (2) the violation suite spawns all five real tools with `demo/` as cwd — the demo is a faithful miniature adopter wired by package name via `workspace:*`; (3) `scripts/e2e-pack.mjs` packs the tarball, npm-installs it into a scratch copy of the demo, and reruns the adopter flow (guards `files`, exports map, bin, dependency declarations; wired as `prepublishOnly`).
- **CJS interop wart:** `@boundaries/eslint-plugin` is CJS; under Node ESM the plugin object arrives at `namespace.default`, while TS nodenext types it as the namespace. `rule.ts` handles both shapes explicitly.

## Biome support (investigated 2026-07-31, implemented 2026-08-07)

Requested for host codebases on Biome; only Biome 2.x matters. Verified against a local clone (`/Users/dylanmozlowski/dev/biome`, v2.5.6) and shipped as a fifth enforcement surface.

- **The wrapper rule can never run under Biome.** No ESLint compat layer; Biome's native JS plugins (mid-2026) are preview-only (`js_plugin` cargo feature, off in stable releases), run on the Boa engine (no Node APIs, so `@boundaries/eslint-plugin`'s resolver machinery cannot load), receive only the file path — no AST, and diagnostics cannot carry spans. Not a target.
- **Shipped instead: `boundaries.grit`, a GritQL plugin** — a second implementation of the boundary policies. The relationship algebra collapses into path-prefix checks ("T visible from F" = F sits inside parentScope(T); entry point = single path segment after the home chain), which GritQL can express: `$filename` is absolute, `resolve()` resolves relative specifiers, the `@/*` alias is a prefix rewrite, dynamic regexes interpolate bound variables. Biome's built-in `noImportCycles` detects file paths only; it cannot see a cycle that appears after grouping disconnected file dependencies by Home Module. R5 therefore lives in the linter-agnostic `check-structure` command for Biome, ESLint, and oxlint alike.

## Home-Module cycle enforcement (2026-07-31)

R5 is part of `nested-boundaries check-structure`, the existing project-wide enforcement surface. The command uses dependency-cruiser's public JavaScript interface to obtain resolved local file dependencies, detects value-bearing file cycles, groups files by their innermost Home Module, and detects cycles again in that collapsed graph. Parallel edges are type-only only when every underlying dependency is type-only; Test File origins and Root Scope are excluded from Module aggregation. Diagnostics contain a deterministic ordered witness and one representative file dependency per Module edge. The legacy dependency-cruiser preset remains exported for compatibility, but its file-cycle result is no longer the authoritative R5 implementation.

- **GritQL implementation traps** (each cost a debugging round): statement snippets like `export { $x } from $source` do not match real specifier lists — match the `JsModuleSource()` node instead, which covers every static import/export form at once; captures made inside `not (…)` or a failed `if` condition do not bind in later branches — structure conditions positively; `.*` before `/src` must be greedy so the LAST `src` segment anchors the source root (sound because check-structure bans inner `src` dirs); plugin `includes` globs match absolute paths, so they need a `**/` prefix (`src/**` silently never matches).
- **Distribution is a file path, with an escape hatch.** Biome references plugins by path only — no npm-name resolution. Primary: `./node_modules/nested-boundaries/boundaries.grit` (reliable under pnpm; breaks under npm/yarn hoisting and Yarn PnP). Escape hatch: `nested-boundaries emit-biome` writes a committed copy, and `check-structure` byte-compares every `boundaries.grit` it finds (skipping node_modules/hidden dirs) against the shipped file — the staleness that killed the copied-doc idea is machine-checked here. The elegant alternative — a shipped config fragment via `"extends": ["nested-boundaries/biome.json"]` — is blocked upstream: Biome resolves the fragment via node resolution (even honors a `"biome"` exports condition) but rebases its plugin paths against the _adopter's_ config dir (`biome_service/src/configuration.rs`, `normalize_relative_paths` after merge), and an extends list cannot contain `"//"`, so a monorepo package config cannot extend both the root and a fragment. Revisit if Biome fixes either.
- **Monorepo verified:** a package-level `biome.json` `{ "root": false, "extends": "//" }` declaring the plugin scopes it to that package (works linting from the repo root and from inside the package; sibling packages untouched); nested relative plugin paths resolve against the nested config's own directory.
- **Known gap:** GritQL cannot touch the filesystem, so a directory import of an internals folder (`@/modules/checkout/lib` → `lib/index.ts`) is misread as an entry point named `lib`. ESLint/oxlint catch it; documented in the README.
- **Parity is suite-enforced, not structural.** The violation suite runs Biome as a fifth tool; every boundary fixture asserts a Biome-specific message, `passes` fixtures assert Biome stays green. A unit test pins the grit file's folder tokens to constants.ts and every message to DOC_HINT. Fixture added while wiring: `r4-import-of-test-file` (the "nothing imports test files" direction had no fixture; all three linters catch it).

## Per-file workspace roots (2026-08-05)

The cwd-relative ESLint/oxlint assumption recorded in the package pivot was
superseded for monorepo support. Each linted file now selects its independent
enforcement universe from the last exact lowercase `src` segment in its normalized
absolute path. The directory above that segment is the workspace-package project
root. Earlier ancestor segments also named `src` are harmless; `check-structure`
continues to reject an illegal nested `src` inside a real source tree.

- The wrapper passes the inferred absolute project root to
  `@boundaries/eslint-plugin`, normalizes all filename surfaces to absolute paths,
  and gives `eslint-import-resolver-typescript` the absolute adjacent
  `tsconfig.json`. Settings are cached per project root, not globally or by cwd.
- Files with no exact lowercase `src` segment remain outside enforcement. Once a
  root exists, the boundaries engine's unknown-file guard runs with a configuration
  diagnostic so classification regressions cannot become silent green runs.
- Resolved targets outside the inferred project root are external package
  dependencies. Bare workspace-package imports therefore use package interfaces;
  explicit relative escapes remain disallowed.
- Public source-root configurability remains deferred. The inference helper accepts
  the canonical source-root name internally so a later rule option is additive.
- Packed npm-workspaces fixtures require centralized and package-local configs to
  work from both the monorepo root and package directories under ESLint 10, oxlint,
  and Biome. Every cell receives a mutation probe; there are no XFAIL cells.
