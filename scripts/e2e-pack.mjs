/**
 * Layer-3 packaging e2e: prove the published artifact works, not just the
 * workspace link. Failure modes only this layer catches: a file missing from
 * the `files` whitelist, a broken `exports` entry, a bin that isn't
 * executable, an undeclared dependency.
 *
 * Flow: pack the tarball → copy the demo into a temp directory as a scratch
 * adopter → install the tarball there with npm (flat node_modules, like most
 * adopters) → run the entire adopter flow by package name → also assert one
 * violation is still caught through the tarball-installed plugin. Finally,
 * run the centralized/package-local monorepo matrix from its checked-in
 * fixtures.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";

import { runMonorepoMatrix } from "./e2e-monorepo.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const PKG_DIR = path.join(ROOT, "packages/nested-boundaries");
const DEMO = path.join(ROOT, "demo");

// `npm publish --dry-run` exports its setting to lifecycle scripts. The E2E's
// own pack and scratch installs must still mutate their temporary state while
// the parent publish remains a dry run.
const COMMAND_ENV = {
  ...process.env,
  npm_config_dry_run: "false",
  NPM_CONFIG_DRY_RUN: "false",
};

function run(command, args, cwd) {
  return execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
    env: COMMAND_ENV,
  });
}

function fail(message) {
  console.error(`✘ e2e: ${message}`);
  process.exit(1);
}

// Scratch state, removed on every exit path — success, fail(), or an
// uncaught throw from a spawned tool.
let scratch;
let tarball;
process.on("exit", () => {
  if (scratch) fs.rmSync(scratch, { recursive: true, force: true });
  if (tarball) fs.rmSync(tarball, { force: true });
});

// 1. Pack the tarball.
const packOutput = run("pnpm", ["pack"], PKG_DIR).trim();
tarball = path.join(PKG_DIR, path.basename(packOutput.split("\n").at(-1)));
if (!fs.existsSync(tarball)) fail(`pack produced no tarball (got: ${packOutput})`);
console.log(`✔ packed ${path.basename(tarball)}`);

// 2. Scratch adopter: the demo, minus its workspace wiring.
scratch = fs.mkdtempSync(path.join(os.tmpdir(), "nested-boundaries-e2e-"));
for (const entry of [
  "src",
  "tsconfig.json",
  "eslint.config.mjs",
  ".oxlintrc.json",
  ".dependency-cruiser.cjs",
  "biome.json",
  "vitest.config.ts",
]) {
  fs.cpSync(path.join(DEMO, entry), path.join(scratch, entry), { recursive: true });
}
const demoPkg = JSON.parse(fs.readFileSync(path.join(DEMO, "package.json"), "utf8"));
demoPkg.devDependencies["nested-boundaries"] = `file:${tarball}`;
fs.writeFileSync(path.join(scratch, "package.json"), JSON.stringify(demoPkg, null, 2));

// 3. Install with npm for a flat, non-workspace node_modules.
console.log(`… installing into ${scratch}`);
run("npm", ["install", "--no-audit", "--no-fund"], scratch);
console.log("✔ npm install from tarball succeeded");

// 4. The adopter flow, by package name.
const bin = (name) => path.join(scratch, "node_modules/.bin", name);
const checks = [
  ["oxlint", bin("oxlint"), []],
  ["eslint", bin("eslint"), ["src"]],
  ["biome", bin("biome"), ["lint", "src"]],
  ["depcruise", bin("depcruise"), ["src"]],
  ["check-structure", bin("nested-boundaries"), ["check-structure"]],
];
for (const [name, command, args] of checks) {
  try {
    run(command, args, scratch);
    console.log(`✔ ${name} clean on the scratch adopter`);
  } catch (error) {
    fail(`${name} failed on the clean scratch adopter:\n${error.stdout}${error.stderr}`);
  }
}

// 5. A violation must still bite through the tarball-installed plugin.
fs.writeFileSync(
  path.join(scratch, "src/probe.ts"),
  'export { subtotal as probe } from "@/modules/checkout/lib/totals";\n',
);
for (const [name, command, args] of [checks[0], checks[1], checks[2]]) {
  let caught = false;
  try {
    run(command, args, scratch);
  } catch (error) {
    caught = /root-level files/.test(`${error.stdout}${error.stderr}`);
  }
  if (!caught) fail(`${name} did not catch the probe violation through the tarball`);
  console.log(`✔ ${name} catches the probe violation through the tarball`);
}
fs.rmSync(path.join(scratch, "src/probe.ts"));

// 6. emit-biome writes a copy check-structure accepts — until it drifts.
run(bin("nested-boundaries"), ["emit-biome"], scratch);
const emitted = path.join(scratch, "boundaries.grit");
if (!fs.existsSync(emitted)) fail("emit-biome produced no boundaries.grit");
run(bin("nested-boundaries"), ["check-structure"], scratch);
console.log("✔ emit-biome copy accepted by check-structure");
fs.appendFileSync(emitted, "\n// drifted\n");
let driftCaught = false;
try {
  run(bin("nested-boundaries"), ["check-structure"], scratch);
} catch (error) {
  driftCaught = /emit-biome/.test(`${error.stdout}${error.stderr}`);
}
if (!driftCaught) fail("check-structure did not flag the drifted boundaries.grit copy");
console.log("✔ check-structure flags a drifted boundaries.grit copy");

// 7. Monorepo matrix: centralized and package-local configurations, three
// linters, root/package invocations, one mutation probe per configured src.
runMonorepoMatrix(tarball);

console.log("\n✔ e2e: the packed tarball delivers the full adopter flow");
