import { roundToCents } from "./lib/calc";
import { vatRate } from "./modules/vat";

export function taxFor(subtotal: number, region: string): number {
  return roundToCents(subtotal * vatRate(region));
}
