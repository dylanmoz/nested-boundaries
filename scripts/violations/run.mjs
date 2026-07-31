/**
 * Violation-suite runner (DESIGN.md step 8 — the completion criterion).
 *
 * Asserts, in order:
 *   1. the clean tree passes every enforcement tool;
 *   2. each fixture, once applied, makes exactly the expected tool(s) fail
 *      with the expected error message (or keeps everything green for
 *      `passes` fixtures);
 *   3. after reverting the fixture, the exercised tools pass again;
 *   4. the fully reverted tree passes every tool.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { fixtures } from "./fixtures.mjs";

// The suite runs every tool exactly like an adopter: from inside demo/,
// using demo's own bins and configs, with the plugin consumed by package name.
const DEMO = path.resolve(import.meta.dirname, "../../demo");

const TOOLS = {
  oxlint: ["node_modules/.bin/oxlint"],
  eslint: ["node_modules/.bin/eslint", "src"],
  biome: ["node_modules/.bin/biome", "lint", "src"],
  depcruise: ["node_modules/.bin/depcruise", "src"],
  structure: ["node_modules/.bin/nested-boundaries", "check-structure"],
};

function runTool(name) {
  const [command, ...args] = TOOLS[name];
  const result = spawnSync(command, args, { cwd: DEMO, encoding: "utf8" });
  return { exitCode: result.status ?? 1, output: `${result.stdout ?? ""}${result.stderr ?? ""}` };
}

function applyFixture(fixture) {
  const undo = [];
  for (const [relPath, content] of Object.entries(fixture.files)) {
    const absPath = path.join(DEMO, relPath);
    const original = fs.existsSync(absPath) ? fs.readFileSync(absPath, "utf8") : null;
    undo.push({ absPath, original });
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, content);
  }
  return undo;
}

function revertFixture(undo) {
  for (const { absPath, original } of undo) {
    if (original === null) {
      fs.rmSync(absPath);
      removeEmptyDirsUpTo(path.dirname(absPath), path.join(DEMO, "src"));
    } else {
      fs.writeFileSync(absPath, original);
    }
  }
}

function removeEmptyDirsUpTo(dir, stopAt) {
  while (dir.startsWith(stopAt) && dir !== stopAt && fs.readdirSync(dir).length === 0) {
    fs.rmdirSync(dir);
    dir = path.dirname(dir);
  }
}

const failures = [];

function assertClean(stage, toolNames = Object.keys(TOOLS)) {
  for (const name of toolNames) {
    const { exitCode, output } = runTool(name);
    if (exitCode !== 0) {
      failures.push(`${stage}: expected ${name} to pass, but it failed:\n${output}`);
      return false;
    }
  }
  return true;
}

console.log("Violation suite — proving every rule bites\n");

if (!assertClean("baseline (clean tree)")) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("✔ baseline: clean demo tree passes oxlint, eslint, biome, depcruise, structure\n");

for (const fixture of fixtures) {
  const undo = applyFixture(fixture);
  const caught = [];
  try {
    if (fixture.passes) {
      if (assertClean(fixture.id)) {
        caught.push("all tools stay green");
      }
    } else {
      for (const [toolName, pattern] of Object.entries(fixture.expect)) {
        const { exitCode, output } = runTool(toolName);
        if (exitCode === 0) {
          failures.push(`${fixture.id}: expected ${toolName} to fail, but it passed`);
        } else if (!pattern.test(output)) {
          failures.push(
            `${fixture.id}: ${toolName} failed, but output did not match ${pattern}:\n${output}`,
          );
        } else {
          caught.push(toolName);
        }
      }
    }
  } finally {
    revertFixture(undo);
  }

  const exercised = fixture.passes ? undefined : Object.keys(fixture.expect);
  assertClean(`${fixture.id} (after revert)`, exercised);

  const verdict = caught.length > 0 ? "✔" : "✘";
  console.log(`${verdict} ${fixture.id} — ${fixture.description}`);
  if (caught.length > 0 && !fixture.passes) {
    console.log(`    caught by: ${caught.join(", ")}`);
  }
}

console.log();
if (!assertClean("final (fully reverted tree)")) {
  console.error(failures.join("\n"));
  process.exit(1);
}

if (failures.length > 0) {
  console.error(`\n${failures.length} suite failure(s):\n`);
  console.error(failures.map((failure) => `  - ${failure}`).join("\n"));
  process.exit(1);
}
console.log(`✔ all ${fixtures.length} fixtures behaved as expected; tree is clean again`);
