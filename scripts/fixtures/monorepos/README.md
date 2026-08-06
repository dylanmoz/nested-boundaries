# Monorepo enforcement fixtures

These are complete npm-workspaces adopters used by `scripts/e2e-pack.mjs`. The
runner copies a fixture, replaces `__NESTED_BOUNDARIES_TARBALL__` with the packed
artifact under test, installs it with npm, and executes the matrix below.

`centralized/` puts all three linter configurations at the workspace root and
governs both `alpha` and `beta`. `package-local/` puts the enforcing configs in
`app`; its sibling `other` contains the same illegal internals import at all
times, proving that enforcement does not leak.

Every configured package has its own lowercase `src`, `tsconfig.json`, and `@/*`
root alias. Clean fixture files also import sibling workspace packages by bare
package name, proving those imports use the package interface instead of forming
cross-workspace Module relationships. Each matrix cell starts clean, receives an
alias-based R1 mutation, must name the exact probe file and the `root-level files`
diagnostic, then must return to green after the mutation is removed.
`check-structure` also runs once for every configured source tree.

Every matrix cell is a required success.

| Configuration    | Invocation        | ESLint 10 | oxlint | Biome |
| ---------------- | ----------------- | --------- | ------ | ----- |
| Centralized root | monorepo root     | pass      | pass   | pass  |
| Centralized root | package directory | pass      | pass   | pass  |
| Package-local    | monorepo root     | pass      | pass   | pass  |
| Package-local    | package directory | pass      | pass   | pass  |
