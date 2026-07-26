/**
 * Structural checks the import-based tools can't see (linters and
 * dependency-cruiser only look at files participating in imports):
 *
 * Structural grammar:
 *   - a `modules/` directory may only sit directly at a Module root or the
 *     source root; anywhere else it is an error, not ignored.
 *   - `modules/` directories contain only Module directories (no loose code
 *     files; docs like README.md are fine).
 *   - a Module may not be named `modules` or `tests`.
 *   - no directory may be named `src` inside the source tree (it would make
 *     the boundary rule's root-element suffix pattern ambiguous).
 *
 * Test placement:
 *   - `*.test.ts(x)` / `*.spec.ts(x)` files may only exist inside a `tests/`
 *     folder sitting directly at a Module root or the source root.
 *   - a `tests/` directory anywhere else is an error (no legal white-box spot).
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";

import {
  CODE_FILE_PATTERN,
  MODULES_DIR,
  SOURCE_ROOT,
  TESTS_DIR,
  TEST_FILE_PATTERN,
} from "./constants.js";

const RESERVED_MODULE_NAMES = new Set([MODULES_DIR, TESTS_DIR]);

/** Walks the tree under `sourceRoot`; returns one message per violation. */
export function checkStructure(sourceRoot: string = SOURCE_ROOT): string[] {
  const violations: string[] = [];

  function entriesOf(dir: string) {
    return readdirSync(dir, { withFileTypes: true });
  }

  function checkTestFilePlacement(path: string, fileName: string) {
    if (TEST_FILE_PATTERN.test(fileName)) {
      violations.push(
        `[R4] ${path}: test-pattern files may only exist inside a Module's ${TESTS_DIR}/ folder`,
      );
    }
  }

  /** A Module root or the source root: entry points, plus modules/ and tests/. */
  function walkScopeRoot(dir: string) {
    for (const entry of entriesOf(dir)) {
      const path = join(dir, entry.name);
      if (!entry.isDirectory()) {
        checkTestFilePlacement(path, entry.name);
        continue;
      }
      if (entry.name === MODULES_DIR) {
        walkModulesDir(path);
      } else if (entry.name === TESTS_DIR) {
        walkTestsDir(path);
      } else {
        walkInternals(path);
      }
    }
  }

  /** A blessed modules/ directory: only Module directories inside. */
  function walkModulesDir(dir: string) {
    for (const entry of entriesOf(dir)) {
      const path = join(dir, entry.name);
      if (!entry.isDirectory()) {
        if (CODE_FILE_PATTERN.test(entry.name)) {
          violations.push(
            `[R7] ${path}: ${MODULES_DIR}/ may contain only Module directories, not code files`,
          );
        }
        continue;
      }
      if (RESERVED_MODULE_NAMES.has(entry.name)) {
        violations.push(`[R7] ${path}: a Module may not be named "${entry.name}"`);
        continue;
      }
      if (entry.name === SOURCE_ROOT) {
        violations.push(
          `[R7] ${path}: a directory inside the source tree may not be named "${SOURCE_ROOT}"`,
        );
        continue;
      }
      walkScopeRoot(path);
    }
  }

  /** A blessed tests/ directory: everything below is a Test File. */
  function walkTestsDir(dir: string) {
    for (const entry of entriesOf(dir)) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === MODULES_DIR) {
          violations.push(
            `[R7] ${path}: ${MODULES_DIR}/ may not sit inside a ${TESTS_DIR}/ folder`,
          );
        } else if (entry.name === SOURCE_ROOT) {
          violations.push(
            `[R7] ${path}: a directory inside the source tree may not be named "${SOURCE_ROOT}"`,
          );
        } else {
          walkTestsDir(path);
        }
      }
    }
  }

  /** Internals: no modules/, no tests/, no test-pattern files at any depth. */
  function walkInternals(dir: string) {
    for (const entry of entriesOf(dir)) {
      const path = join(dir, entry.name);
      if (!entry.isDirectory()) {
        checkTestFilePlacement(path, entry.name);
        continue;
      }
      if (entry.name === MODULES_DIR) {
        violations.push(
          `[R7] ${path}: a ${MODULES_DIR}/ directory may only sit directly at a Module root or the source root`,
        );
      } else if (entry.name === TESTS_DIR) {
        violations.push(
          `[R4] ${path}: a ${TESTS_DIR}/ folder may only sit directly at a Module root or the source root`,
        );
      } else if (entry.name === SOURCE_ROOT) {
        violations.push(
          `[R7] ${path}: a directory inside the source tree may not be named "${SOURCE_ROOT}"`,
        );
      } else {
        walkInternals(path);
      }
    }
  }

  walkScopeRoot(sourceRoot);
  return violations;
}
