import path from "node:path";

import { describe, expect, it } from "vitest";

import { settingsForProject } from "../dist/policy.js";
import { inferEnforcementRoot } from "../dist/source-root.js";

describe("inferEnforcementRoot", () => {
  it("resolves relative filenames against the linter cwd", () => {
    const result = inferEnforcementRoot("packages/app/src/modules/catalog/index.ts", "/repo");

    expect(result).toEqual({
      filename: "/repo/packages/app/src/modules/catalog/index.ts",
      projectRoot: "/repo/packages/app",
      sourceRoot: "/repo/packages/app/src",
    });
  });

  it("selects the last exact lowercase src segment in an absolute filename", () => {
    const result = inferEnforcementRoot(
      "/harmless/src/ancestor/monorepo/packages/app/src/modules/catalog/index.ts",
      "/ignored",
    );

    expect(result?.projectRoot).toBe("/harmless/src/ancestor/monorepo/packages/app");
    expect(result?.sourceRoot).toBe("/harmless/src/ancestor/monorepo/packages/app/src");
  });

  it("accepts Windows separators and still selects the last src segment", () => {
    const result = inferEnforcementRoot(
      String.raw`C:\harmless\src\repo\packages\app\src\modules\catalog\index.ts`,
      String.raw`C:\repo`,
    );

    expect(result).toEqual({
      filename: String.raw`C:\harmless\src\repo\packages\app\src\modules\catalog\index.ts`,
      projectRoot: String.raw`C:\harmless\src\repo\packages\app`,
      sourceRoot: String.raw`C:\harmless\src\repo\packages\app\src`,
    });
  });

  it("normalizes non-native separators in relative filenames", () => {
    const result = inferEnforcementRoot(String.raw`packages\app\src\main.ts`, "/repo");

    expect(result?.filename).toBe("/repo/packages/app/src/main.ts");
    expect(result?.projectRoot).toBe("/repo/packages/app");
  });

  it("does not treat casing or src-like names as the convention root", () => {
    expect(inferEnforcementRoot("packages/app/Src/main.ts", "/repo")).toBeUndefined();
    expect(inferEnforcementRoot("packages/app/src-generated/main.ts", "/repo")).toBeUndefined();
  });

  it("leaves files outside every source tree outside enforcement", () => {
    expect(inferEnforcementRoot("scripts/release.ts", "/repo")).toBeUndefined();
    expect(inferEnforcementRoot("<input>", "/repo")).toBeUndefined();
  });

  it("keeps the source-root name as an internal additive seam", () => {
    const result = inferEnforcementRoot("packages/app/code/main.ts", "/repo", "code");
    expect(result?.projectRoot).toBe("/repo/packages/app");
  });
});

describe("settingsForProject", () => {
  it("gives the boundaries engine and resolver the inferred absolute package root", () => {
    const projectRoot = path.resolve("/repo/packages/app");
    const settings = settingsForProject(projectRoot);
    const resolverSettings = Object.values(
      settings["import/resolver"] as Record<string, { project: string }>,
    );

    expect(settings["boundaries/root-path"]).toBe(projectRoot);
    expect(resolverSettings).toEqual([{ project: path.join(projectRoot, "tsconfig.json") }]);
  });
});
