// Value formatting for the semantic-layer API (`lib/analytics-api.ts`), unit-aware.
// Distinct from `components/analytics/series-format.ts`, which formats the OLDER
// payments-analytics payload (`lib/api/analytics`) — different wire shape, same folder.
// Relative imports only: a root unit test imports this file, where `@/` points at `src/`.
import {
  isInrUnderLakh,
  money,
  moneyCompact,
  countCompact,
  pctFromBps,
  toMajor,
} from "../../lib/format";
import type { MeasureUnit } from "../../lib/analytics-api";
import { moneyLocale } from "../../lib/money";

/**
 * A measure's value, full precision. `null` is "computed, and the answer is
 * nothing" — every branch returns "—" for it, never "0".
 */
export function measureValue(
  value: number | null,
  unit: MeasureUnit,
  currency: string | null,
  denominator?: number | null,
): string {
  if (value == null) return "—";
  switch (unit) {
    case "money":
      return money(Math.round(value), currency ?? "USD");
    case "bps":
      return pctFromBps(Math.round(value));
    case "ratio":
      // `value` over `denominator` — divided here, at read time, never by the engine.
      return denominator ? `${((value / denominator) * 100).toFixed(1)}%` : value.toFixed(2);
    case "count":
    default:
      return Math.round(value).toLocaleString("en");
  }
}

/** Compact form for a headline figure: money only, so a six-figure MRR never wraps. */
export function measureValueCompact(
  value: number | null,
  unit: MeasureUnit,
  currency: string | null,
  denominator?: number | null,
): string {
  if (value == null) return "—";
  if (unit === "money") return moneyCompact(Math.round(value), currency ?? "USD");
  return measureValue(value, unit, currency, denominator);
}

/**
 * Matrix-cell form: money to three significant figures (₹131K, ₹27.3K, ₹833), so twelve
 * periods fit a tile without scrolling. The exact amount belongs in the cell's hover.
 */
export function measureValueTight(
  value: number | null,
  unit: MeasureUnit,
  currency: string | null,
): string {
  if (value == null) return "—";
  if (unit !== "money") return measureValue(value, unit, currency);
  const cur = currency ?? "USD";
  try {
    return new Intl.NumberFormat(moneyLocale(cur), {
      style: "currency",
      currency: cur,
      // INR has no compact form under a lakh (never "K"): ₹27,300, then ₹1.31L.
      notation: isInrUnderLakh(Math.round(value), cur) ? "standard" : "compact",
      maximumSignificantDigits: 3,
    }).format(toMajor(Math.round(value), cur));
  } catch {
    return moneyCompact(Math.round(value), cur);
  }
}

/** Axis-tick form: bare compact numbers, no currency symbol — the headline states it. */
export function measureAxisValue(value: number, unit: MeasureUnit): string {
  if (unit === "bps") return pctFromBps(Math.round(value), 1);
  if (unit === "count" || unit === "money") return countCompact(value);
  return value.toFixed(1);
}

/** What kind of chart axis this unit draws as — money/percent/count is all `AreaChart` knows. */
export function chartKindFor(unit: MeasureUnit): "money" | "count" | "percent" {
  if (unit === "money") return "money";
  if (unit === "bps") return "percent";
  return "count";
}

/**
 * A period-over-period change, unsigned: "63.4%". Past 999% it reads "> 999%": a young book
 * moves by thousands of percent, which is true and tells the reader nothing more.
 */
export function changePct(absBps: number): string {
  return absBps >= 99_950 ? "> 999%" : pctFromBps(absBps, 1);
}
