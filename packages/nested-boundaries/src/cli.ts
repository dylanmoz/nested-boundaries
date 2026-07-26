#!/usr/bin/env node
/**
 * nested-boundaries CLI. One subcommand today; named (rather than making the
 * bare command act) so future subcommands never break adopters' scripts.
 *
 *   nested-boundaries check-structure [source-root]   (default: src)
 */
import process from "node:process";

import { checkStructure } from "./check-structure.js";

const [command, ...args] = process.argv.slice(2);

if (command !== "check-structure") {
  console.error("Usage: nested-boundaries check-structure [source-root]");
  process.exit(2);
}

const sourceRoot = args[0] ?? "src";
const violations = checkStructure(sourceRoot);

if (violations.length > 0) {
  for (const violation of violations) {
    console.error(`  error ${violation}`);
  }
  console.error(
    `\nx ${violations.length} structural violation(s) under ${sourceRoot}/ — see MODULE-BOUNDARIES.md`,
  );
  process.exit(1);
}
console.log(`✔ no structural violations found under ${sourceRoot}/`);
