import type { Cart } from "./cart";

export interface Discount {
  code: string;
  percent: number;
}

export function discountTotal(cart: Cart): number {
  const gross = cart.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const percent = cart.discounts.reduce((sum, discount) => sum + discount.percent, 0);
  return (gross * Math.min(percent, 100)) / 100;
}
