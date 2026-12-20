/**
 * Reports → Retention: every cancel flow, what it showed, what customers did, what it saved.
 *
 * Save, lost and save rate come from `cancellationSaves`, the same definition the Reports
 * library's Cancellation Saves figure reads, so the two can never disagree. The filters (rule,
 * reason category, who took the offer) narrow the rows AFTER saves are worked out: a cancel
 * revokes a save whatever the filter.
 */
import { sql } from "drizzle-orm";
import { withTenant } from "@/platform/db";
import {
  cancellationSaves,
  SAVE_HOLD_DAYS,
  type RetentionRow,
} from "@/modules/metrics/hosted-page-figures";
import {
  HostedReportError,
  moneyContext,
  pct,
  resolveWindow,
} from "@/modules/metrics/hosted-page-reports";
import { planProductJoin } from "@/modules/metrics/plan-of";
import { resolveOfferedReasons } from "@/modules/reason-codes/service";

/** A test result needs this many customers in each group who saw the offers (or none). */
export const MIN_ARM_SIZE = 30;
/** Two-sided 95%. */
const Z_95 = 1.96;
/** A flow with no offer taken and no cancel within this long is "left without a choice". */
const LEFT_AFTER_MS = 24 * 3_600_000;
const HOLD_MS = SAVE_HOLD_DAYS * 86_400_000;

export interface RetentionReportInput {
  start: string;
  end: string;
  compare?: boolean;
  currency?: string | null;
  /** A plan's public id. */
  plan?: string | null;
  /** A rule's public id, or `default` for the default offers. */
  rule?: string | null;
  /** A reason category (`pricing`, `competitor`, …). */
  category?: string | null;
  by?: "customer" | "staff" | null;
  now?: Date;
}

export type TestVerdict = "not_enough" | "no_clear_difference" | "fewer_cancels" | "more_cancels";

/**
 * Cancel rate of an arm against the control group: a two-proportion z-test. `lift_bps` is the
 * drop in cancel rate (positive = the offers kept customers), in basis points of a share.
 */
export function compareToControl(
  arm: { saw: number; cancelled: number },
  control: { saw: number; cancelled: number },
): { lift_bps: number | null; verdict: TestVerdict } {
  if (arm.saw === 0 || control.saw === 0) return { lift_bps: null, verdict: "not_enough" };
  const p1 = arm.cancelled / arm.saw;
  const p0 = control.cancelled / control.saw;
  const lift = Math.round((p0 - p1) * 10_000);
  if (arm.saw < MIN_ARM_SIZE || control.saw < MIN_ARM_SIZE)
    return { lift_bps: lift, verdict: "not_enough" };
  const pooled = (arm.cancelled + control.cancelled) / (arm.saw + control.saw);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / arm.saw + 1 / control.saw));
  if (se === 0) return { lift_bps: lift, verdict: "no_clear_difference" };
  const z = (p0 - p1) / se;
  if (Math.abs(z) < Z_95) return { lift_bps: lift, verdict: "no_clear_difference" };
  return { lift_bps: lift, verdict: z > 0 ? "fewer_cancels" : "more_cancels" };
}

/** Monday of a `YYYY-MM-DD` day. */
function mondayOf(day: string): string {
  const d = new Date(`${day}T00:00:00.000Z`);
  const back = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - back * 86_400_000).toISOString().slice(0, 10);
}

export async function computeRetentionReport(
  organizationId: string,
  businessId: string,
  input: RetentionReportInput,
) {
  const pre = await withTenant(organizationId, async (tx) => {
    const w = await resolveWindow(tx, businessId, input.start, input.end);
    const money = await moneyContext(tx, businessId, input.currency);
    let planId: string | null = null;
    if (input.plan) {
      const [p] = (await tx.execute(
        sql`select id::text as id from products where business_id = ${businessId}::uuid and public_id = ${input.plan}`,
      )) as unknown as Array<{ id: string }>;
      if (!p) throw new HostedReportError(`No such plan: ${input.plan}`);
      planId = p.id;
    }
    const rules = (await tx.execute(sql`
      select id::text as id, public_id, name, enabled from retention_rules
      where business_id = ${businessId}::uuid order by position, created_at`)) as unknown as Array<{
      id: string;
      public_id: string;
      name: string;
      enabled: boolean;
    }>;
    return { w, money, planId, rules };
  });
  const { w, money, planId, rules } = pre;
  // The business's own cancel reasons, else the built-in ones (the same list the portal offers).
  const { reasons } = await resolveOfferedReasons(
    organizationId,
    businessId,
    "subscription_cancellation",
  );

  let ruleFilter: string | null | undefined; // undefined = no filter; null = default offers
  if (input.rule) {
    if (input.rule === "default") ruleFilter = null;
    else {
      const r = rules.find((x) => x.public_id === input.rule);
      if (!r) throw new HostedReportError(`No such retention rule: ${input.rule}`);
      ruleFilter = r.id;
    }
  }
  const ruleById = new Map(rules.map((r) => [r.id, r]));
  const reasonByCode = new Map(reasons.map((r) => [r.code, r]));
  const categoryOf = (code: string | null) =>
    code ? (reasonByCode.get(code)?.category ?? "other") : null;
  const filtered = ruleFilter !== undefined || !!input.category || !!input.by;

  const planWhere = planId
    ? sql`exists (select 1 from subscriptions sb ${planProductJoin(sql`sb.id`, "pp")}
        where sb.id = ${sql.raw('"retention_events"."subscription_id"')} and pp.id = ${planId}::uuid)`
    : undefined;

  const mrrOf = (r: RetentionRow, v: number | null) =>
    v != null && r.currency ? (money.convert(v, r.currency, r.createdAt) ?? 0) : 0;

  const window = async (start: Date, end: Date) => {
    const s = await cancellationSaves(organizationId, businessId, start, end, planWhere);
    const accepts = s.inWindow.filter((r) => r.kind === "offer_accepted");
    // The taken offer a cancel revoked, if any: it decides who a lost save belongs to.
    const revokedBy = (c: RetentionRow) =>
      accepts.find(
        (a) =>
          a.subscriptionId === c.subscriptionId &&
          a.createdAt <= c.createdAt &&
          c.createdAt.getTime() - a.createdAt.getTime() <= HOLD_MS,
      );
    const keep = (r: RetentionRow) => {
      const src = r.kind === "cancelled" ? (revokedBy(r) ?? r) : r;
      if (ruleFilter !== undefined && (r.ruleId ?? null) !== ruleFilter) return false;
      if (input.category && categoryOf(r.reasonCode) !== input.category) return false;
      if (input.by && (src.kind === "cancelled" ? "customer" : src.actor) !== input.by)
        return false;
      return true;
    };
    const inW = s.inWindow.filter(keep);
    const viewed = s.viewed.filter(keep);
    const saves = s.saves.filter(keep);
    const lost = s.lost.filter(keep);
    const accepted = inW.filter((r) => r.kind === "offer_accepted");
    const cancelled = inW.filter((r) => r.kind === "cancelled");
    // Opened and left: a started flow carries no rule, reason or actor, so no filter applies.
    const choices = s.inWindow.filter((r) => r.kind !== "offers_viewed");
    const left = filtered
      ? null
      : s.started.filter(
          (f) =>
            !choices.some(
              (c) =>
                c.subscriptionId === f.subscriptionId &&
                c.createdAt >= f.createdAt &&
                c.createdAt.getTime() - f.createdAt.getTime() <= LEFT_AFTER_MS,
            ),
        ).length;
    const subs = (rows: RetentionRow[]) => new Set(rows.map((r) => r.subscriptionId)).size;
    const savedMrr = saves.reduce((a, r) => a + mrrOf(r, r.mrrMinor), 0);
    const discountMrr = saves.reduce((a, r) => a + mrrOf(r, r.discountMrrMinor), 0);
    const denom = saves.length + lost.length;
    return {
      inW,
      viewed,
      saves,
      lost,
      accepted,
      cancelled,
      totals: {
        opened: filtered ? null : s.opened,
        gave_reason: subs([...viewed, ...inW].filter((r) => r.reasonCode != null)),
        saw_offers: subs([
          ...viewed.filter((r) => r.offersShown),
          ...accepted,
          ...cancelled.filter((r) => r.offersShown),
        ]),
        accepted: accepted.length,
        saved: saves.length,
        customers_saved: subs(saves),
        lost: lost.length,
        cancelled: cancelled.length,
        left_without_choice: left,
        save_rate_bps: denom > 0 ? Math.round((saves.length * 10_000) / denom) : null,
        saved_mrr_minor: savedMrr,
        discount_mrr_minor: discountMrr,
        net_saved_mrr_minor: savedMrr - discountMrr,
      },
    };
  };

  const cur = await window(w.cur.start, w.cur.end);
  const prev = input.compare ? await window(w.prev.start, w.prev.end) : null;
  const { inW, viewed, saves, lost, accepted, cancelled } = cur;

  // Weekly series (Monday weeks in the business zone).
  const dayFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: w.tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const weekOf = (d: Date) => mondayOf(dayFmt.format(d));
  const weeks = [...new Set(w.buckets.map((b) => mondayOf(b.t.slice(0, 10))))];
  const perWeek = (rows: RetentionRow[]) => {
    const m = new Map<string, number>();
    for (const r of rows) m.set(weekOf(r.createdAt), (m.get(weekOf(r.createdAt)) ?? 0) + 1);
    return weeks.map((k) => m.get(k) ?? 0);
  };
  const savedMrrWeek = new Map<string, number>();
  for (const r of saves)
    savedMrrWeek.set(
      weekOf(r.createdAt),
      (savedMrrWeek.get(weekOf(r.createdAt)) ?? 0) + mrrOf(r, r.mrrMinor),
    );

  const weekAccepted = perWeek(accepted);
  const weekSaved = perWeek(saves);
  const weekCancelled = perWeek(cancelled);

  const t = cur.totals;
  const funnel = [
    { step: "opened", label: "Opened", count: t.opened },
    { step: "gave_reason", label: "Gave a reason", count: t.gave_reason },
    { step: "saw_offers", label: "Saw offers", count: t.saw_offers },
    { step: "accepted", label: "Took an offer", count: t.accepted },
    { step: "saved", label: `Saved after ${SAVE_HOLD_DAYS} days`, count: t.saved },
  ];

  // Reasons, and their categories.
  const reasonRows = [...new Set(inW.map((r) => r.reasonCode))].map((code) => {
    const of = (rows: RetentionRow[]) => rows.filter((r) => r.reasonCode === code);
    const sv = of(saves).length;
    const ls = of(lost).length;
    return {
      reason: code,
      label: code ? (reasonByCode.get(code)?.label ?? code) : null,
      category: categoryOf(code),
      started: of(inW).length,
      accepted: of(accepted).length,
      saved: sv,
      cancelled: of(cancelled).length,
      save_rate_bps: pct(sv, sv + ls),
    };
  });
  reasonRows.sort((a, b) => b.started - a.started);
  const categories = [...new Set(reasonRows.map((r) => r.category))].map((category) => {
    const rows = reasonRows.filter((r) => r.category === category);
    const sum = (k: "started" | "accepted" | "saved" | "cancelled") =>
      rows.reduce((a, r) => a + r[k], 0);
    const ls = lost.filter((r) => categoryOf(r.reasonCode) === category).length;
    return {
      category,
      started: sum("started"),
      accepted: sum("accepted"),
      saved: sum("saved"),
      cancelled: sum("cancelled"),
      save_rate_bps: pct(sum("saved"), sum("saved") + ls),
    };
  });
  categories.sort((a, b) => b.started - a.started);

  // Offers: shown (recorded since 0573), taken, saved.
  const shownTracked = viewed.some((r) => r.offers != null);
  const offerKeys = ["discount", "pause", "downgrade", "contact"];
  const offers = offerKeys
    .map((offer) => {
      const shown = viewed.filter((r) => r.offers?.includes(offer)).length;
      const took = accepted.filter((r) => r.offer === offer);
      const sv = saves.filter((r) => r.offer === offer);
      return {
        offer,
        shown: shownTracked ? shown : null,
        accepted: took.length,
        take_rate_bps: shownTracked ? pct(took.length, shown) : null,
        saved: sv.length,
        saved_mrr_minor: sv.reduce((a, r) => a + mrrOf(r, r.mrrMinor), 0),
        discount_mrr_minor: sv.reduce((a, r) => a + mrrOf(r, r.discountMrrMinor), 0),
      };
    })
    .filter((o) => (o.shown ?? 0) > 0 || o.accepted > 0);

  // Rules.
  const ruleKey = (r: RetentionRow) => r.ruleId ?? "default";
  const rulesOut = [...new Set([...viewed, ...inW].map(ruleKey))]
    .map((key) => {
      const rule = key === "default" ? null : ruleById.get(key);
      const of = (rows: RetentionRow[]) => rows.filter((r) => ruleKey(r) === key);
      const sv = of(saves);
      const ls = of(lost).length;
      return {
        rule: rule?.public_id ?? null,
        name: key === "default" ? null : (rule?.name ?? "Deleted rule"),
        saw: of(viewed).length,
        accepted: of(accepted).length,
        saved: sv.length,
        cancelled: of(cancelled).length,
        save_rate_bps: pct(sv.length, sv.length + ls),
        saved_mrr_minor: sv.reduce((a, r) => a + mrrOf(r, r.mrrMinor), 0),
      };
    })
    .sort((a, b) => b.saw + b.accepted - (a.saw + a.accepted));

  // Rule tests: each arm against the control group.
  const tests = [...new Set(viewed.filter((r) => r.variant && r.ruleId).map((r) => r.ruleId!))].map(
    (ruleId) => {
      const rule = ruleById.get(ruleId);
      const arm = (variant: string) => {
        const of = (rows: RetentionRow[]) =>
          rows.filter((r) => r.ruleId === ruleId && r.variant === variant);
        const saw = of(viewed).length;
        const lostN = of(cancelled).length;
        return {
          variant,
          saw,
          accepted: of(accepted).length,
          cancelled: lostN,
          saved: of(saves).length,
          cancel_rate_bps: pct(lostN, saw),
        };
      };
      const control = arm("control");
      const arms = ["a", "b"]
        .map(arm)
        .filter((a) => a.saw > 0 || a.variant === "a")
        .map((a) => ({ ...a, ...compareToControl(a, control) }));
      return {
        rule: rule?.public_id ?? null,
        name: rule?.name ?? "Deleted rule",
        min_per_group: MIN_ARM_SIZE,
        control,
        arms,
      };
    },
  );

  const competitors = [
    ...new Set(cancelled.map((r) => r.competitor).filter((c): c is string => !!c)),
  ]
    .map((competitor) => ({
      competitor,
      cancelled: cancelled.filter((r) => r.competitor === competitor).length,
    }))
    .sort((a, b) => b.cancelled - a.cancelled || a.competitor.localeCompare(b.competitor));

  const byActor = (["customer", "staff"] as const).map((by) => ({
    by,
    accepted: accepted.filter((r) => r.actor === by).length,
    saved: saves.filter((r) => r.actor === by).length,
    saved_mrr_minor: saves
      .filter((r) => r.actor === by)
      .reduce((a, r) => a + mrrOf(r, r.mrrMinor), 0),
  }));

  return {
    object: "retention_report" as const,
    start: input.start,
    end: input.end,
    previous_start: w.prevDays.start,
    previous_end: w.prevDays.end,
    timezone: w.tz,
    currency: money.reporting,
    missing_rates: [...money.missing].sort(),
    hold_days: SAVE_HOLD_DAYS,
    filters: {
      plan: input.plan ?? null,
      rule: input.rule ?? null,
      category: input.category ?? null,
      by: input.by ?? null,
    },
    options: {
      rules: rules.map((r) => ({ id: r.public_id, name: r.name, enabled: r.enabled })),
      categories: [...new Set(reasons.map((r) => r.category ?? "other"))].sort(),
    },
    /** Shown counts start when the flow began to record them; null before. */
    offers_shown_tracked: shownTracked,
    totals: t,
    previous: prev?.totals ?? null,
    weeks: weeks.map((week, i) => ({
      week,
      accepted: weekAccepted[i]!,
      saved: weekSaved[i]!,
      cancelled: weekCancelled[i]!,
      saved_mrr_minor: savedMrrWeek.get(week) ?? 0,
    })),
    funnel,
    reasons: reasonRows,
    categories,
    offers,
    rules: rulesOut,
    tests,
    competitors,
    by: byActor,
  };
}

export type RetentionReport = Awaited<ReturnType<typeof computeRetentionReport>>;
