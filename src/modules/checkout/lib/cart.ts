import type { Discount } from "./pricing";

export interface CartItem {
  sku: string;
  unitPrice: number;
  quantity: number;
}

export interface Cart {
  items: CartItem[];
  discounts: Discount[];
}
