import { landedRate } from "./lib/rates";

export function shippingFor(parcelCount: number, region: string): number {
  return landedRate(region) * Math.max(1, parcelCount);
}
