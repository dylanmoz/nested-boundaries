import { describe, expect, it } from "vitest";
import { authenticate } from "../index";

describe("authenticate", () => {
  it("accepts a well-formed token", () => {
    expect(authenticate("user-1:EU")).toEqual({ userId: "user-1", region: "EU" });
  });

  it("rejects a malformed token", () => {
    expect(authenticate("garbage")).toBeNull();
  });
});
