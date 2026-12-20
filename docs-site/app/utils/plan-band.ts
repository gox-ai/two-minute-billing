/**
 * A paid plan's monthly billing limit, in minor units. A step of a stepped price carries it
 * (`bandMinor`); an older flat plan carries it only in the description the catalogue writes ("Bill up to $10,000 a month. Every feature.", see backoffice
 * account-billing setup). Null when it cannot be read.
 */
export const bandOf = (p: {
  description?: string | null;
  bandMinor?: number | null;
  step?: number | null;
}): number | null => {
  // A step of the stepped Cloud price carries its band; the last step has none.
  if (p.step != null) return p.bandMinor ?? null;
  const m = p.description?.match(/up to\s+\D*?([\d,.\s]+)\s+a month/i);
  const n = m ? Number(m[1]!.replace(/[^\d]/g, "")) : NaN;
  return Number.isFinite(n) && n > 0 ? n * 100 : null;
};
