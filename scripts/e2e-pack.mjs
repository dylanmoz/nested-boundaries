/**
 * Layer-3 packaging e2e: prove the published artifact works, not just the
 * workspace link. Failure modes only this layer catches: a file missing from
 * the `files` whitelist, a broken `exports` entry, a bin that isn't
 * executable, an undeclared dependency.
 *
 * Flow: pack the tarball → copy the demo into a temp directory as a scratch
 * adopter → install the tarball there with npm (flat node_modules, like most
 * adopters) → run the entire adopter flow by package name → also assert one
 * violation is still caught through the tarball-installed plugin.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";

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
let monorepo;
let tarball;
process.on("exit", () => {
  if (scratch) fs.rmSync(scratch, { recursive: true, force: true });
  if (monorepo) fs.rmSync(monorepo, { recursive: true, force: true });
  if (tarball) fs.rmSync(tarball, { force: true });
});

/** Runs a command that is expected to fail; returns its combined output. */
function runExpectingFailure(command, args, cwd, what) {
  try {
    run(command, args, cwd);
  } catch (error) {
    return `${error.stdout ?? ""}${error.stderr ?? ""}`;
  }
  return fail(`${what}: expected a failure, but the command succeeded`);
}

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
// The monorepo scenario below installs Biome itself; take the version the
// demo already pins so the two never drift.
const biomeVersion = demoPkg.devDependencies["@biomejs/biome"];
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

// 7. Biome in a monorepo: the plugin belongs to ONE package's config, and
// must not leak into its siblings. Also pins the hoisting behaviour that
// makes `emit-biome` necessary — npm workspaces hoist the package to the
// root, so a package-relative node_modules path does not resolve there.
monorepo = fs.mkdtempSync(path.join(os.tmpdir(), "nested-boundaries-mono-"));
const appDir = path.join(monorepo, "packages/app");
const otherDir = path.join(monorepo, "packages/other");

const writeJson = (file, value) => fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

fs.mkdirSync(appDir, { recursive: true });
fs.mkdirSync(path.join(otherDir, "src/modules/util/lib"), { recursive: true });
fs.cpSync(path.join(DEMO, "src"), path.join(appDir, "src"), { recursive: true });
fs.cpSync(path.join(DEMO, "tsconfig.json"), path.join(appDir, "tsconfig.json"));

writeJson(path.join(monorepo, "package.json"), {
  name: "mono",
  private: true,
  workspaces: ["packages/*"],
  devDependencies: { "@biomejs/biome": biomeVersion },
});
// Root config: no plugin. A sibling package with the same violation shape
// must stay green, proving the plugin is scoped to the package that declares it.
writeJson(path.join(monorepo, "biome.json"), {
  formatter: { enabled: false },
  assist: { enabled: false },
  linter: { enabled: true, rules: { preset: "none" } },
});
writeJson(path.join(appDir, "package.json"), {
  name: "app",
  version: "0.0.0",
  dependencies: { "nested-boundaries": `file:${tarball}` },
});
writeJson(path.join(otherDir, "package.json"), { name: "other", version: "0.0.0" });
fs.writeFileSync(path.join(otherDir, "src/modules/util/lib/helper.ts"), "export const x = 1;\n");
fs.writeFileSync(
  path.join(otherDir, "src/probe.ts"),
  'export { x as probe } from "./modules/util/lib/helper";\n',
);

console.log(`… installing monorepo into ${monorepo}`);
run("npm", ["install", "--no-audit", "--no-fund"], monorepo);
const biome = path.join(monorepo, "node_modules/.bin/biome");

// npm workspaces hoist: the package-relative path must NOT resolve here.
// (If this ever starts resolving, the emit-biome escape hatch is no longer
// load-bearing for npm workspaces — revisit the README's guidance.)
const hoisted = !fs.existsSync(path.join(appDir, "node_modules/nested-boundaries"));
console.log(
  hoisted
    ? "✔ npm workspaces hoisted the package (the case emit-biome exists for)"
    : "… npm did not hoist; the package-relative path would also work here",
);

// Emit a local copy and point the package-level config at it.
run(path.join(monorepo, "node_modules/.bin/nested-boundaries"), ["emit-biome"], appDir);
writeJson(path.join(appDir, "biome.json"), {
  root: false,
  extends: "//",
  plugins: [{ path: "./boundaries.grit", includes: ["**/src/**"] }],
  linter: { rules: { preset: "none" } },
});

try {
  run(biome, ["lint", "."], monorepo);
  console.log("✔ monorepo is clean before the probe");
} catch (error) {
  fail(`monorepo was not clean before the probe:\n${error.stdout}${error.stderr}`);
}

// The probe goes in app/; other/ already holds the same violation shape.
fs.writeFileSync(
  path.join(appDir, "src/probe.ts"),
  'export { subtotal as probe } from "@/modules/checkout/lib/totals";\n',
);
const monoOutput = runExpectingFailure(biome, ["lint", "."], monorepo, "monorepo lint from root");
if (!/packages\/app\/src\/probe\.ts/.test(monoOutput)) {
  fail(`monorepo lint from the root did not flag the app's violation:\n${monoOutput}`);
}
if (/packages\/other/.test(monoOutput)) {
  fail(`the plugin leaked into a sibling package that never configured it:\n${monoOutput}`);
}
console.log("✔ monorepo: the violation is caught in the package that configures the plugin");
console.log("✔ monorepo: a sibling package without the plugin is left alone");

// The same config must also work when Biome runs from inside the package.
const fromPackage = runExpectingFailure(
  biome,
  ["lint", "src"],
  appDir,
  "monorepo lint from the package directory",
);
if (!/root-level files/.test(fromPackage)) {
  fail(`linting from inside the package did not catch the violation:\n${fromPackage}`);
}
console.log("✔ monorepo: the same nested config works when run from the package directory");

console.log("\n✔ e2e: the packed tarball delivers the full adopter flow");
