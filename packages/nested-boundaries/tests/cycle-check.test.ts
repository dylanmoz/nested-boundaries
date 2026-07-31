import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
let project: string;

function write(relativePath: string, contents: string) {
  const path = join(project, relativePath);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
}

function checkStructure() {
  const result = spawnSync(process.execPath, [cli, "check-structure"], {
    cwd: project,
    encoding: "utf8",
  });
  return {
    status: result.status,
    output: `${result.stdout}${result.stderr}`,
  };
}

describe("check-structure dependency extraction", () => {
  beforeEach(() => {
    project = mkdtempSync(join(tmpdir(), "nested-boundaries-cycles-"));
    write("package.json", '{"type":"module"}\n');
    write(
      "tsconfig.json",
      JSON.stringify({
        compilerOptions: {
          allowJs: true,
          module: "NodeNext",
          moduleResolution: "NodeNext",
          noEmit: true,
        },
        include: ["src/**/*"],
      }),
    );
  });

  afterEach(() => rmSync(project, { recursive: true, force: true }));

  it("detects a CommonJS require cycle", () => {
    write("src/modules/engine/lib/a.cjs", 'module.exports = require("./b.cjs");\n');
    write("src/modules/engine/lib/b.cjs", 'module.exports = require("./a.cjs");\n');

    const result = checkStructure();

    expect(result.status).toBe(1);
    expect(result.output).toMatch(/\[R5\] File dependency cycle/);
  });

  it("detects a statically resolvable dynamic-import cycle", () => {
    write("src/modules/engine/lib/a.ts", 'export const a = () => import("./b.js");\n');
    write("src/modules/engine/lib/b.ts", 'export const b = () => import("./a.js");\n');

    const result = checkStructure();

    expect(result.status).toBe(1);
    expect(result.output).toMatch(/\[R5\] File dependency cycle/);
  });

  it("excludes built-in, external-package, and unresolved dependencies", () => {
    write(
      "src/modules/engine/index.ts",
      [
        'import "node:fs";',
        'import "not-installed";',
        'import "./missing.js";',
        "export const engine = true;",
        "",
      ].join("\n"),
    );

    const result = checkStructure();

    expect(result.status).toBe(0);
    expect(result.output).toMatch(/no filesystem or dependency-cycle violations/);
  });

  it("detects a parent and nested Sub-Module cycle without a file cycle", () => {
    write("src/modules/checkout/index.ts", "export const checkout = true;\n");
    write(
      "src/modules/checkout/lib/to-child.ts",
      'export { taxes } from "../modules/taxes/index.js";\n',
    );
    write("src/modules/checkout/modules/taxes/index.ts", "export const taxes = true;\n");
    write(
      "src/modules/checkout/modules/taxes/lib/to-parent.ts",
      'export { checkout } from "../../../index.js";\n',
    );

    const result = checkStructure();

    expect(result.status).toBe(1);
    expect(result.output).toMatch(/\[R5\] Module dependency cycle/);
    expect(result.output).not.toMatch(/\[R5\] File dependency cycle/);
  });
});
