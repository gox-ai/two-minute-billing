// Typed fetchers for Reason Codes (Settings → Reason Codes).
// Server-only — imports the frozen api client. Shapes mirror src/api/reason-code-routes.
import { apiGet, apiWrite } from "@/lib/api";
import type { ReasonCategory } from "@/lib/reason-categories";

interface List<T> {
  object: "list";
  data: T[];
}

export const REASON_CODE_APPLIES_TO = ["subscription_cancellation", "refund"] as const;
export type ReasonCodeAppliesTo = (typeof REASON_CODE_APPLIES_TO)[number];

export const APPLIES_TO_LABEL: Record<ReasonCodeAppliesTo, string> = {
  subscription_cancellation: "Subscription cancellation",
  refund: "Refund",
};

export interface ReasonQuestion {
  key: string;
  label: string;
  kind: "text" | "yes_no";
  required: boolean;
}

export interface ReasonCode {
  object: "reason_code";
  id: string;
  applies_to: ReasonCodeAppliesTo;
  code: string;
  label: string;
  position: number;
  enabled: boolean;
  /** Groups the reason for retention rules and reports; null = none. */
  category: ReasonCategory | null;
  /** Cancellation: the team can pick it; the customer's cancel flow does not offer it. */
  staff_only: boolean;
  /** Cancellation: follow-up questions the customer's cancel flow asks (max 3). */
  questions: ReasonQuestion[];
  created_at: string;
  updated_at: string;
  resource_version: number;
}

export function listReasonCodes(biz: string, appliesTo?: ReasonCodeAppliesTo) {
  const suffix = appliesTo ? `?applies_to=${appliesTo}` : "";
  return apiGet<List<ReasonCode>>(`/v1/businesses/${biz}/reason_codes${suffix}`);
}

/**
 * What a picker should offer: enabled codes in order, or the built-in defaults
 * when the business has defined none. `is_fallback` says which — so the UI can
 * be honest that nothing has been configured yet.
 */
export function listOfferedReasons(biz: string, appliesTo: ReasonCodeAppliesTo) {
  return apiGet<{
    object: "list";
    data: Array<{ code: string; label: string }>;
    is_fallback: boolean;
  }>(`/v1/businesses/${biz}/reason_codes?applies_to=${appliesTo}&offered=true`);
}

export function createReasonCode(
  biz: string,
  body: {
    applies_to: ReasonCodeAppliesTo;
    code: string;
    label: string;
    enabled?: boolean;
    category?: ReasonCategory | null;
  },
) {
  return apiWrite(`/v1/businesses/${biz}/reason_codes`, body, "POST");
}

export function updateReasonCode(
  biz: string,
  id: string,
  body: Partial<{
    label: string;
    position: number;
    enabled: boolean;
    category: ReasonCategory | null;
    staff_only: boolean;
    questions: ReasonQuestion[];
  }>,
) {
  return apiWrite(`/v1/businesses/${biz}/reason_codes/${id}`, body, "PATCH");
}

export function deleteReasonCode(biz: string, id: string) {
  return apiWrite(`/v1/businesses/${biz}/reason_codes/${id}`, {}, "DELETE");
}
