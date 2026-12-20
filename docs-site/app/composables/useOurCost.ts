/**
 * What Two Minute Billing costs a month at a monthly billing volume in US dollars, from the
 * catalogue (/api/plans): 0 below the Free band, else the price of the step that covers the
 * volume. Above the top step the price stays the top step's (an agreement is offered, not
 * priced). The compare pages set it beside other products' published rates, so it is always
 * the USD catalogue.
 */
export async function useOurCost() {
  // oxlint-disable-next-line react-hooks/rules-of-hooks -- a Nuxt composable, not a React hook
  const { data } = await useFetch("/api/plans", { key: "plans" });
  return computed(() => {
    const free = data.value?.free?.find((f) => f.currency === "USD")?.bandMinor ?? null;
    const steps = (data.value?.plans ?? [])
      .filter((p) => p.currency === "USD" && p.interval === "month" && p.amountMinor > 0)
      .map((p) => ({ minor: p.amountMinor, band: bandOf(p) }))
      .filter((p): p is { minor: number; band: number } => p.band != null)
      .sort((a, b) => a.band - b.band);
    if (free == null || !steps.length) return null;
    return (usd: number): { n: number | null } => {
      const v = usd * 100;
      if (v < free) return { n: 0 };
      const p = steps.find((x) => v <= x.band) ?? steps.at(-1)!;
      return { n: p.minor / 100 };
    };
  });
}
