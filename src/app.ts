import { authenticate } from "@/modules/auth";
import { checkout, type Cart } from "@/modules/checkout";
import { estimateTotal } from "@/modules/checkout/client";
import { createLogger } from "@/modules/logger";

const log = createLogger("app");

export function main(): void {
  const session = authenticate("user-1:EU");
  if (session === null) {
    log.error("authentication failed");
    return;
  }

  const cart: Cart = {
    items: [{ sku: "keyboard", unitPrice: 90, quantity: 1 }],
    discounts: [{ code: "LAUNCH", percent: 10 }],
  };

  log.info(`estimated goods total: ${estimateTotal(cart)}`);
  const order = checkout(cart, session);
  log.info(`order placed, grand total ${order.total}`);
}

main();
