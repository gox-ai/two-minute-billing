// Typed fetchers for Reports → Retention. Shapes mirror src/modules/retention/{report,themes,
// activity}.ts. Read-only fetchers are SERVER-ONLY; the themes run is a server action's job.
import { apiGet, apiWrite } from "@/lib/api";

export type RetentionBy = "customer" | "staff";
export type TestVerdict = "not_enough" | "no_clear_difference" | "fewer_cancels" | "more_cancels";

export interface RetentionTotals {
  /** Null when a rule, category or By filter is set. */
  opened: number | null;
  gave_reason: number;
  saw_offers: number;
  accepted: number;
  saved: number;
  customers_saved: number;
  lost: number;
  cancelled: number;
  /** Null when a rule, category or By filter is set. */
  left_without_choice: number | null;
  save_rate_bps: number | null;
  saved_mrr_minor: number;
  discount_mrr_minor: number;
  net_saved_mrr_minor: number;
}

export interface TestArm {
  variant: string;
  saw: number;
  accepted: number;
  cancelled: number;
  saved: number;
  cancel_rate_bps: number | null;
}

export interface RetentionReport {
  object: "retention_report";
  business: string;
  start: string;
  end: string;
  previous_start: string;
  previous_end: string;
  timezone: string;
  currency: string;
  missing_rates: string[];
  hold_days: number;
  filters: {
    plan: string | null;
    rule: string | null;
    category: string | null;
    by: RetentionBy | null;
  };
  options: {
    rules: Array<{ id: string; name: string; enabled: boolean }>;
    categories: string[];
  };
  offers_shown_tracked: boolean;
  totals: RetentionTotals;
  previous: RetentionTotals | null;
  weeks: Array<{
    week: string;
    accepted: number;
    saved: number;
    cancelled: number;
    saved_mrr_minor: number;
  }>;
  funnel: Array<{ step: string; label: string; count: number | null }>;
  reasons: Array<{
    reason: string | null;
    label: string | null;
    category: string | null;
    started: number;
    accepted: number;
    saved: number;
    cancelled: number;
    save_rate_bps: number | null;
  }>;
  categories: Array<{
    category: string | null;
    started: number;
    accepted: number;
    saved: number;
    cancelled: number;
    save_rate_bps: number | null;
  }>;
  offers: Array<{
    offer: string;
    shown: number | null;
    accepted: number;
    take_rate_bps: number | null;
    saved: number;
    saved_mrr_minor: number;
    discount_mrr_minor: number;
  }>;
  rules: Array<{
    rule: string | null;
    name: string | null;
    saw: number;
    accepted: number;
    saved: number;
    cancelled: number;
    save_rate_bps: number | null;
    saved_mrr_minor: number;
  }>;
  tests: Array<{
    rule: string | null;
    name: string;
    min_per_group: number;
    control: TestArm;
    arms: Array<TestArm & { lift_bps: number | null; verdict: TestVerdict }>;
  }>;
  competitors: Array<{ competitor: string; cancelled: number }>;
  by: Array<{ by: RetentionBy; accepted: number; saved: number; saved_mrr_minor: number }>;
}

export interface RetentionReportOpts {
  start: string;
  end: string;
  compare: boolean;
  plan?: string;
  rule?: string;
  category?: string;
  by?: RetentionBy;
}

export function getRetentionReport(biz: string, opts: RetentionReportOpts) {
  const qs = new URLSearchParams({
    start: opts.start,
    end: opts.end,
    compare: String(opts.compare),
  });
  if (opts.plan) qs.set("plan", opts.plan);
  if (opts.rule) qs.set("rule", opts.rule);
  if (opts.category) qs.set("category", opts.category);
  if (opts.by) qs.set("by", opts.by);
  return apiGet<RetentionReport>(`/v1/businesses/${biz}/retention_report?${qs}`);
}

/** One offer taken or cancel in the portal cancel flow (GET /retention_events). */
export interface RetentionActivity {
  kind: "offer_accepted" | "cancelled";
  /** saved, pending (hold not over), lost (cancelled within the hold), or cancelled. */
  outcome: "saved" | "pending" | "lost" | "cancelled";
  offer: string | null;
  offers_shown: boolean;
  by: RetentionBy;
  competitor: string | null;
  reason_code: string | null;
  comment: string | null;
  rule: string | null;
  rule_name: string | null;
  mrr_minor: number | null;
  discount_mrr_minor: number | null;
  currency: string | null;
  subscription: string;
  customer: { id: string; name: string | null; email: string | null };
  created_at: string;
}

export function getRetentionActivity(
  biz: string,
  opts: { start: string; end: string; limit?: number; q?: string; by?: RetentionBy },
) {
  const qs = new URLSearchParams({ start: opts.start, end: opts.end });
  if (opts.limit) qs.set("limit", String(opts.limit));
  if (opts.q) qs.set("q", opts.q);
  if (opts.by) qs.set("by", opts.by);
  return apiGet<{ data: RetentionActivity[]; hold_days: number; has_more: boolean }>(
    `/v1/businesses/${biz}/retention_events?${qs}`,
  );
}

export interface CommentTheme {
  title: string;
  summary: string;
  count: number;
  examples: string[];
}

export type ThemesUnavailable = "unavailable" | "disabled" | "cap_reached";

export interface CommentThemes {
  object: "retention_comment_themes";
  available: boolean;
  unavailable_reason: ThemesUnavailable | null;
  comments_in_range: number;
  max_comments: number;
  run: {
    created_at: string;
    comment_count: number;
    model: string;
    themes: CommentTheme[];
  } | null;
}

export function getCommentThemes(biz: string, opts: { start: string; end: string }) {
  const qs = new URLSearchParams({ start: opts.start, end: opts.end });
  return apiGet<CommentThemes>(`/v1/businesses/${biz}/retention_comment_themes?${qs}`);
}

/** POST: one model call on the organization's assistant allowance. `apiWrite` adds the Idempotency-Key. */
export function runCommentThemes(biz: string, body: { start: string; end: string }) {
  return apiWrite(`/v1/businesses/${biz}/retention_comment_themes`, body, "POST");
}
