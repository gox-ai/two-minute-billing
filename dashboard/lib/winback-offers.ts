// Win-back offers: types shared by the settings page (server) and its editor (client).
// Shapes mirror src/modules/retention/winback.ts. Pure: no server-only imports.
import { conditionsSummary, type RuleConditions, type RuleLookups } from "@/lib/retention-rules";

export const WINBACK_STATES = ["in_term", "ended"] as const;
export type WinbackState = (typeof WINBACK_STATES)[number];

export const STATE_LABEL: Record<WinbackState, string> = {
  in_term: "Cancelled, plan still running",
  ended: "Subscription ended",
};

export interface WinbackConditions extends Omit<RuleConditions, "statuses"> {
  states?: WinbackState[];
  /** Days since the cancel (plan still running) or since the end. */
  days_since?: { gte?: number; lt?: number };
}

export interface WinbackOfferRule {
  object: "winback_offer_rule";
  id: string;
  name: string;
  position: number;
  enabled: boolean;
  conditions: WinbackConditions;
  coupon: string;
  valid_days: number;
  wait_months: number;
  show_in_portal: boolean;
  /** Days after the cancel to email the offer, one email each; null = no email. */
  email_days: number[] | null;
}

/** One line: who gets the offer. */
export function winbackConditionsSummary(c: WinbackConditions, l: RuleLookups): string {
  const { states, days_since, ...rest } = c;
  const parts: string[] = [];
  if (states?.length) parts.push(states.map((s) => STATE_LABEL[s]).join(" or "));
  if (days_since) {
    const { gte, lt } = days_since;
    parts.push(
      gte !== undefined && lt !== undefined
        ? `${gte} to ${lt - 1} days ago`
        : gte !== undefined
          ? `${gte} or more days ago`
          : `fewer than ${lt} days ago`,
    );
  }
  const more = conditionsSummary(rest, l);
  if (more !== "Every cancel") parts.push(more);
  return parts.length ? parts.join(" · ") : "Every customer who cancelled";
}

/** "1, 3 and 5". */
function listDays(d: number[]): string {
  return d.length < 2 ? String(d[0] ?? "") : `${d.slice(0, -1).join(", ")} and ${d.at(-1)}`;
}

/** "1, 3 5" → [1, 3, 5]; anything that is not a number stays, so the save refuses it. */
export function emailDaysOf(text: string): number[] {
  return text
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
}

/** One line: what the customer gets, and for how long. */
export function winbackOfferSummary(o: WinbackOfferRule): string {
  const where = o.show_in_portal ? "In your app and the portal" : "In your app only";
  const days = o.email_days ?? [];
  const email = days.length
    ? ` · Email ${listDays(days)} ${days.length === 1 && days[0] === 1 ? "day" : "days"} after the cancel`
    : "";
  return `Coupon ${o.coupon} · Open ${o.valid_days} days · ${where}${email} · Next offer after ${o.wait_months} ${
    o.wait_months === 1 ? "month" : "months"
  }`;
}
