import { isAbsolute, relative, resolve, sep } from "node:path";

import { findCycleViolations, type CycleViolation, type FileDependency } from "./cycle-analysis.js";
import { SOURCE_ROOT } from "./constants.js";

/** Returns true when `candidate` is the same path as `parent` or is within `parent` */
function isInside(parent: string, candidate: string): boolean {
  const path = relative(parent, candidate);
  return path === "" || (!path.startsWith(`..${sep}`) && path !== ".." && !isAbsolute(path));
}

function displayPath(cwd: string, path: string): string {
  return relative(cwd, path).replaceAll("\\", "/");
}

/** Extracts the resolved local dependency graph using dependency-cruiser's public interface. */
export async function cruiseFileDependencies(
  sourceRoot: string = SOURCE_ROOT,
  tsConfigFile: string = "tsconfig.json",
): Promise<FileDependency[]> {
  let cruise: typeof import("dependency-cruiser").cruise;
  let extractTSConfig: typeof import("dependency-cruiser/config-utl/extract-ts-config").default;

  try {
    ({ cruise } = await import("dependency-cruiser"));
    ({ default: extractTSConfig } =
      await import("dependency-cruiser/config-utl/extract-ts-config"));
  } catch {
    throw new Error(
      "dependency-cruiser is required for R5 cycle checks — install it as a dev dependency",
    );
  }

  const cwd = process.cwd();
  const absoluteSourceRoot = resolve(cwd, sourceRoot);
  const tsConfig = extractTSConfig(resolve(cwd, tsConfigFile));
  const result = await cruise(
    [sourceRoot],
    {
      doNotFollow: { path: "node_modules" },
      tsPreCompilationDeps: true,
    },
    {},
    { tsConfig },
  );

  if (typeof result.output !== "object" || !Array.isArray(result.output.modules)) {
    throw new Error("dependency-cruiser did not return a dependency graph");
  }

  const graph = result.output;
  const dependencies: FileDependency[] = [];

  for (const module of graph.modules) {
    const absoluteFrom = resolve(cwd, module.source);
    if (!isInside(absoluteSourceRoot, absoluteFrom)) continue;

    for (const dependency of module.dependencies) {
      if (dependency.couldNotResolve || dependency.coreModule) continue;
      const absoluteTo = resolve(cwd, dependency.resolved);
      if (!isInside(absoluteSourceRoot, absoluteTo)) continue;
      dependencies.push({
        from: displayPath(cwd, absoluteFrom),
        to: displayPath(cwd, absoluteTo),
        typeOnly: dependency.typeOnly === true || dependency.dependencyTypes.includes("type-only"),
      });
    }
  }

  return dependencies;
}

function formatEdge(edge: CycleViolation["edges"][number]): string {
  const kind = edge.typeOnly ? "type" : "value";
  return `${kind} ${edge.representative.from} -> ${edge.representative.to}`;
}

export function formatCycleViolation(violation: CycleViolation): string {
  const granularity = violation.granularity === "module" ? "Module" : "File";
  return (
    `[R5] ${granularity} dependency cycle: ${violation.cycle.join(" -> ")}; ` +
    `representative dependencies: ${violation.edges.map(formatEdge).join("; ")}`
  );
}

/** Returns R5 diagnostics for all illegal file and Home-Module cycles under `sourceRoot`. */
export async function checkCycles(sourceRoot: string = SOURCE_ROOT): Promise<string[]> {
  const dependencies = await cruiseFileDependencies(sourceRoot);
  return findCycleViolations(dependencies, sourceRoot).map(formatCycleViolation);
}
