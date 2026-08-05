# nested-boundaries (monorepo)

Monorepo for `nested-boundaries` — the Recursive Deep Modules convention as an npm
package (lint rule for ESLint + oxlint, GritQL plugin for Biome, dependency-cruiser
preset, `check-structure`/`emit-biome` CLI). **Read
[MODULE-BOUNDARIES.md](./packages/nested-boundaries/MODULE-BOUNDARIES.md) before
adding or moving any file under `demo/src/`** — module boundaries are enforced from
paths alone (entry points, visibility, black-box tests, no cycles, no upward imports).

- Layout: [packages/nested-boundaries](./packages/nested-boundaries) is the product;
  [demo/](./demo) is a miniature adopting codebase wired to it by package name and is
  the integration fixture. The plugin bakes all settings in — adopters and the demo
  configure nothing beyond two lines per tool.
- Vocabulary: [CONTEXT.md](./CONTEXT.md). Design decisions and tooling findings:
  [DESIGN.md](./DESIGN.md) — do not re-litigate settled decisions without the user.
- Verify changes with `pnpm check`; prove enforcement still bites with `pnpm prove`;
  prove the tarball works with `pnpm e2e`. The package must be built (`pnpm build`)
  before the demo's linters or the suites can run.
- Style: package source is TypeScript (`src/` → `dist/`, plain tsc). In the demo tree:
  relative imports within a module, `@/*` alias outside; no barrels; tests are
  black-box in `tests/` folders only.

## Agent skills

### Issue tracker

Issues and PRDs are tracked in this repo's GitHub Issues. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the five default triage labels. See `docs/agents/triage-labels.md`.

### Domain docs

This repo uses a single-context layout. See `docs/agents/domain.md`.
