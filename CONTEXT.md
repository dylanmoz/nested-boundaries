# Recursive Deep Modules

A folder convention for TypeScript codebases in which modules nest fractally, each exposing a small public surface and hiding its internals, with boundaries enforced by tooling from paths alone. The settled rules, tooling research, and implementation plan live in [DESIGN.md](./DESIGN.md).

## Language

**Module**:
A directory sitting immediately inside a `modules/` folder. Purely a path convention within a single compilation unit — not an npm package, and has no `package.json` of its own. A `modules/` folder may sit only at a Module's root or the source root (anywhere else is an error), and a Module may not be named `modules` or `tests`.
_Avoid_: Package, workspace, project

**Sub-Module**:
A Module whose `modules/` parent folder is itself inside another Module. Private to its parent Module.
_Avoid_: Sub-package, nested package

**Entry Point**:
Any TypeScript file sitting directly at a Module's root. The complete public surface of the Module — a file is public because of where it sits, not because of any declaration.
_Avoid_: Barrel, public API file, index (as a generic term)

**Internals**:
Any file inside a Module's subfolders other than `modules/`. Private to the Module; never importable from outside it.
_Avoid_: Private files, lib (as a term — `lib/` is just one conventional internals folder)

**Home Module**:
The innermost Module containing a file. Every file has exactly one; intra-module freedom exists only between files sharing a Home Module.
_Avoid_: Owning package, containing module (ambiguous under nesting)

**Parent Scope**:
The Module — or the root source tree — whose `modules/` folder directly contains a given Module. A Module's entry points are importable from anywhere inside its Parent Scope, at any depth (Go `internal/` semantics).
_Avoid_: Parent directory (a Module's literal parent directory is `modules/`, which is not a scope)

**Root Scope**:
The part of the source tree that sits outside every Module — wiring and composition only. Root Scope files may import Modules' entry points, but Module code may never import Root Scope files.
_Avoid_: App code, shared code (shared code lives in Modules, not the Root Scope)

**Upward Import**:
An import from a Module to one of its ancestor Modules (any surface) or to a Root Scope file. Always forbidden — imports flow down and sideways, never up.
_Avoid_: Reverse dependency

**Test File**:
A file inside a Module's `tests/` folder — the only place test-pattern files (`*.test.ts`, `*.spec.ts`) may exist. Tests the Module black-box: it may import the Module's Entry Points, sibling Test Files, and Entry Points of Modules outside its home Module — never the home Module's Internals or Sub-Modules.
_Avoid_: Spec, white-box test, colocated test

**Black-Box Rule**:
The principle that a Module's tests stand outside its walls: everything inside the Module — Internals and Sub-Modules alike — is invisible to its own `tests/` folder. Sub-Modules are tested by their own `tests/` folders, one level down.
_Avoid_: Test isolation (overloaded with runtime test isolation)

**Type-Only Cycle**:
A dependency cycle in which every edge is an `import type`. The only legal form of cycle — erased at runtime, so exempt from the cycle ban. Boundary rules, by contrast, apply to type-only imports in full.
_Avoid_: Type cycle (ambiguous — a cycle with one value edge is not type-only)
