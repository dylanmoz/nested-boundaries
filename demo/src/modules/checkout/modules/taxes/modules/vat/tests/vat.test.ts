import { describe, expect, it } from "vitest";
import { vatRate } from "../index";

describe("vatRate", () => {
  it("returns the region rate", () => {
    expect(vatRate("EU")).toBe(0.21);
  });

  it("falls back to zero for unknown regions", () => {
    expect(vatRate("MOON")).toBe(0);
  });
});
