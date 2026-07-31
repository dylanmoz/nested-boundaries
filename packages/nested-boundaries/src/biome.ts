/**
 * Biome support: locating the shipped GritQL plugin and guarding emitted
 * copies against drift.
 *
 * Biome plugins are referenced by file path only (no npm-name resolution),
 * so adopters either point biome.json at the file inside node_modules or —
 * when their package manager's layout makes that path unreliable (npm/yarn
 * hoisting, Yarn PnP) — commit a copy via `nested-boundaries emit-biome`.
 * A committed copy can silently go stale after upgrades, which is why
 * check-structure byte-compares every emitted copy it finds against the
 * shipped file and fails loudly on mismatch.
 */
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";

/** Basename the plugin ships under and that emitted copies must keep. */
export const BIOME_PLUGIN_FILENAME = "boundaries.grit";

/** Absolute path of the plugin file shipped inside the installed package. */
export const SHIPPED_BIOME_PLUGIN = join(
  dirname(createRequire(import.meta.url).resolve("../package.json")),
  BIOME_PLUGIN_FILENAME,
);

/** Directories never scanned for emitted copies. */
const SKIPPED_DIRS = new Set(["node_modules"]);

/**
 * Walks `rootDir` for emitted copies of the Biome plugin and returns the
 * paths of copies whose content differs from the shipped file, relative to
 * `rootDir` so they read like the biome.json entries that reference them.
 * Skips node_modules and hidden directories; an adopter with no emitted copy
 * gets an empty result.
 */
export function findStaleBiomePluginCopies(rootDir: string): string[] {
  const shipped = readFileSync(SHIPPED_BIOME_PLUGIN, "utf8");
  const stale: string[] = [];

  function walk(dir: string) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".") || SKIPPED_DIRS.has(entry.name)) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(path);
      } else if (entry.name === BIOME_PLUGIN_FILENAME) {
        if (readFileSync(path, "utf8") !== shipped) stale.push(relative(rootDir, path));
      }
    }
  }

  walk(rootDir);
  return stale;
}
