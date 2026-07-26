import type { Cart } from "./cart";
import { discountTotal } from "./pricing";

export function subtotal(cart: Cart): number {
  const gross = cart.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  return gross - discountTotal(cart);
}
