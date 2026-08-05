#!/usr/bin/env node
/**
 * nested-boundaries CLI. Subcommands are named (rather than making the bare
 * command act) so future subcommands never break adopters' scripts.
 *
 *   nested-boundaries check-structure [source-root]   (default: src)
 *   nested-boundaries emit-biome [target]             (default: boundaries.grit)
 *
 * check-structure checks filesystem grammar, file and Home-Module dependency
 * cycles, and emitted Biome plugin copies, so every project-wide convention
 * rule has one command regardless of which linter the adopter uses.
 *
 * Exit codes: 0 clean, 1 violations found, 2 bad invocation (unknown
 * command, or a path argument that cannot be used).
 */
import { copyFileSync, statSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

import {
  BIOME_PLUGIN_FILENAME,
  findStaleBiomePluginCopies,
  SHIPPED_BIOME_PLUGIN,
} from "./biome.js";
import { checkStructure } from "./check-structure.js";
import { checkCycles } from "./cycle-check.js";
import { DOC_HINT, SOURCE_ROOT } from "./constants.js";

const USAGE = [
  "Usage: nested-boundaries <command>",
  "",
  "Commands:",
  `  check-structure [source-root]  verify folder grammar, test placement, and dependency cycles (default: ${SOURCE_ROOT})`,
  `  emit-biome [target]            write the Biome plugin to target (default: ${BIOME_PLUGIN_FILENAME})`,
].join("\n");

const argv = process.argv.slice(2);

if (argv.includes("--help") || argv.includes("-h")) {
  console.log(USAGE);
  process.exit(0);
}

const [command, ...args] = argv;

if (command === "check-structure") {
  const sourceRoot = args[0] ?? SOURCE_ROOT;

  if (!statSync(sourceRoot, { throwIfNoEntry: false })?.isDirectory()) {
    console.error(
      `x source root '${sourceRoot}' is not a directory — run from your package root, or pass the path: nested-boundaries check-structure <source-root>`,
    );
    process.exit(2);
  }

  const structuralViolations = checkStructure(sourceRoot);
  let cycleViolations: string[];
  try {
    cycleViolations = await checkCycles(sourceRoot);
  } catch (error) {
    console.error(
      `x could not analyze dependency cycles: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(2);
  }
  const violations = [...structuralViolations, ...cycleViolations];
  const staleCopies = findStaleBiomePluginCopies(process.cwd()).map(
    (stalePath) =>
      `[biome] ${stalePath}: emitted Biome plugin differs from the installed package — re-run: nested-boundaries emit-biome ${stalePath}`,
  );

  if (violations.length + staleCopies.length > 0) {
    for (const violation of [...violations, ...staleCopies]) {
      console.error(`  error ${violation}`);
    }
    const counts = [
      structuralViolations.length > 0 &&
        `${structuralViolations.length} filesystem violation(s) under ${sourceRoot}/`,
      cycleViolations.length > 0 &&
        `${cycleViolations.length} dependency cycle(s) under ${sourceRoot}/`,
      staleCopies.length > 0 &&
        `${staleCopies.length} stale Biome plugin ${staleCopies.length === 1 ? "copy" : "copies"}`,
    ].filter(Boolean);
    console.error(`\nx ${counts.join(", ")}. ${DOC_HINT}`);
    process.exit(1);
  }
  console.log(`✔ no filesystem or dependency-cycle violations found under ${sourceRoot}/`);
} else if (command === "emit-biome") {
  let target = args[0] ?? BIOME_PLUGIN_FILENAME;
  if (statSync(target, { throwIfNoEntry: false })?.isDirectory()) {
    target = join(target, BIOME_PLUGIN_FILENAME);
  }
  if (!target.endsWith(BIOME_PLUGIN_FILENAME)) {
    console.error(
      `x target must be a directory or end in '${BIOME_PLUGIN_FILENAME}' — check-structure finds emitted copies by that name to guard them against drift`,
    );
    process.exit(2);
  }
  copyFileSync(SHIPPED_BIOME_PLUGIN, target);
  console.log(`✔ wrote ${target} — reference it from biome.json:`);
  console.log(`    "plugins": [{ "path": "./${target}", "includes": ["**/${SOURCE_ROOT}/**"] }]`);
} else {
  console.error(USAGE);
  process.exit(2);
}
