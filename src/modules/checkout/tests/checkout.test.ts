import { describe, expect, it } from "vitest";
import { authenticate } from "@/modules/auth";
import { checkout } from "../index";
import { sampleCart } from "./fixtures";

describe("checkout", () => {
  it("produces an order with tax and shipping for the session region", () => {
    const session = authenticate("user-1:EU");
    expect(session).not.toBeNull();

    const order = checkout(sampleCart(), session!);

    expect(order.subtotal).toBe(20);
    expect(order.tax).toBe(4.2);
    expect(order.shipping).toBe(6.05);
    expect(order.total).toBe(30.25);
  });
});
