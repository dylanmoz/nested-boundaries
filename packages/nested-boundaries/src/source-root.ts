import path from "node:path";

import { SOURCE_ROOT } from "./constants.js";

export interface EnforcementRoot {
  /** Absolute filename passed to the boundaries engine and import resolver. */
  filename: string;
  /** Absolute package root immediately above the selected source root. */
  projectRoot: string;
  /** Absolute path to the selected source root. */
  sourceRoot: string;
}

/**
 * Infer the independent enforcement universe for one linted file.
 *
 * The convention deliberately selects the last exact lowercase source-root
 * segment. Earlier directories with the same name are harmless ancestors;
 * an illegal source-root directory nested inside a real source tree is still
 * selected here and is rejected separately by check-structure.
 *
 * `sourceRootName` is internal for now. Keeping it as an input makes future
 * public source-root configurability additive without exposing an option in
 * this release.
 */
export function inferEnforcementRoot(
  filename: string,
  cwd: string,
  sourceRootName = SOURCE_ROOT,
): EnforcementRoot | undefined {
  if (!filename || filename.startsWith("<")) return undefined;

  // ESLint and oxlint normally supply native absolute paths, but RuleTester,
  // editor integrations, and compatibility layers may supply relative paths
  // or either separator style. Pick win32 explicitly when a Windows absolute
  // path is being examined on another platform; otherwise normalize to the
  // host platform before resolving against the linter cwd.
  const usesWindowsPaths =
    (path.win32.isAbsolute(filename) && !path.posix.isAbsolute(filename)) ||
    (path.win32.isAbsolute(cwd) && !path.posix.isAbsolute(cwd));
  const pathApi = usesWindowsPaths ? path.win32 : path;
  const normalizeSeparators = (value: string) =>
    usesWindowsPaths ? value.replaceAll("/", "\\") : value.replaceAll("\\", "/");

  const normalizedFilename = normalizeSeparators(filename);
  const normalizedCwd = normalizeSeparators(cwd);
  const absoluteFilename = pathApi.isAbsolute(normalizedFilename)
    ? pathApi.normalize(normalizedFilename)
    : pathApi.resolve(normalizedCwd, normalizedFilename);

  const { root } = pathApi.parse(absoluteFilename);
  const segments = absoluteFilename.slice(root.length).split(pathApi.sep).filter(Boolean);
  const sourceRootIndex = segments.lastIndexOf(sourceRootName);
  if (sourceRootIndex === -1) return undefined;

  const sourceRoot = pathApi.join(root, ...segments.slice(0, sourceRootIndex + 1));
  return {
    filename: absoluteFilename,
    projectRoot: pathApi.dirname(sourceRoot),
    sourceRoot,
  };
}
