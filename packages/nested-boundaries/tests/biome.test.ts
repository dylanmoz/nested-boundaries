/**
 * The Biome plugin is a second implementation of the boundary policies in a
 * static .grit file, so nothing ties it to constants.ts at compile time.
 * These tests pin the seams: the shipped file exists, uses the convention's
 * folder names, and the drift scan tells a faithful copy from a stale one.
 * Behaviour (which imports it blocks) is asserted by the repo-level
 * violation suite, which runs the real Biome binary over the demo.
 */
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  BIOME_PLUGIN_FILENAME,
  findStaleBiomePluginCopies,
  SHIPPED_BIOME_PLUGIN,
} from "../dist/biome.js";
import { DOC_HINT, MODULES_DIR, SOURCE_ROOT, TESTS_DIR } from "../dist/constants.js";

const shipped = readFileSync(SHIPPED_BIOME_PLUGIN, "utf8");

describe("the shipped GritQL plugin", () => {
  it("uses the convention's folder names", () => {
    expect(shipped).toContain(`/${MODULES_DIR}/`);
    expect(shipped).toContain(`${TESTS_DIR}/`);
    expect(shipped).toContain(`/${SOURCE_ROOT}`);
  });

  it("points every diagnostic at the convention doc", () => {
    const messages = shipped.match(/message = "[^"]*"/g) ?? [];
    expect(messages.length).toBeGreaterThan(0);
    for (const message of messages) {
      expect(message).toContain(DOC_HINT);
    }
  });
});

describe("findStaleBiomePluginCopies", () => {
  let scratch: string;

  afterEach(() => rmSync(scratch, { recursive: true, force: true }));

  it("accepts faithful copies, flags drifted ones, skips node_modules", () => {
    scratch = mkdtempSync(join(tmpdir(), "nested-boundaries-biome-"));
    writeFileSync(join(scratch, BIOME_PLUGIN_FILENAME), shipped);
    expect(findStaleBiomePluginCopies(scratch)).toEqual([]);

    const nested = join(scratch, "tools");
    mkdirSync(nested);
    writeFileSync(join(nested, BIOME_PLUGIN_FILENAME), `${shipped}// drifted\n`);

    const ignored = join(scratch, "node_modules", "somewhere");
    mkdirSync(ignored, { recursive: true });
    writeFileSync(join(ignored, BIOME_PLUGIN_FILENAME), "not the plugin");

    expect(findStaleBiomePluginCopies(scratch)).toEqual([join("tools", BIOME_PLUGIN_FILENAME)]);
  });
});
