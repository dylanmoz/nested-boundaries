import { posix } from "node:path";

import { MODULES_DIR, SOURCE_ROOT, TESTS_DIR } from "./constants.js";

export interface FileDependency {
  from: string;
  to: string;
  typeOnly: boolean;
}

export interface CycleEdge {
  from: string;
  to: string;
  typeOnly: boolean;
  representative: FileDependency;
}

export interface CycleViolation {
  granularity: "file" | "module";
  cycle: string[];
  edges: CycleEdge[];
}

type GraphEdge = CycleEdge;

const normalizePath = (path: string) => path.replaceAll("\\", "/").replace(/\/$/, "");

/** Returns the innermost Module containing `file`, or null for Root Scope files. */
export function homeModuleOf(file: string, sourceRoot: string = SOURCE_ROOT): string | null {
  const normalizedFile = normalizePath(file);
  const normalizedRoot = normalizePath(sourceRoot);
  const relative = posix.relative(normalizedRoot, normalizedFile);

  if (relative === "" || relative === ".." || relative.startsWith("../")) return null;

  const segments = relative.split("/");
  let moduleEnd = -1;
  for (let index = 0; index < segments.length - 1; index += 1) {
    if (segments[index] === MODULES_DIR) moduleEnd = index + 1;
  }

  return moduleEnd === -1 ? null : posix.join(normalizedRoot, ...segments.slice(0, moduleEnd + 1));
}

function isTestFile(file: string, homeModule: string): boolean {
  const relative = posix.relative(homeModule, file);
  return relative === TESTS_DIR || relative.startsWith(`${TESTS_DIR}/`);
}

function dependencyKey(from: string, to: string): string {
  return `${from}\0${to}`;
}

function collapseEdges(
  dependencies: FileDependency[],
  endpoints: (dependency: FileDependency) => { from: string; to: string } | null,
): GraphEdge[] {
  const grouped = new Map<string, { from: string; to: string; dependencies: FileDependency[] }>();

  for (const dependency of dependencies) {
    const edge = endpoints(dependency);
    if (!edge) continue;
    const key = dependencyKey(edge.from, edge.to);
    const existing = grouped.get(key);
    if (existing) {
      existing.dependencies.push(dependency);
    } else {
      grouped.set(key, { ...edge, dependencies: [dependency] });
    }
  }

  return [...grouped.values()]
    .map(({ from, to, dependencies: underlying }) => {
      const dependenciesByPreference = [...underlying].sort((left, right) => {
        if (left.typeOnly !== right.typeOnly) return left.typeOnly ? 1 : -1;
        return dependencyKey(left.from, left.to).localeCompare(dependencyKey(right.from, right.to));
      });
      return {
        from,
        to,
        typeOnly: underlying.every(({ typeOnly }) => typeOnly),
        representative: dependenciesByPreference[0]!,
      };
    })
    .sort((left, right) =>
      dependencyKey(left.from, left.to).localeCompare(dependencyKey(right.from, right.to)),
    );
}

function stronglyConnectedComponents(edges: GraphEdge[]): string[][] {
  const nodes = [...new Set(edges.flatMap(({ from, to }) => [from, to]))].sort();
  const adjacency = new Map<string, string[]>();
  for (const node of nodes) adjacency.set(node, []);
  for (const { from, to } of edges) adjacency.get(from)!.push(to);
  for (const targets of adjacency.values()) targets.sort();

  let nextIndex = 0;
  const indices = new Map<string, number>();
  const lowLinks = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const components: string[][] = [];

  function visit(node: string) {
    indices.set(node, nextIndex);
    lowLinks.set(node, nextIndex);
    nextIndex += 1;
    stack.push(node);
    onStack.add(node);

    for (const target of adjacency.get(node) ?? []) {
      if (!indices.has(target)) {
        visit(target);
        lowLinks.set(node, Math.min(lowLinks.get(node)!, lowLinks.get(target)!));
      } else if (onStack.has(target)) {
        lowLinks.set(node, Math.min(lowLinks.get(node)!, indices.get(target)!));
      }
    }

    if (lowLinks.get(node) === indices.get(node)) {
      const component: string[] = [];
      let member: string;
      do {
        member = stack.pop()!;
        onStack.delete(member);
        component.push(member);
      } while (member !== node);
      components.push(component.sort());
    }
  }

  for (const node of nodes) if (!indices.has(node)) visit(node);
  return components;
}

function pathBetween(
  start: string,
  goal: string,
  edges: GraphEdge[],
  allowedNodes: Set<string>,
): string[] {
  const adjacency = new Map<string, string[]>();
  for (const { from, to } of edges) {
    if (!allowedNodes.has(from) || !allowedNodes.has(to)) continue;
    const targets = adjacency.get(from) ?? [];
    targets.push(to);
    adjacency.set(from, targets);
  }
  for (const targets of adjacency.values()) targets.sort();

  const queue = [start];
  const previous = new Map<string, string | null>([[start, null]]);
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const node = queue[cursor]!;
    if (node === goal) break;
    for (const target of adjacency.get(node) ?? []) {
      if (!previous.has(target)) {
        previous.set(target, node);
        queue.push(target);
      }
    }
  }

  const path: string[] = [];
  for (let node: string | null = goal; node !== null; node = previous.get(node) ?? null) {
    path.push(node);
  }
  return path.reverse();
}

function violationsInGraph(
  edges: GraphEdge[],
  granularity: CycleViolation["granularity"],
): CycleViolation[] {
  const edgeByEndpoints = new Map(edges.map((edge) => [dependencyKey(edge.from, edge.to), edge]));
  const violations: CycleViolation[] = [];

  for (const component of stronglyConnectedComponents(edges)) {
    const members = new Set(component);
    const internalEdges = edges.filter(({ from, to }) => members.has(from) && members.has(to));
    const isCycle = component.length > 1 || internalEdges.some(({ from, to }) => from === to);
    if (!isCycle) continue;
    const valueEdge = internalEdges.find(({ typeOnly }) => !typeOnly);
    if (!valueEdge) continue;

    const returnPath = pathBetween(valueEdge.to, valueEdge.from, internalEdges, members);
    const cycle = [valueEdge.from, ...returnPath];
    const cycleEdges = cycle.slice(0, -1).map((from, index) => {
      const to = cycle[index + 1]!;
      return edgeByEndpoints.get(dependencyKey(from, to))!;
    });

    violations.push({ granularity, cycle, edges: cycleEdges });
  }

  return violations.sort((left, right) =>
    left.cycle.join("\0").localeCompare(right.cycle.join("\0")),
  );
}

/** Detects value-bearing file cycles and Home-Module cycles in a normalized graph. */
export function findCycleViolations(
  dependencies: FileDependency[],
  sourceRoot: string = SOURCE_ROOT,
): CycleViolation[] {
  const normalizedDependencies = dependencies.map((dependency) => ({
    ...dependency,
    from: normalizePath(dependency.from),
    to: normalizePath(dependency.to),
  }));

  const fileEdges = collapseEdges(normalizedDependencies, ({ from, to }) => ({ from, to }));
  const moduleEdges = collapseEdges(normalizedDependencies, (dependency) => {
    const from = homeModuleOf(dependency.from, sourceRoot);
    const to = homeModuleOf(dependency.to, sourceRoot);
    if (!from || !to || from === to || isTestFile(dependency.from, from)) return null;
    return { from, to };
  });

  return [...violationsInGraph(fileEdges, "file"), ...violationsInGraph(moduleEdges, "module")];
}
