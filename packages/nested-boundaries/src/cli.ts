#!/usr/bin/env node
/**
 * nested-boundaries CLI. One subcommand today; named (rather than making the
 * bare command act) so future subcommands never break adopters' scripts.
 *
 *   nested-boundaries check-structure [source-root]   (default: src)
 *
 * Exit codes: 0 clean, 1 violations found, 2 bad invocation (unknown
 * command, or the source root is not a directory).
 */
import { statSync } from "node:fs";
import process from "node:process";

import { checkStructure } from "./check-structure.js";
import { DOC_HINT } from "./constants.js";

const USAGE = "Usage: nested-boundaries check-structure [source-root]";

const argv = process.argv.slice(2);

if (argv.includes("--help") || argv.includes("-h")) {
  console.log(USAGE);
  process.exit(0);
}

const [command, ...args] = argv;

if (command !== "check-structure") {
  console.error(USAGE);
  process.exit(2);
}

const sourceRoot = args[0] ?? "src";

if (!statSync(sourceRoot, { throwIfNoEntry: false })?.isDirectory()) {
  console.error(
    `x source root '${sourceRoot}' is not a directory — run from your package root, or pass the path: nested-boundaries check-structure <source-root>`,
  );
  process.exit(2);
}

const violations = checkStructure(sourceRoot);

if (violations.length > 0) {
  for (const violation of violations) {
    console.error(`  error ${violation}`);
  }
  console.error(
    `\nx ${violations.length} structural violation(s) under ${sourceRoot}/. ${DOC_HINT}`,
  );
  process.exit(1);
}
console.log(`✔ no structural violations found under ${sourceRoot}/`);
