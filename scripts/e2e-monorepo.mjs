import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const FIXTURES = path.resolve(import.meta.dirname, "fixtures/monorepos");
const TARBALL_TOKEN = "__NESTED_BOUNDARIES_TARBALL__";
const EXPECTED_DIAGNOSTIC = "root-level files";
const OUTCOME = {
  supported: "supported",
  expectedFailure: "expected-failure",
};

const TOOLS = {
  eslint: (bin, target) => [path.join(bin, "eslint"), [target]],
  oxlint: (bin, target) => [path.join(bin, "oxlint"), [target]],
  biome: (bin, target) => [path.join(bin, "biome"), ["lint", target]],
};

const MATRICES = [
  {
    fixture: "centralized",
    configuredPackages: ["alpha", "beta"],
    prepare() {},
  },
  {
    fixture: "package-local",
    configuredPackages: ["app"],
    prepare(workspace, bin) {
      run(
        path.join(bin, "nested-boundaries"),
        ["emit-biome"],
        path.join(workspace, "packages/app"),
      );
    },
  },
];

function invocations(packageName) {
  return [
    {
      name: "from monorepo root",
      cwd: ".",
      target: "packages",
      outcomes: {
        eslint: OUTCOME.expectedFailure,
        oxlint: OUTCOME.expectedFailure,
        biome: OUTCOME.supported,
      },
    },
    {
      name: "from package directory",
      cwd: `packages/${packageName}`,
      target: "src",
      outcomes: {
        eslint: OUTCOME.supported,
        oxlint: OUTCOME.supported,
        biome: OUTCOME.supported,
      },
    },
  ];
}

function run(command, args, cwd) {
  return execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
    env: {
      ...process.env,
      npm_config_dry_run: "false",
      NPM_CONFIG_DRY_RUN: "false",
    },
  });
}

function attempt(command, args, cwd) {
  try {
    return { succeeded: true, output: run(command, args, cwd) };
  } catch (error) {
    return {
      succeeded: false,
      output: `${error.stdout ?? ""}${error.stderr ?? ""}`,
    };
  }
}

function fail(message) {
  throw new Error(`e2e monorepo matrix: ${message}`);
}

function installFixture(fixture, tarball) {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), `nested-boundaries-${fixture}-`));
  const workspace = path.join(temporaryRoot, "workspace");
  fs.cpSync(path.join(FIXTURES, fixture), workspace, { recursive: true });

  const packageJsonFiles = [];
  const collectPackageJson = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) collectPackageJson(absolute);
      else if (entry.name === "package.json") packageJsonFiles.push(absolute);
    }
  };
  collectPackageJson(workspace);
  for (const packageJson of packageJsonFiles) {
    const contents = fs.readFileSync(packageJson, "utf8");
    fs.writeFileSync(packageJson, contents.replaceAll(TARBALL_TOKEN, tarball));
  }

  console.log(`… installing ${fixture} monorepo fixture into ${workspace}`);
  run("npm", ["install", "--no-audit", "--no-fund"], workspace);
  console.log(`✔ ${fixture}: npm workspace install from packed artifact succeeded`);
  return { temporaryRoot, workspace };
}

function assertClean(command, args, cwd, label) {
  const result = attempt(command, args, cwd);
  if (!result.succeeded) fail(`${label}: clean baseline failed:\n${result.output}`);
}

function probe({ workspace, packageName, tool, invocation }) {
  const cwd = path.join(workspace, invocation.cwd);
  const bin = path.join(workspace, "node_modules/.bin");
  const [command, args] = TOOLS[tool](bin, invocation.target);
  const probeRelative = `packages/${packageName}/src/probe.ts`;
  const probeFile = path.join(workspace, probeRelative);
  const expectedFile = path.relative(cwd, probeFile).replaceAll("\\", "/");
  const label = `${path.basename(workspace)} ${tool} ${packageName} ${invocation.name}`;

  assertClean(command, args, cwd, `${label} before probe`);
  fs.writeFileSync(probeFile, 'export { value as probe } from "@/modules/catalog/lib/value";\n');
  const result = attempt(command, args, cwd);
  fs.rmSync(probeFile);
  assertClean(command, args, cwd, `${label} after probe`);

  const expectedOutcome = invocation.outcomes[tool];
  if (!Object.values(OUTCOME).includes(expectedOutcome)) {
    fail(`${label}: matrix has no valid expected outcome`);
  }

  if (expectedOutcome === OUTCOME.expectedFailure) {
    if (!result.succeeded) {
      fail(
        `${label}: XPASS — the known unsupported combination now rejects the probe; update the matrix`,
      );
    }
    console.log(`↷ XFAIL ${tool}: ${packageName} ${invocation.name} silently skips the violation`);
    return;
  }

  if (result.succeeded) fail(`${label}: mutation probe passed without enforcement`);
  const normalizedOutput = result.output.replaceAll("\\", "/");
  if (!normalizedOutput.includes(expectedFile) || !normalizedOutput.includes(EXPECTED_DIAGNOSTIC)) {
    fail(
      `${label}: failure did not name ${expectedFile} with the expected nested-boundaries diagnostic:\n${result.output}`,
    );
  }
  console.log(`✔ ${tool}: ${packageName} ${invocation.name} catches the exact mutation probe`);
}

export function runMonorepoMatrix(tarball) {
  for (const matrix of MATRICES) {
    const { temporaryRoot, workspace } = installFixture(matrix.fixture, tarball);
    try {
      const bin = path.join(workspace, "node_modules/.bin");
      matrix.prepare(workspace, bin);

      for (const packageName of matrix.configuredPackages) {
        const packageDirectory = path.join(workspace, `packages/${packageName}`);
        run(path.join(bin, "nested-boundaries"), ["check-structure"], packageDirectory);
        console.log(`✔ ${matrix.fixture}: check-structure validates packages/${packageName}/src`);

        for (const tool of Object.keys(TOOLS)) {
          for (const invocation of invocations(packageName)) {
            probe({ workspace, packageName, tool, invocation });
          }
        }
      }
    } finally {
      fs.rmSync(temporaryRoot, { recursive: true, force: true });
    }
  }
}
