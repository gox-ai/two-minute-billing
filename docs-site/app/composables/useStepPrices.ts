/**
 * The first and last price step of the Cloud plan and the billing the last step covers, in the
 * visitor's currency ("$39", "$999", "$500,000"), from the catalogue. Copy never types them.
 * Empty strings when the catalogue has no steps.
 */
export interface StepPrices {
  /** Price of the first paid step. */
  step0: string;
  /** Price of the last step, which stays the price above its limit. */
  top: string;
  /** Monthly billing the last step covers. */
  topBand: string;
}

export function stepPricesOf(
  data:
    | {
        preferred: string;
        plans: {
          currency: string;
          interval: string;
          amountMinor: number;
          step?: number | null;
          bandMinor?: number | null;
        }[];
      }
    | null
    | undefined,
): StepPrices {
  const cur = data?.preferred ?? "USD";
  const rows = (data?.plans ?? [])
    .filter((p) => p.currency === cur && p.interval === "month" && p.amountMinor > 0)
    .sort((a, b) => a.amountMinor - b.amountMinor);
  const fmt = (minor: number | null | undefined) =>
    minor == null
      ? ""
      : new Intl.NumberFormat(moneyLocale(cur), {
          style: "currency",
          currency: cur,
          maximumFractionDigits: minor % 100 === 0 ? 0 : 2,
        }).format(minor / 100);
  const last = rows.at(-1);
  return {
    step0: fmt(rows[0]?.amountMinor),
    top: fmt(last?.amountMinor),
    topBand: fmt(last?.bandMinor),
  };
}

export async function useStepPrices(
  key: "plans" | "plans-visitor" = "plans",
): Promise<ComputedRef<StepPrices>> {
  // oxlint-disable-next-line react-hooks/rules-of-hooks -- a Nuxt composable, not a React hook
  const { data } = await useFetch("/api/plans", { key });
  return computed(() => stepPricesOf(data.value));
}
