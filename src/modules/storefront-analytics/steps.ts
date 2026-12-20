export type StorefrontSurface = "checkout" | "portal";

/** The keys a beacon may report time for. Anything else is refused at the route. */
export const CHECKOUT_STEPS = ["details", "confirm", "card", "pay", "done"] as const;
export const PORTAL_SECTIONS = ["plan", "invoices", "methods", "details"] as const;

/**
 * Checkout fields a beacon may name, by the form's own field names; a shipping field adds
 * `ship_`. `card` is the gateway's payment frame. Names only: never a value.
 */
const ADDRESS_FIELDS = [
  "first_name",
  "last_name",
  "company",
  "phone",
  "line1",
  "line2",
  "line3",
  "city",
  "state",
  "state_code",
  "postal_code",
  "country",
] as const;
export const CHECKOUT_FIELDS = [
  "email",
  ...ADDRESS_FIELDS,
  "tax_registration_number",
  "po_number",
  "card",
] as const;
/** One beacon counts at most this many entries or errors per field. */
export const MAX_FIELD_COUNT_PER_BEACON = 50;
/** A row's count for one field stops growing here. */
export const MAX_FIELD_COUNT_TOTAL = 1000;

export function isCheckoutField(name: string): boolean {
  if ((CHECKOUT_FIELDS as readonly string[]).includes(name)) return true;
  return name.startsWith("ship_") && (ADDRESS_FIELDS as readonly string[]).includes(name.slice(5));
}

/** Known fields only, whole counts, each capped per beacon. */
export function clampFieldCounts(counts: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, raw] of Object.entries(counts)) {
    if (!isCheckoutField(k) || !Number.isFinite(raw)) continue;
    const n = Math.min(Math.max(Math.round(raw), 0), MAX_FIELD_COUNT_PER_BEACON);
    if (n > 0) out[k] = n;
  }
  return out;
}

/** One beacon reports at most this much time per key; a tab left open is not engagement. */
export const MAX_STEP_MS_PER_BEACON = 30 * 60 * 1000;
/** A row's time for one key stops growing here. */
export const MAX_STEP_MS_TOTAL = 6 * 60 * 60 * 1000;

/** Known keys only, whole milliseconds, each capped per beacon. */
export function clampSteps(
  surface: StorefrontSurface,
  steps: Record<string, number>,
): Record<string, number> {
  const allowed: readonly string[] = surface === "checkout" ? CHECKOUT_STEPS : PORTAL_SECTIONS;
  const out: Record<string, number> = {};
  for (const [k, raw] of Object.entries(steps)) {
    if (!allowed.includes(k) || !Number.isFinite(raw)) continue;
    const ms = Math.min(Math.max(Math.round(raw), 0), MAX_STEP_MS_PER_BEACON);
    if (ms > 0) out[k] = ms;
  }
  return out;
}
