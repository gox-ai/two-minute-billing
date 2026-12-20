/**
 * The arithmetic of the cost guide's calculator: our flat plan at a monthly billing volume, and
 * a percentage-of-revenue model the reader sets. Prices are read from the plan catalogue by the
 * caller and never typed here. Amounts are minor units.
 */
export interface CostPlan {
  name: string;
  amountMinor: number;
  /** The plan's monthly billing limit, minor units. */
  bandMinor: number;
}

/** What a percentage model costs in a month: `ratePct` of the volume plus a base fee. */
export function percentFeeMinor(volumeMinor: number, ratePct: number, baseMinor = 0): number {
  return Math.round((volumeMinor * ratePct) / 100) + baseMinor;
}

/**
 * Our plan at `volumeMinor`: Free below the Free band, else the first plan whose limit covers
 * the volume (smallest first). Null above the largest plan: priced with you.
 */
export function planAt(
  volumeMinor: number,
  freeBandMinor: number,
  plans: CostPlan[],
): { name: string; minor: number } | null {
  if (volumeMinor < freeBandMinor) return { name: "Free", minor: 0 };
  const p = [...plans]
    .sort((a, b) => a.bandMinor - b.bandMinor)
    .find((x) => volumeMinor <= x.bandMinor);
  return p ? { name: p.name, minor: p.amountMinor } : null;
}

/**
 * The monthly volume above which the percentage model costs more than a flat price, or null when
 * there is none (no rate, or a base fee at or above the flat price). Below it the percentage
 * model costs less.
 */
export function crossoverMinor(flatMinor: number, ratePct: number, baseMinor = 0): number | null {
  if (ratePct <= 0 || flatMinor <= baseMinor) return null;
  return Math.round(((flatMinor - baseMinor) * 100) / ratePct);
}
