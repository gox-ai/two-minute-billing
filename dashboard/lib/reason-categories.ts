/** Reason categories: group cancel reasons so a retention rule can act on "pricing" without naming each code. */
export const REASON_CATEGORIES = [
  "pricing",
  "competitor",
  "product",
  "support",
  "not_needed",
  "temporary",
  "other",
] as const;
export type ReasonCategory = (typeof REASON_CATEGORIES)[number];

export const REASON_CATEGORY_LABEL: Record<ReasonCategory, string> = {
  pricing: "Pricing",
  competitor: "Switched to another product",
  product: "Product",
  support: "Support",
  not_needed: "No longer needed",
  temporary: "Temporary",
  other: "Other",
};

export function isReasonCategory(v: unknown): v is ReasonCategory {
  return typeof v === "string" && (REASON_CATEGORIES as readonly string[]).includes(v);
}
