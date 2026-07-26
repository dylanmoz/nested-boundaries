import { describe, expect, it } from "vitest";
import { shippingFor } from "../index";

describe("shippingFor", () => {
  it("adds duty on top of the base rate", () => {
    expect(shippingFor(1, "EU")).toBe(6.05);
  });

  it("scales with parcel count", () => {
    expect(shippingFor(2, "MOON")).toBe(16);
  });
});
