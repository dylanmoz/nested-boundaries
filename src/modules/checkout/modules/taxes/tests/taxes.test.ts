import { describe, expect, it } from "vitest";
import { taxFor } from "../index";

describe("taxFor", () => {
  it("applies the regional rate", () => {
    expect(taxFor(100, "EU")).toBe(21);
  });

  it("charges nothing where no rate is known", () => {
    expect(taxFor(100, "MOON")).toBe(0);
  });
});
