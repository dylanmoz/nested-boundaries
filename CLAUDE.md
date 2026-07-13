# package-boundaries

Proving ground for the Recursive Deep Modules convention. **Read
[src/modules/README.md](./src/modules/README.md) before adding or moving any file under
`src/`** — module boundaries are enforced from paths alone (entry points, visibility,
black-box tests, no cycles, no upward imports).

- Vocabulary: [CONTEXT.md](./CONTEXT.md). Design decisions and tooling findings: [DESIGN.md](./DESIGN.md) — do not re-litigate settled decisions without the user.
- Verify changes with `pnpm check`; prove enforcement still bites with `pnpm prove`.
- Style: relative imports within a module, `@/*` alias outside; no barrels; tests are black-box in `tests/` folders only.
