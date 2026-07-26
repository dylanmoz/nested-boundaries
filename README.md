# package-boundaries — Recursive Deep Modules proving ground

A small demo tree plus enforcement tooling plus a violation suite proving that the
**Recursive Deep Modules** convention can be enforced from paths alone, at unbounded
nesting depth, with zero per-module configuration.

- [MODULE-BOUNDARIES.md](./MODULE-BOUNDARIES.md) — the convention itself: the portable,
  codebase-agnostic doc that error messages point to (rules, vocabulary, fix guidance).
  This is the file a codebase adopting the convention would carry at its package root.
- [CONTEXT.md](./CONTEXT.md) — the design vocabulary for this proving ground
- [DESIGN.md](./DESIGN.md) — settled rules, tooling research, implementation plan and outcome

## Stack

| Tool | Role |
| --- | --- |
| `@boundaries/eslint-plugin` — under **oxlint** (JS plugin) and **ESLint** (natively) | Primary boundary enforcement: R1, R2, R3, R4 (imports), R6 — one policy stack in [.oxlintrc.json](./.oxlintrc.json), lifted into ESLint by [eslint.config.mjs](./eslint.config.mjs) |
| dependency-cruiser | R5 cycles (type-only cycles exempt) + depth-indexed cross-checks for R1/R6 — [.dependency-cruiser.cjs](./.dependency-cruiser.cjs) |
| [scripts/check-structure.mjs](./scripts/check-structure.mjs) | R4 test placement + R7 structural grammar (things import-based tools can't see) |
| tsc, vitest, oxfmt | Typecheck, black-box tests, formatting |

## Rules matrix

| Rule | boundaries plugin (oxlint + ESLint) | dependency-cruiser | check-structure |
| --- | --- | --- | --- |
| R1 entry-point boundary | ✅ primary | ✅ cross-check (root scope exact; module→foreign internals to depth 16) | — |
| R2 visibility = parent subtree | ✅ primary | ✅ partial (root scope → anything deep) | — |
| R3 intra-module freedom | ✅ (allow policy; violations surface as R1/R2) | — | — |
| R4 black-box tests | ✅ imports | — | ✅ placement |
| R5 no cycles (type-only exempt) | — | ✅ primary | — |
| R6 no upward imports | ✅ primary | ✅ cross-check (ancestor to depth 16; root scope exact) | — |
| R7 structural grammar | — | — | ✅ primary |

## Scripts

```sh
pnpm check            # typecheck + tests + the whole enforcement stack
pnpm lint:boundaries  # oxlint + eslint (same policies) + cycles + structure
pnpm prove            # violation suite: every rule fires, tree is clean again after
```

`pnpm prove` applies 22 fixtures (one per rule per direction, from
[scripts/violations/fixtures.mjs](./scripts/violations/fixtures.mjs)) to the clean tree
and asserts the expected tool fails with the expected error message — including one
must-pass fixture proving type-only cycles are legal. Every distinct violation message
of every tool is exercised by at least one fixture.

## How enforcement works

One element descriptor per concept, both in [.oxlintrc.json](./.oxlintrc.json):

```json
{ "type": "module", "pattern": "modules/*", "capture": ["moduleName"] },
{ "type": "root",   "pattern": "src" }
```

Suffix matching classifies every file by its **innermost** `modules/*` match and builds
the full ancestor chain above it, at any depth. Making the source root itself an
element gives the hierarchy a single top, so the whole rule set collapses into
relationship algebra on the target's role: allow `internal`, `child`, `sibling`, and
`uncle` (entry points only for the last three); forbid `parent` and `ancestor`; default
deny everything else. Test-file policies key off `fileInternalPath: "tests/**"`.

Two config flags matter: `checkInternals: true` (the rule skips same-module
dependencies by default, which R4 needs) and the `import/resolver: typescript` setting
(resolves the `@/*` alias before path rules apply).

## One policy stack, two linters

`@boundaries/eslint-plugin` is a native ESLint plugin that oxlint can also load as a
JS plugin, so the same rule runs under both linters. To keep them from drifting, the
policy stack is authored **once**, in [.oxlintrc.json](./.oxlintrc.json) (plain JSONC):
oxlint consumes it as its rc file, and [eslint.config.mjs](./eslint.config.mjs) parses
the same file and lifts out the `settings` and `boundaries/dependencies` rule. The
violation suite asserts parity: every boundary fixture must be caught by **both**
linters with the same message.

Adopting in another codebase:

- **oxlint codebase** — copy the `jsPlugins`, `settings`, and `rules` blocks of
  [.oxlintrc.json](./.oxlintrc.json) into your rc file, add
  `MODULE-BOUNDARIES.md` at the package root, and install
  `@boundaries/eslint-plugin` + `eslint-import-resolver-typescript`.
- **ESLint codebase** — copy **two** files: [eslint.config.mjs](./eslint.config.mjs)
  (merge its config entry into your flat config) and
  [.oxlintrc.json](./.oxlintrc.json), which the adapter reads at runtime — despite the
  name it is just the policy stack in plain JSONC. Rename it to taste (e.g.
  `boundaries.jsonc`), update the path in the adapter, and delete the oxlint-only
  `jsPlugins` and `ignorePatterns` keys. Install `@boundaries/eslint-plugin`,
  `eslint-import-resolver-typescript`, `@typescript-eslint/parser`, and
  `jsonc-parser`; no oxlint install needed. (Prefer a single file? Inline the
  `settings` and rule options directly into your flat config and drop the JSONC file
  plus `jsonc-parser` — at the cost of re-extracting them if you ever add oxlint.)
- Either way, bring [.dependency-cruiser.cjs](./.dependency-cruiser.cjs) for cycles and
  [scripts/check-structure.mjs](./scripts/check-structure.mjs) for the structural
  grammar — both are linter-agnostic.

## Environment notes

- Node 24 (see [.nvmrc](./.nvmrc)): dependency-cruiser follows the Node release cycle
  and its CLI refuses odd-numbered releases, so stay on an even-numbered Node.
- typescript is pinned to 5.9.x: dependency-cruiser needs the JS compiler API, which
  the native TS 7 compiler doesn't ship (it silently cruises 0 modules).
