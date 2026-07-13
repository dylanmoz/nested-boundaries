import { taxFor } from "../../taxes";

export function landedRate(region: string): number {
  const base = region === "EU" ? 5 : 8;
  return base + taxFor(base, region);
}
