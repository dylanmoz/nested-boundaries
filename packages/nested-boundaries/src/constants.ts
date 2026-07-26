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

/** Files the convention treats as tests regardless of location. */
export const TEST_FILE_PATTERN = /\.(test|spec)\.tsx?$/;

/** Files that count as code when policing the contents of a modules/ dir. */
export const CODE_FILE_PATTERN = /\.(ts|tsx|js|jsx|mjs|cjs)$/;

/** Every diagnostic points the reader at the adopter-local convention doc. */
export const DOC_HINT = "See MODULE-BOUNDARIES.md.";
