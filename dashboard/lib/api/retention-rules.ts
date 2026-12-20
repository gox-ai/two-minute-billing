// Typed fetchers for Retention rules (Settings → Retention rules).
// Server-only. Shapes mirror src/api/retention-rule-routes.ts.
import { apiGet, apiWrite } from "@/lib/api";
import type {
  RetentionRule,
  RuleConditions,
  RuleExperiment,
  RuleOffers,
} from "@/lib/retention-rules";

export type { RetentionRule, RuleConditions, RuleOffers };

export function listRetentionRules(biz: string) {
  return apiGet<{ object: "list"; data: RetentionRule[] }>(`/v1/businesses/${biz}/retention_rules`);
}

export function createRetentionRule(
  biz: string,
  body: {
    name: string;
    conditions: RuleConditions;
    offers: RuleOffers;
    enabled: boolean;
    experiment: RuleExperiment | null;
  },
) {
  return apiWrite(`/v1/businesses/${biz}/retention_rules`, body, "POST");
}

export function updateRetentionRule(
  biz: string,
  id: string,
  body: Partial<{
    name: string;
    conditions: RuleConditions;
    offers: RuleOffers;
    enabled: boolean;
    experiment: RuleExperiment | null;
  }>,
) {
  return apiWrite(`/v1/businesses/${biz}/retention_rules/${id}`, body, "PATCH");
}

export function deleteRetentionRule(biz: string, id: string) {
  return apiWrite(`/v1/businesses/${biz}/retention_rules/${id}`, {}, "DELETE");
}

export function reorderRetentionRules(biz: string, ids: string[]) {
  return apiWrite(`/v1/businesses/${biz}/retention_rules/reorder`, { ids }, "POST");
}

/** A link to the real cancel flow of one subscription, as a preview that changes nothing. */
export function previewSession(biz: string, subscription: string) {
  return apiWrite(
    `/v1/businesses/${biz}/retention_rules/preview_session`,
    { subscription },
    "POST",
  );
}

export function previewRetention(biz: string, subscription: string, reasonCode?: string) {
  return apiWrite(
    `/v1/businesses/${biz}/retention_rules/preview`,
    { subscription, ...(reasonCode ? { reason_code: reasonCode } : {}) },
    "POST",
  );
}
