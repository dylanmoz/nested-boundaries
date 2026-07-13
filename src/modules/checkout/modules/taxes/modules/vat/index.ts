import { rateTable } from "./lib/rates";

export function vatRate(region: string): number {
  return rateTable[region] ?? 0;
}
