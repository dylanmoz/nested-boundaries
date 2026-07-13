import type { Cart } from "./lib/cart";
import { subtotal } from "./lib/totals";

export function estimateTotal(cart: Cart): number {
  return subtotal(cart);
}
