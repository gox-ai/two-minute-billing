import { MODEL_GROUP_LABELS, type BillingModelId } from "./billing-models";

/** The setup answer (0575): how the business bills. Selects the setup steps only. */
export const BILLING_MODEL_OPTIONS: ReadonlyArray<{ value: BillingModelId; hint: string }> = [
  { value: "subscriptions", hint: "A fixed price each month or year." },
  { value: "one_time", hint: "A payment link or a single invoice." },
  { value: "usage", hint: "A charge for each unit used, such as API calls." },
  { value: "credits", hint: "Customers buy packs and use them, such as AI credits." },
];
export const billingModelLabel = (m: BillingModelId) => MODEL_GROUP_LABELS[m];

export type OnboardingTrack = "import" | "api";
export const ONBOARDING_TRACK_OPTIONS: ReadonlyArray<{ value: OnboardingTrack; label: string }> = [
  { value: "import", label: "We bill our customers in another system now" },
  { value: "api", label: "A developer will connect our app" },
];

/** Checked boxes share one field name; nothing checked = not answered (null). */
export function readChoice<T extends string>(
  fd: FormData,
  name: string,
  all: ReadonlyArray<{ value: T }>,
): T[] | null {
  const got = new Set(fd.getAll(name).map(String));
  const out = all.map((o) => o.value).filter((v) => got.has(v));
  return out.length ? out : null;
}
