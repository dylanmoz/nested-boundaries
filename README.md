# package-boundaries — home of `nested-boundaries`

Monorepo for [**nested-boundaries**](./packages/nested-boundaries/README.md): the
Recursive Deep Modules convention (fractally nested modules, boundaries enforced from
paths alone) packaged as one npm install for ESLint **and** oxlint codebases.

Adopting the convention? Everything you need is the
[package README](./packages/nested-boundaries/README.md). This file maps the repo for
people working _on_ the package.

## Layout

| Path                                                       | What it is                                                                                                                                                                                                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [packages/nested-boundaries](./packages/nested-boundaries) | The product: lint rule (both linters), cycles-only dependency-cruiser preset, `check-structure` CLI, and [MODULE-BOUNDARIES.md](./packages/nested-boundaries/MODULE-BOUNDARIES.md) — the codebase-agnostic convention doc every error message points to |
| [demo/](./demo)                                            | A miniature **adopting codebase**: real module tree under `demo/src`, wired to the package exactly as a consumer would be (two-line linter configs, preset `extends`, bin script). Doubles as the integration fixture                                   |
| [scripts/violations](./scripts/violations)                 | The violation suite: fixtures applied to the demo tree, asserting each rule fires in the right tool with the right message                                                                                                                              |
| [scripts/e2e-pack.mjs](./scripts/e2e-pack.mjs)             | Packaging e2e: packs the tarball, installs it into a scratch copy of the demo with npm, reruns the adopter flow                                                                                                                                         |
| [CONTEXT.md](./CONTEXT.md) / [DESIGN.md](./DESIGN.md)      | Design vocabulary; settled decisions, tooling research, and implementation outcomes                                                                                                                                                                     |

## Three test layers

1. **Unit** ([packages/nested-boundaries/tests](./packages/nested-boundaries/tests)) —
   ESLint `RuleTester` enumerates the full relationship algebra (internal / child /
   sibling / uncle / nephew / descendant / parent / ancestor / root scope / tests) in
   milliseconds, against the built plugin.
2. **Integration** (`pnpm prove`) — spawns the real oxlint, ESLint, dependency-cruiser,
   and CLI against the demo, applies 23 violation fixtures, and asserts the expected
   tool fails with the expected message — including that **both linters catch every
   boundary fixture with identical messages**, and that a type-only cycle passes.
3. **Packaging** (`pnpm e2e`, also `prepublishOnly`) — proves the _tarball_ works:
   `files` whitelist, exports map, bin, and dependency declarations, on a flat npm
   `node_modules`.

Each layer catches a class of bug the others are blind to.

## Working on it

```sh
pnpm build   # tsc: packages/nested-boundaries/src -> dist
pnpm check   # build + unit tests + the demo's full check (typecheck, tests, all four tools)
pnpm prove   # the violation suite
pnpm e2e     # the packaging e2e
```

Environment notes: Node 24 (`.nvmrc`) — dependency-cruiser's CLI refuses odd-numbered
releases; typescript stays on 5.x because dependency-cruiser needs the JS compiler API
(the native TS 7 compiler silently cruises 0 modules); oxlint JS plugins are alpha —
parity between the linters is exactly what the violation suite asserts.
