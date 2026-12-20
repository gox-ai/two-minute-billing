import type { SchemaOffer } from "./useMarketingSeo";

/**
 * The catalogue's offers in the visitor's currency, for a page that carries the full
 * SoftwareApplication node (useMarketingSeo `offers`). The same list /pricing shows. No ratings.
 */
export async function useCatalogOffers() {
  // oxlint-disable-next-line react-hooks/rules-of-hooks -- a Nuxt composable, not a React hook
  const { data: plans } = await useFetch("/api/plans", { key: "plans" });
  return computed<SchemaOffer[]>(() => {
    const cur = plans.value?.preferred ?? "USD";
    const free = (plans.value?.free ?? []).find((p) => p.currency === cur);
    return [
      {
        name: "Free plan",
        price: "0",
        priceCurrency: cur,
        description: free?.description ?? "Every feature in live mode. No credit card required.",
      },
      ...(plans.value?.plans ?? [])
        .filter((p) => p.amountMinor > 0 && p.currency === cur && p.interval === "month")
        .map((p) => {
          const band = bandOf(p);
          const money = (minor: number) =>
            new Intl.NumberFormat(moneyLocale(p.currency), {
              style: "currency",
              currency: p.currency,
              maximumFractionDigits: 0,
            }).format(minor / 100);
          return {
            name: band ? `${p.name}, up to ${money(band)} billed a month` : p.name,
            price: (p.amountMinor / 100).toFixed(2),
            priceCurrency: p.currency,
            billingDuration: "P1M" as const,
          };
        }),
    ];
  });
}
