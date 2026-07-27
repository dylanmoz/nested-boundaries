# Module Boundaries

How code is organized in this codebase — and, if the linter just blocked one
of your imports, what that error means and how to fix it. Both the humans and
the LLMs working here should treat this file as the source of truth for where
code may live and what may import what.

## The idea

The source tree is a tree of **modules** that nest recursively. Each module hides its
implementation behind a small public surface, and everything about a file's
visibility follows from its **path alone** — there is nothing to declare,
export-list, or configure per module. Tooling enforces the boundaries; this
file explains the rules the tooling enforces.

## The shape

An illustrative tree (names are examples — the folder _roles_ are what matter):

```text
src/
  main.ts                    ← root scope: app wiring only
  modules/
    logger/                  ← a module, visible to the whole tree
      index.ts               ← an entry point (any file at a module's root is one)
    billing/                 ← a module with private sub-modules
      index.ts               ← entry point
      api.ts                 ← a second entry point (multiple are fine)
      lib/                   ← internals: private to billing, any folder name works
        totals.ts
      tests/                 ← billing's black-box tests
        billing.test.ts
      modules/               ← billing's private sub-modules
        invoices/
          index.ts
          lib/render.ts
          tests/invoices.test.ts
```

## Vocabulary

- **Module** — a directory sitting directly inside a `modules/` folder. Purely
  a path convention: not an npm package, no `package.json` of its own.
- **Entry point** — any file at a module's root. A module's complete public
  surface; a file is public because of where it sits, not because of any
  declaration.
- **Internals** — files in any other subfolder of a module (`lib/`, `core/`,
  whatever). Private: never importable from outside the module.
- **Home module** — the innermost module containing a file. Files inside a
  sub-module do _not_ count as "inside" the parent for rule purposes.
- **Root scope** — files outside every module (like `src/main.ts` above).
  Wiring and composition only; shared code belongs in modules. The rules
  treat the source root itself as the outermost module of the tree.

## The rules

All rules apply to `import type` exactly as to value imports — except the
type-only-cycle exemption in R5.

**R1 — Only entry points are importable.** From outside a module, only its
root-level files may be imported; everything in its subfolders is off-limits.
_Blocked?_ Import the module's entry point instead. If the thing you need
isn't exposed there, that's a design decision to make deliberately: extend the
module's surface, or promote the internal to a sub-module. Don't re-export
internals wholesale from an entry point (no barrels) — add a purposeful,
named surface.

**R2 — A module is visible only inside its parent's subtree.** A module's
entry points may be imported from any file, at any depth, inside the module or
source root that owns its `modules/` folder — and nowhere else. Sub-modules
are private decomposition: reaching a sibling's sub-module, or skipping a
level to a grandchild, is an error. _Blocked?_ Go through the chain: ask the
parent module to offer the capability from its own entry point.

**R3 — Inside one module, files import each other freely.** No ceremony
between files sharing a home module. (Violations of this rule's boundaries
surface as R1/R2 errors.)

**R4 — Tests are black-box.** A test file may import: its home module's entry
points, sibling files in the same `tests/` folder, and entry points of modules
visible from its location outside its home module. It may never import its
home module's internals or sub-modules. The source root is no exception: a
`tests/` folder directly under `src/` tests the root scope the same way — it
may import root-scope files and sibling test files, never a top-level module
(top-level modules are the root scope's sub-modules, each tested by its own
`tests/`). Test-pattern files
(`*.test.*` / `*.spec.*`, any ts/js extension) may only exist inside a
`tests/` folder — no colocated tests. _Blocked?_ The urge to test an internal directly is the
signal to promote it to a sub-module with its own `tests/`. To fake a
dependency, have the module's interface accept it (a port type exported from
the entry point) instead of reaching inside.

**R5 — No dependency cycles, at any granularity.** File-level and module-level
cycles are errors everywhere, including within one module. Exception: a cycle
in which **every** edge is `import type` is legal — it is erased at compile
time, and mutually recursive types are legitimate. _Blocked?_ Extract the
shared piece into a file or module both sides can import, or make the
backward edge type-only if only types flow through it.

**R6 — Never import upward.** Module code may not import an ancestor module
(any surface) or a root-scope file. Imports flow down into sub-modules and
sideways to visible modules — never up. _Blocked?_ Pass data up through
return values, pass dependencies down as parameters, or move the shared code
into a module both sides can see (pushed down into a child, or sideways into
a shared top-level module).

**R7 — The structure itself is checked.** A `modules/` folder may only sit
directly at a module root or the source root. Same for `tests/` folders. A
module may not be named `modules` or `tests`, no directory inside the tree may
be named `src`, and `modules/` folders contain only module directories (docs
are fine, loose code files are not).

## Style

Use relative imports within a module; for anything outside it, use the
codebase's root alias if it defines one (e.g. `@/*` → `src/*` via tsconfig
`paths`), otherwise relative imports there too. This is convention, not
enforcement — the tooling resolves either spelling to the same file and
applies the same rules. Keep entry points as real surfaces, not barrels.
