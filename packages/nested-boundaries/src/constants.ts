/**
 * The convention's few fixed names, threaded through every enforcement
 * surface from here so that making them configurable later is a single
 * additive change (rule option / CLI flag), never a breaking one.
 */

/** Directory that holds a scope's sub-modules. */
export const MODULES_DIR = "modules";

/** Directory that holds a module's black-box tests. */
export const TESTS_DIR = "tests";

/** Default source root, relative to the adopter's working directory. */
export const SOURCE_ROOT = "src";

/**
 * Files the convention treats as tests regardless of location. Covers the
 * same extensions as CODE_FILE_PATTERN so a colocated `foo.test.js` cannot
 * slip past the placement check in a mixed tree.
 */
export const TEST_FILE_PATTERN = /\.(test|spec)\.(ts|tsx|js|jsx|mjs|cjs)$/;

/** Files that count as code when policing the contents of a modules/ dir. */
export const CODE_FILE_PATTERN = /\.(ts|tsx|js|jsx|mjs|cjs)$/;

/**
 * Every diagnostic points the reader at the convention doc shipped inside
 * the installed package — always the version actually in use, no copy step
 * to go stale. (The rule's meta.docs.url carries the GitHub link.)
 */
export const DOC_HINT = "See node_modules/nested-boundaries/MODULE-BOUNDARIES.md.";
