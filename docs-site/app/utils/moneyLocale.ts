/**
 * The number locale for an amount in a currency: Indian grouping for INR (₹5,00,00,000),
 * Western grouping for every other currency (owner decision 2026-12-16).
 */
export const moneyLocale = (currency: string) => (currency === "INR" ? "en-IN" : "en-US");

/**
 * A short amount for a scale or a label: "$500K", "$2.5M"; for INR lakh and crore ("₹25L",
 * "₹5Cr"), and under a lakh the full amount ("₹10,000"): never K or M. Not
 * `notation: "compact"`: Node and the browser disagree on its digits, which breaks hydration.
 */
export function shortMoney(minor: number, currency: string): string {
  const v = minor / 100;
  const [n, unit] =
    currency === "INR"
      ? v >= 1e7
        ? [v / 1e7, "Cr"]
        : v >= 1e5
          ? [v / 1e5, "L"]
          : [v, ""]
      : v >= 1e6
        ? [v / 1e6, "M"]
        : v >= 1e3
          ? [v / 1e3, "K"]
          : [v, ""];
  return (
    new Intl.NumberFormat(moneyLocale(currency), {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(n) + unit
  );
}
