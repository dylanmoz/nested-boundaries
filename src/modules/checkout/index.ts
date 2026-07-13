import type { Session } from "@/modules/auth";
import { createLogger } from "@/modules/logger";
import type { Cart } from "./lib/cart";
import { subtotal } from "./lib/totals";
import { shippingFor } from "./modules/shipping";
import { taxFor } from "./modules/taxes";

export type { Cart, CartItem } from "./lib/cart";
export type { Discount } from "./lib/pricing";

export interface Order {
  subtotal: number;
  tax: number;
  shipping: number;
  total: number;
}

const log = createLogger("checkout");

export function checkout(cart: Cart, session: Session): Order {
  const goods = subtotal(cart);
  const tax = taxFor(goods, session.region);
  const shipping = shippingFor(cart.items.length, session.region);
  const total = goods + tax + shipping;
  log.info(`order for ${session.userId} totals ${total}`);
  return { subtotal: goods, tax, shipping, total };
}
