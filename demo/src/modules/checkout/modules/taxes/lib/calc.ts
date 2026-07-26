import { createLogger } from "@/modules/logger";

const log = createLogger("taxes");

export function roundToCents(amount: number): number {
  const rounded = Math.round(amount * 100) / 100;
  if (rounded !== amount) {
    log.info(`rounded ${amount} to ${rounded}`);
  }
  return rounded;
}
