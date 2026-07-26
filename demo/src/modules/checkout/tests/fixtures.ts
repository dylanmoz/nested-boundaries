import type { Cart } from "../index";

export function sampleCart(): Cart {
  return {
    items: [{ sku: "keyboard", unitPrice: 20, quantity: 1 }],
    discounts: [],
  };
}
