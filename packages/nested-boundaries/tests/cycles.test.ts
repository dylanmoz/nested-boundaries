import { describe, expect, it } from "vitest";

import { findCycleViolations, homeModuleOf, type FileDependency } from "../dist/cycle-analysis.js";
import { SOURCE_ROOT } from "../dist/constants.js";

const dependency = (from: string, to: string, typeOnly = false): FileDependency => ({
  from,
  to,
  typeOnly,
});

describe("Home Module cycle analysis", () => {
  it("uses the convention source root when none is supplied", () => {
    const checkout = `${SOURCE_ROOT}/modules/checkout`;
    const taxes = `${checkout}/modules/taxes`;
    const dependencies = [
      dependency(`${checkout}/index.ts`, `${taxes}/index.ts`),
      dependency(`${taxes}/lib/rate.ts`, `${checkout}/client.ts`),
    ];

    expect(homeModuleOf(`${taxes}/lib/calc.ts`)).toBe(taxes);
    expect(findCycleViolations(dependencies)).toEqual([
      expect.objectContaining({ granularity: "module" }),
    ]);
  });

  it("assigns a file to its innermost Module", () => {
    expect(homeModuleOf("src/modules/checkout/modules/taxes/lib/calc.ts", "src")).toBe(
      "src/modules/checkout/modules/taxes",
    );
    expect(homeModuleOf("src/app.ts", "src")).toBeNull();
  });

  it("detects a Module cycle distributed across disconnected file paths", () => {
    const dependencies = [
      dependency("src/modules/legacy/lib/read.ts", "src/modules/engine/lib/read.ts"),
      dependency("src/modules/engine/lib/write.ts", "src/modules/legacy/lib/write.ts"),
    ];

    expect(findCycleViolations(dependencies, "src")).toEqual([
      expect.objectContaining({
        granularity: "module",
        cycle: ["src/modules/engine", "src/modules/legacy", "src/modules/engine"],
      }),
    ]);
  });

  it("reports a file cycle inside one Module without inventing a Module cycle", () => {
    const dependencies = [
      dependency("src/modules/engine/lib/first.ts", "src/modules/engine/lib/second.ts"),
      dependency("src/modules/engine/lib/second.ts", "src/modules/engine/lib/first.ts", true),
    ];

    expect(findCycleViolations(dependencies, "src")).toEqual([
      expect.objectContaining({ granularity: "file" }),
    ]);
  });

  it("reports a value-bearing file that imports itself", () => {
    const file = "src/modules/engine/index.ts";

    expect(findCycleViolations([dependency(file, file)], "src")).toEqual([
      expect.objectContaining({
        granularity: "file",
        cycle: [file, file],
      }),
    ]);
    expect(findCycleViolations([dependency(file, file, true)], "src")).toEqual([]);
  });

  it("permits cycles whose every participating dependency is type-only", () => {
    const dependencies = [
      dependency("src/modules/legacy/lib/shape.ts", "src/modules/engine/lib/shape.ts", true),
      dependency("src/modules/engine/lib/shape.ts", "src/modules/legacy/lib/shape.ts", true),
    ];

    expect(findCycleViolations(dependencies, "src")).toEqual([]);
  });

  it("treats a collapsed Module edge as value-bearing when any file edge is value-bearing", () => {
    const dependencies = [
      dependency("src/modules/legacy/lib/value.ts", "src/modules/engine/lib/value.ts"),
      dependency("src/modules/legacy/lib/shape.ts", "src/modules/engine/lib/shape.ts", true),
      dependency("src/modules/engine/lib/shape.ts", "src/modules/legacy/lib/shape.ts", true),
    ];

    const moduleViolation = findCycleViolations(dependencies, "src").find(
      ({ granularity }) => granularity === "module",
    );

    expect(moduleViolation?.edges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          from: "src/modules/legacy",
          to: "src/modules/engine",
          typeOnly: false,
          representative: dependencies[0],
        }),
      ]),
    );
  });

  it("detects a three-Module cycle with no corresponding file cycle", () => {
    const dependencies = [
      dependency("src/modules/alpha/a.ts", "src/modules/beta/a.ts"),
      dependency("src/modules/beta/b.ts", "src/modules/gamma/b.ts"),
      dependency("src/modules/gamma/c.ts", "src/modules/alpha/c.ts"),
    ];

    expect(findCycleViolations(dependencies, "src")).toEqual([
      expect.objectContaining({
        granularity: "module",
        cycle: ["src/modules/alpha", "src/modules/beta", "src/modules/gamma", "src/modules/alpha"],
      }),
    ]);
  });

  it("excludes dependencies originating in Test Files from the Module graph", () => {
    const dependencies = [
      dependency("src/modules/engine/lib/run.ts", "src/modules/logger/index.ts"),
      dependency("src/modules/logger/tests/logger.test.ts", "src/modules/engine/index.ts"),
    ];

    expect(findCycleViolations(dependencies, "src")).toEqual([]);
  });
});
