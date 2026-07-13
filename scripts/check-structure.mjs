/**
 * Structural checks the dependency tools can't see (they only look at files
 * participating in imports):
 *
 * R7 — structural grammar:
 *   - a `modules/` directory may only sit directly at a Module root or the
 *     source root; anywhere else it is an error, not ignored.
 *   - `modules/` directories contain only Module directories (no loose code
 *     files; docs like README.md are fine).
 *   - a Module may not be named `modules` or `tests`.
 *   - no directory may be named `src` inside the source tree (it would make
 *     the boundary linter's root-element suffix pattern ambiguous).
 *
 * R4 — test placement:
 *   - `*.test.ts(x)` / `*.spec.ts(x)` files may only exist inside a `tests/`
 *     folder sitting directly at a Module root or the source root.
 *   - a `tests/` directory anywhere else is an error (no legal white-box spot).
 *
 * Exits 1 and lists every violation when the tree is malformed.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

const SOURCE_ROOT = process.argv[2] ?? "src";
const TEST_FILE_PATTERN = /\.(test|spec)\.tsx?$/;
const CODE_FILE_PATTERN = /\.(ts|tsx|js|jsx|mjs|cjs)$/;
const RESERVED_MODULE_NAMES = new Set(["modules", "tests"]);

const violations = [];

function entriesOf(dir) {
  return readdirSync(dir, { withFileTypes: true });
}

/** A Module root or the source root: entry points, plus modules/ and tests/. */
function walkScopeRoot(dir) {
  for (const entry of entriesOf(dir)) {
    const path = join(dir, entry.name);
    if (!entry.isDirectory()) {
      checkTestFilePlacement(path, entry.name);
      continue;
    }
    if (entry.name === "modules") {
      walkModulesDir(path);
    } else if (entry.name === "tests") {
      walkTestsDir(path);
    } else {
      walkInternals(path);
    }
  }
}

/** A blessed modules/ directory: only Module directories inside. */
function walkModulesDir(dir) {
  for (const entry of entriesOf(dir)) {
    const path = join(dir, entry.name);
    if (!entry.isDirectory()) {
      if (CODE_FILE_PATTERN.test(entry.name)) {
        violations.push(`[R7] ${path}: modules/ may contain only Module directories, not code files`);
      }
      continue;
    }
    if (RESERVED_MODULE_NAMES.has(entry.name)) {
      violations.push(`[R7] ${path}: a Module may not be named "${entry.name}"`);
      continue;
    }
    if (entry.name === "src") {
      violations.push(`[R7] ${path}: a directory inside the source tree may not be named "src"`);
      continue;
    }
    walkScopeRoot(path);
  }
}

/** A blessed tests/ directory: everything below is a Test File. */
function walkTestsDir(dir) {
  for (const entry of entriesOf(dir)) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "modules") {
        violations.push(`[R7] ${path}: modules/ may not sit inside a tests/ folder`);
      } else if (entry.name === "src") {
        violations.push(`[R7] ${path}: a directory inside the source tree may not be named "src"`);
      } else {
        walkTestsDir(path);
      }
    }
  }
}

/** Internals: no modules/, no tests/, no test-pattern files at any depth. */
function walkInternals(dir) {
  for (const entry of entriesOf(dir)) {
    const path = join(dir, entry.name);
    if (!entry.isDirectory()) {
      checkTestFilePlacement(path, entry.name);
      continue;
    }
    if (entry.name === "modules") {
      violations.push(
        `[R7] ${path}: a modules/ directory may only sit directly at a Module root or the source root`,
      );
    } else if (entry.name === "tests") {
      violations.push(
        `[R4] ${path}: a tests/ folder may only sit directly at a Module root or the source root`,
      );
    } else if (entry.name === "src") {
      violations.push(`[R7] ${path}: a directory inside the source tree may not be named "src"`);
    } else {
      walkInternals(path);
    }
  }
}

function checkTestFilePlacement(path, fileName) {
  if (TEST_FILE_PATTERN.test(fileName)) {
    violations.push(
      `[R4] ${path}: test-pattern files may only exist inside a Module's tests/ folder`,
    );
  }
}

walkScopeRoot(SOURCE_ROOT);

if (violations.length > 0) {
  for (const violation of violations) {
    console.error(`  error ${violation}`);
  }
  console.error(
    `\nx ${violations.length} structural violation(s) under ${SOURCE_ROOT}/ — see MODULE-BOUNDARIES.md`,
  );
  process.exit(1);
}
console.log(`✔ no structural violations found under ${SOURCE_ROOT}/`);
