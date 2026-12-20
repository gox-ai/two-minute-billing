// Retention rules: types shared by the settings page (server) and its editor (client).
// Shapes mirror src/modules/retention/rules.ts. Pure: no server-only imports.
import { money } from "@/lib/format";
import { REASON_CATEGORY_LABEL, type ReasonCategory } from "@/lib/reason-categories";

export const RULE_STATUSES = ["active", "in_trial", "non_renewing", "paused"] as const;
export const RULE_PERIODS = ["day", "week", "month", "year"] as const;

export const STATUS_LABEL: Record<(typeof RULE_STATUSES)[number], string> = {
  active: "Active",
  in_trial: "In trial",
  non_renewing: "Set to cancel",
  paused: "Paused",
};
export const PERIOD_LABEL: Record<(typeof RULE_PERIODS)[number], string> = {
  day: "Daily",
  week: "Weekly",
  month: "Monthly",
  year: "Yearly",
};

export interface Range {
  gte?: number;
  lt?: number;
}
export interface MoneyRange {
  gte_minor?: number;
  lt_minor?: number;
  currency: string;
}

export interface RuleConditions {
  reason_codes?: string[];
  reason_categories?: ReasonCategory[];
  months_subscribed?: Range;
  mrr?: MoneyRange;
  total_paid?: MoneyRange;
  plans?: string[];
  billing_periods?: (typeof RULE_PERIODS)[number][];
  statuses?: (typeof RULE_STATUSES)[number][];
  customer_metadata?: Record<string, string>;
  subscription_metadata?: Record<string, string>;
}

export interface RuleOffers {
  pause?: { months: number | null; customer_chooses: boolean };
  downgrade?: { price: string };
  discount?: { coupon: string };
  contact?: { url: string };
}

export interface RuleExperiment {
  /** 0 to 50: the share of customers who see no offers. */
  control_percent: number;
  /** 1 to 99: the share of the customers outside the control group. */
  variant_b?: { percent: number; offers: RuleOffers };
}

export interface RetentionRule {
  object: "retention_rule";
  id: string;
  name: string;
  position: number;
  enabled: boolean;
  conditions: RuleConditions;
  offers: RuleOffers;
  experiment?: RuleExperiment | null;
}

/** Names for ids the summaries mention. */
export interface RuleLookups {
  reasons: Record<string, string>;
  plans: Record<string, string>;
  prices: Record<string, string>;
}

const list = (xs: string[], max = 3) =>
  xs.length <= max ? xs.join(", ") : `${xs.slice(0, max).join(", ")} and ${xs.length - max} more`;

function rangeText(r: Range, unit: string): string {
  if (r.gte !== undefined && r.lt !== undefined) return `${r.gte} to ${r.lt - 1} ${unit}`;
  if (r.gte !== undefined) return `${r.gte} or more ${unit}`;
  return `fewer than ${r.lt} ${unit}`;
}

function moneyText(r: MoneyRange): string {
  if (r.gte_minor !== undefined && r.lt_minor !== undefined)
    return `${money(r.gte_minor, r.currency)} to under ${money(r.lt_minor, r.currency)}`;
  if (r.gte_minor !== undefined) return `${money(r.gte_minor, r.currency)} or more`;
  return `under ${money(r.lt_minor ?? 0, r.currency)}`;
}

/** One line per rule: what must be true. An empty set matches every cancel. */
export function conditionsSummary(c: RuleConditions, l: RuleLookups): string {
  const parts: string[] = [];
  if (c.reason_codes?.length)
    parts.push(`Reason: ${list(c.reason_codes.map((x) => l.reasons[x] ?? x))}`);
  if (c.reason_categories?.length)
    parts.push(`Category: ${list(c.reason_categories.map((x) => REASON_CATEGORY_LABEL[x] ?? x))}`);
  if (c.months_subscribed) parts.push(`Subscribed ${rangeText(c.months_subscribed, "months")}`);
  if (c.mrr) parts.push(`MRR ${moneyText(c.mrr)}`);
  if (c.total_paid) parts.push(`Total paid ${moneyText(c.total_paid)}`);
  if (c.plans?.length) parts.push(`Plan: ${list(c.plans.map((x) => l.plans[x] ?? x))}`);
  if (c.billing_periods?.length)
    parts.push(`Billing: ${list(c.billing_periods.map((x) => PERIOD_LABEL[x] ?? x))}`);
  if (c.statuses?.length)
    parts.push(`Status: ${list(c.statuses.map((x) => STATUS_LABEL[x] ?? x))}`);
  const meta = (m: Record<string, string> | undefined, who: string) => {
    const keys = Object.keys(m ?? {});
    if (keys.length) parts.push(`${who} metadata: ${list(keys)}`);
  };
  meta(c.customer_metadata, "Customer");
  meta(c.subscription_metadata, "Subscription");
  return parts.length ? parts.join(" · ") : "Every cancel";
}

/** One line per rule: what the customer is offered. */
export function offersSummary(o: RuleOffers, l: RuleLookups): string {
  const parts: string[] = [];
  if (o.pause)
    parts.push(
      o.pause.months === null
        ? "Pause with no end date"
        : `Pause for ${o.pause.months} ${o.pause.months === 1 ? "month" : "months"}${
            o.pause.customer_chooses ? " (customer selects)" : ""
          }`,
    );
  if (o.downgrade) parts.push(`Cheaper plan: ${l.prices[o.downgrade.price] ?? o.downgrade.price}`);
  if (o.discount) parts.push(`Coupon ${o.discount.coupon}`);
  if (o.contact) parts.push("Contact us");
  return parts.length ? parts.join(" · ") : "No offers";
}

export interface PreviewResult {
  rule: string | null;
  reason: string;
  reason_first: boolean;
  currency: string;
  offers: Array<
    | { offer: "pause"; months: number | null; customer_chooses: boolean }
    | {
        offer: "downgrade";
        plan: string;
        amount_minor: number;
        interval: string;
        interval_count: number;
      }
    | { offer: "discount"; summary: string }
    | { offer: "contact"; url: string }
  >;
}
