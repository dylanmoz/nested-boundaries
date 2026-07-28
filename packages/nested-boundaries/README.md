<!-- npm renders this file; GitHub renders the repo-root README, whose product
     sections mirror this one. If you edit here, update there. -->

# nested-boundaries

Enforce the **Recursive Deep Modules** convention from paths alone: modules nest
fractally under `modules/` folders, every module exposes only its root-level files as
entry points, visibility follows the directory tree, tests are black-box, and nothing
imports upward — at unbounded nesting depth, with **zero per-module configuration**.

The convention itself — vocabulary, rules, and fix guidance — lives in
[MODULE-BOUNDARIES.md](./MODULE-BOUNDARIES.md), which ships inside the package. Every
error message points at `node_modules/nested-boundaries/MODULE-BOUNDARIES.md`, so the
doc is always the version you installed. Tip: reference that path from your
`CLAUDE.md` / `AGENTS.md` so coding agents onboard to the rules too.

## What you get

One package, four enforcement surfaces (no single tool can see everything):

| Surface                                       | Enforces                                                                                         | Why it exists                                                     |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| `nested-boundaries/imports` lint rule         | entry-point boundaries, visibility, upward imports, black-box test imports                       | works in **ESLint and oxlint**, with editor feedback              |
| `nested-boundaries/dependency-cruiser` preset | no import cycles (type-only cycles exempt)                                                       | the one check a lint rule can't do                                |
| `nested-boundaries check-structure` CLI       | the filesystem grammar (misplaced `modules/`/`tests/` folders, stray test files, reserved names) | import-based tools can't see files or folders that import nothing |
| `MODULE-BOUNDARIES.md`                        | the humans and LLMs who hit the errors                                                           | every diagnostic references it                                    |

All convention settings and policies are baked into the plugin — adoption is wiring,
not configuration.

## Setup

1. **Install** (skip what you already have):

   ```sh
   npm install -D nested-boundaries dependency-cruiser
   ```

2. **Wire your linter** — whichever you run (or both):

   ESLint (`eslint.config.mjs`):

   ```js
   import nestedBoundaries from "nested-boundaries";

   export default [
     {
       files: ["src/**/*.ts"],
       plugins: { "nested-boundaries": nestedBoundaries },
       rules: { "nested-boundaries/imports": "error" },
     },
     // ...the rest of your config
   ];
   ```

   oxlint (`.oxlintrc.json`):

   ```jsonc
   {
     "jsPlugins": [{ "name": "nested-boundaries", "specifier": "nested-boundaries" }],
     "rules": { "nested-boundaries/imports": "error" },
   }
   ```

3. **Wire cycle detection** (`.dependency-cruiser.cjs`):

   ```js
   module.exports = {
     extends: "nested-boundaries/dependency-cruiser",
     options: { tsConfig: { fileName: "tsconfig.json" } },
   };
   ```

4. **Wire the structure check** into your scripts/CI:

   ```jsonc
   // package.json
   "scripts": {
     "lint:structure": "nested-boundaries check-structure",  // defaults to src
     "lint:cycles": "depcruise src"
   }
   ```

Then organize code under `src/modules/…` per the convention. That's the whole
contract: boundaries come from where files sit.

## Adopting in an existing codebase

You don't need a green field. With no `modules/` folder yet, the lint rule has
nothing to say — enforcement grows exactly as fast as you carve modules out, and
the untouched remainder can consume each new module immediately.
[ADOPTION.md](./ADOPTION.md) (shipped in the package) is the incremental
migration playbook: triage, a bottom-up carving loop, and the anti-patterns that
technically comply but defeat the point. It is written to be handed to an AI
agent working on your behalf.

## Assumptions and requirements

- TypeScript codebase with a `tsconfig.json` at the directory the linter runs from;
  path aliases are resolved through it automatically. A root alias is optional but
  recommended (imports read the same from any depth); the package does not create
  one — declare it in your tsconfig:

  ```jsonc
  // tsconfig.json
  "compilerOptions": {
    "paths": { "@/*": ["./src/*"] }
  }
  ```
- Source root named `src/`, relative to that same directory. (A configurable source
  root and `modules/` folder name are planned; the internals are already built around
  single constants.)
- ESLint ≥ 9 (flat config) and/or oxlint ≥ 1.73. Note oxlint's JS-plugin support is
  alpha — behavior differences between the two linters are oxlint bugs, and this
  package's own test suite runs every check under both.
- Node ≥ 20. One caveat: dependency-cruiser's own CLI refuses odd-numbered Node
  releases (21, 23, 25, …), so run the cycles check on an even release; nothing else
  in this package cares.

## How it works (short version)

The rule wraps [`@boundaries/eslint-plugin`](https://www.jsboundaries.dev), handing it
two path-suffix element descriptors (`modules/*`, and the source root itself) plus a
policy list over the computed relationship between importer and target: allow
`internal`, `child`, `sibling`, and `uncle` targets — entry points only for the last
three — forbid `parent` and `ancestor`, deny everything else, with black-box-test
overrides keyed off `tests/` paths. Suffix matching is what makes two descriptors
cover unbounded depth; the structure CLI keeps the grammar unambiguous so path
matching stays sound.
