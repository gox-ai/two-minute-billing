/**
 * The free-credit limit a business has when it set none for a currency: about US$5,000 for
 * one grant, alert above about US$500. Pure, so the dashboard reads the same numbers.
 *
 * Amounts are whole units, rounded from the rate per US dollar; a default needs the right
 * size, not an exact rate. A currency not in this table has no default.
 */
// Relative: the dashboard imports this file, and its "@/" is its own root.
import { currencyExponent } from "../../platform/currency";

/** Maximum for one grant, in whole units. The alert threshold is a tenth of it. */
const DEFAULT_MAX_MAJOR: Readonly<Record<string, number>> = {
  USD: 5_000,
  EUR: 5_000,
  GBP: 4_000,
  CHF: 4_000,
  CAD: 7_000,
  AUD: 7_500,
  NZD: 8_500,
  SGD: 6_500,
  HKD: 40_000,
  JPY: 750_000,
  CNY: 35_000,
  KRW: 7_000_000,
  TWD: 160_000,
  INR: 400_000,
  PKR: 1_400_000,
  BDT: 600_000,
  LKR: 1_500_000,
  NPR: 650_000,
  IDR: 80_000_000,
  MYR: 22_000,
  THB: 170_000,
  PHP: 290_000,
  VND: 130_000_000,
  AED: 18_000,
  SAR: 18_000,
  QAR: 18_000,
  KWD: 1_500,
  BHD: 2_000,
  OMR: 2_000,
  ILS: 18_000,
  TRY: 200_000,
  EGP: 250_000,
  ZAR: 90_000,
  NGN: 7_500_000,
  KES: 650_000,
  SEK: 50_000,
  NOK: 50_000,
  DKK: 35_000,
  PLN: 20_000,
  CZK: 110_000,
  HUF: 1_800_000,
  RON: 23_000,
  BGN: 9_000,
  BRL: 30_000,
  MXN: 90_000,
  CLP: 4_500_000,
  COP: 20_000_000,
  PEN: 18_000,
  ARS: 5_000_000,
};

export interface DefaultGrantLimit {
  maxMinor: number;
  alertAboveMinor: number;
}

/** The default for one currency, in its minor units; null when the table has none. */
export function defaultGrantLimit(currency: string): DefaultGrantLimit | null {
  const cur = currency.toUpperCase();
  const major = DEFAULT_MAX_MAJOR[cur];
  if (major == null) return null;
  const scale = 10 ** currencyExponent(cur);
  return { maxMinor: major * scale, alertAboveMinor: (major / 10) * scale };
}

/**
 * The limit in force: each stored field, else the default. Sending an empty limit puts the
 * default back; there is no "no limit".
 */
export function effectiveGrantLimit(
  stored: { max_minor?: number | null; alert_above_minor?: number | null } | null | undefined,
  currency: string,
): { maxMinor: number | null; alertAboveMinor: number | null } {
  const num = (v: unknown) =>
    typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : null;
  const d = defaultGrantLimit(currency);
  return {
    maxMinor: num(stored?.max_minor) ?? d?.maxMinor ?? null,
    alertAboveMinor: num(stored?.alert_above_minor) ?? d?.alertAboveMinor ?? null,
  };
}
