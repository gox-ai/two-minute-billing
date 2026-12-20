/**
 * Win-back offers: a coupon for a customer who cancelled (`in_term`: the plan still runs to its
 * term end) or whose subscription ended (`ended`). Offers are checked in `position` order and
 * the first enabled one whose conditions match is shown. Showing it records a grant: the offer
 * stays open `valid_days`, and the customer gets no other offer for `wait_months`.
 *
 * Claim, in term: undo the cancel and apply the coupon (no charge). Claim, ended: the restart
 * checkout with the coupon on it; the grant is claimed when that checkout completes.
 */
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { withTenant } from "@/platform/db";
import { publicId as newPublicId } from "@/platform/ids";
import { businessWallClock } from "@/platform/clock";
import {
  businesses,
  customers,
  prices,
  products,
  subscriptionItems,
  subscriptions,
  winbackGrants,
  winbackOffers,
} from "@db/schema";
import { emitEvent } from "@/modules/events/emit";
import { buildEventData } from "@/modules/events/registry";
import { notDeleted } from "@/modules/subscriptions/deleted-sql";
import { findCouponByCode, applyCouponToSubscription } from "@/modules/coupons/service";
import { resolveStorefrontConfig } from "@/modules/checkout/storefront-config";
import { resolveOfferedReasons } from "@/modules/reason-codes/service";
import { effectiveEntitlements } from "@/modules/entitlements/service";
import {
  benefitLines,
  couponSummary,
  currentRecurringMinor,
  discountFigures,
  totalPaidMinor,
} from "@/modules/customer-portal/retention";
import { isRetentionCouponCode } from "@/modules/customer-portal/retention-coupon";
import {
  mintRestartSession,
  restartEligibility,
  restartTerm,
} from "@/modules/customer-portal/restart";
import { conditionsSchema, monthsBetween, range, ruleMatches, type RuleSubject } from "./rules";

export class WinbackError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404 | 409 = 400,
  ) {
    super(message);
    this.name = "WinbackError";
  }
}

export const WINBACK_STATES = ["in_term", "ended"] as const;
export type WinbackState = (typeof WINBACK_STATES)[number];
export const MAX_WINBACK_OFFERS = 50;
const DAY_MS = 86_400_000;

/** The rule conditions without `statuses`, plus the win-back state and the days since. */
export const winbackConditionsSchema = conditionsSchema
  .omit({ statuses: true })
  .extend({
    states: z.array(z.enum(WINBACK_STATES)).min(1).optional(),
    /** Days since the cancel (`in_term`) or since the end (`ended`). */
    days_since: range.optional(),
  })
  .strict();
export type WinbackConditions = z.infer<typeof winbackConditionsSchema>;

export const winbackOfferFields = {
  name: z.string().trim().min(1).max(200),
  conditions: winbackConditionsSchema,
  coupon: z.string().trim().min(1).max(100),
  valid_days: z.number().int().min(3).max(90),
  wait_months: z.number().int().min(1).max(36),
  show_in_portal: z.boolean(),
  /** Days after the cancel to email the offer (a sequence, at most 5); null = no email. */
  email_days: z
    .array(z.number().int().min(1).max(90))
    .min(1)
    .max(5)
    .transform((d) => [...new Set(d)].sort((a, b) => a - b))
    .nullable(),
  /** Deprecated: one email day. Same as `email_days: [n]`. */
  email_after_days: z.number().int().min(1).max(90).nullable(),
  enabled: z.boolean(),
};

export type WinbackOfferRow = typeof winbackOffers.$inferSelect;
type GrantRow = typeof winbackGrants.$inferSelect;

export function parseConditions(row: WinbackOfferRow): WinbackConditions | null {
  const c = winbackConditionsSchema.safeParse(row.conditions ?? {});
  return c.success ? c.data : null;
}

export function serializeWinbackOffer(row: WinbackOfferRow) {
  return {
    object: "winback_offer_rule" as const,
    id: row.publicId,
    name: row.name,
    position: row.position,
    enabled: row.enabled,
    conditions: parseConditions(row) ?? {},
    coupon: row.coupon,
    valid_days: row.validDays,
    wait_months: row.waitMonths,
    show_in_portal: row.showInPortal,
    email_days: row.emailDays ?? null,
    /** Deprecated: the first of `email_days`. */
    email_after_days: row.emailDays?.[0] ?? null,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
    resource_version: row.resourceVersion,
  };
}

/** The coupon must exist, be active, and not be a cancel-flow coupon (those are refused at checkout). */
async function checkCoupon(organizationId: string, businessId: string, code: string) {
  const c = await findCouponByCode({ organizationId, businessId, code });
  if (!c || !c.active) throw new WinbackError(`No active coupon with code '${code}'.`);
  if (await isRetentionCouponCode({ organizationId, businessId, code }))
    throw new WinbackError(
      `The cancel flow uses the coupon '${code}'. Select another coupon for this win-back offer.`,
    );
}

export async function listWinbackOffers(organizationId: string, businessId: string) {
  return withTenant(organizationId, (tx) =>
    tx
      .select()
      .from(winbackOffers)
      .where(eq(winbackOffers.businessId, businessId))
      .orderBy(asc(winbackOffers.position), asc(winbackOffers.createdAt)),
  );
}

export async function getWinbackOfferRule(organizationId: string, businessId: string, id: string) {
  const [row] = await withTenant(organizationId, (tx) =>
    tx
      .select()
      .from(winbackOffers)
      .where(and(eq(winbackOffers.businessId, businessId), eq(winbackOffers.publicId, id)))
      .limit(1),
  );
  return row ?? null;
}

export async function createWinbackOffer(input: {
  organizationId: string;
  businessId: string;
  name: string;
  conditions: WinbackConditions;
  coupon: string;
  validDays?: number;
  waitMonths?: number;
  showInPortal?: boolean;
  emailDays?: number[] | null;
  enabled?: boolean;
}) {
  const name = input.name.trim();
  if (!name) throw new WinbackError("Name is required.");
  await checkCoupon(input.organizationId, input.businessId, input.coupon);
  return withTenant(input.organizationId, async (tx) => {
    const [agg] = await tx
      .select({
        n: sql<number>`count(*)::int`,
        max: sql<number>`coalesce(max(${winbackOffers.position}), -1)::int`,
      })
      .from(winbackOffers)
      .where(eq(winbackOffers.businessId, input.businessId));
    if ((agg?.n ?? 0) >= MAX_WINBACK_OFFERS)
      throw new WinbackError(`A business can have at most ${MAX_WINBACK_OFFERS} win-back offers.`);
    const [row] = await tx
      .insert(winbackOffers)
      .values({
        publicId: newPublicId("wbo"),
        organizationId: input.organizationId,
        businessId: input.businessId,
        name,
        position: (agg?.max ?? -1) + 1,
        enabled: input.enabled ?? true,
        conditions: input.conditions,
        coupon: input.coupon,
        validDays: input.validDays ?? 14,
        waitMonths: input.waitMonths ?? 12,
        showInPortal: input.showInPortal ?? true,
        ...(input.emailDays !== undefined ? { emailDays: input.emailDays } : {}),
      })
      .returning();
    return row!;
  });
}

export async function updateWinbackOffer(
  organizationId: string,
  businessId: string,
  id: string,
  patch: {
    name?: string;
    conditions?: WinbackConditions;
    coupon?: string;
    validDays?: number;
    waitMonths?: number;
    showInPortal?: boolean;
    emailDays?: number[] | null;
    enabled?: boolean;
  },
) {
  const set: Partial<typeof winbackOffers.$inferInsert> = { updatedAt: new Date() };
  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (!name) throw new WinbackError("Name is required.");
    set.name = name;
  }
  if (patch.coupon !== undefined) {
    await checkCoupon(organizationId, businessId, patch.coupon);
    set.coupon = patch.coupon;
  }
  if (patch.conditions !== undefined) set.conditions = patch.conditions;
  if (patch.validDays !== undefined) set.validDays = patch.validDays;
  if (patch.waitMonths !== undefined) set.waitMonths = patch.waitMonths;
  if (patch.showInPortal !== undefined) set.showInPortal = patch.showInPortal;
  if (patch.emailDays !== undefined) set.emailDays = patch.emailDays;
  if (patch.enabled !== undefined) set.enabled = patch.enabled;
  const [row] = await withTenant(organizationId, (tx) =>
    tx
      .update(winbackOffers)
      .set(set)
      .where(and(eq(winbackOffers.businessId, businessId), eq(winbackOffers.publicId, id)))
      .returning(),
  );
  return row ?? null;
}

/** Set the order: `ids` lists every offer of the business, first checked first. */
export async function reorderWinbackOffers(
  organizationId: string,
  businessId: string,
  ids: string[],
) {
  return withTenant(organizationId, async (tx) => {
    const rows = await tx
      .select({ id: winbackOffers.id, publicId: winbackOffers.publicId })
      .from(winbackOffers)
      .where(eq(winbackOffers.businessId, businessId));
    const known = new Map(rows.map((r) => [r.publicId, r.id]));
    if (
      ids.length !== rows.length ||
      new Set(ids).size !== ids.length ||
      ids.some((i) => !known.has(i))
    )
      throw new WinbackError("Send every win-back offer id of the business once.");
    for (const [i, pid] of ids.entries())
      await tx
        .update(winbackOffers)
        .set({ position: i, updatedAt: new Date() })
        .where(eq(winbackOffers.id, known.get(pid)!));
    return tx
      .select()
      .from(winbackOffers)
      .where(eq(winbackOffers.businessId, businessId))
      .orderBy(asc(winbackOffers.position));
  });
}

export async function deleteWinbackOffer(
  organizationId: string,
  businessId: string,
  id: string,
): Promise<boolean> {
  const rows = await withTenant(organizationId, (tx) =>
    tx
      .delete(winbackOffers)
      .where(and(eq(winbackOffers.businessId, businessId), eq(winbackOffers.publicId, id)))
      .returning({ id: winbackOffers.id }),
  );
  return rows.length > 0;
}

export interface WinbackCtx {
  organizationId: string;
  businessId: string;
  /** Internal customer id. */
  customerId: string;
}

type Sub = typeof subscriptions.$inferSelect;

/**
 * The subscription an offer is about: none while the customer has a live subscription; else
 * the newest one cancelled at term end (`in_term`), else the newest that ended (`ended`).
 */
async function candidate(
  ctx: WinbackCtx,
): Promise<{ sub: Sub; state: WinbackState; since: Date | null } | null> {
  const subs = await withTenant(ctx.organizationId, (tx) =>
    tx
      .select()
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.businessId, ctx.businessId),
          eq(subscriptions.customerId, ctx.customerId),
          notDeleted(),
        ),
      ),
  );
  const pending = (s: Sub) => s.cancelAtPeriodEnd || s.cancelScheduledAt != null;
  if (subs.some((s) => s.status !== "cancelled" && !pending(s))) return null;
  const inTerm = subs
    .filter((s) => (s.status === "active" || s.status === "in_trial") && s.cancelAtPeriodEnd)
    .sort((a, b) => (b.cancelBookedAt?.getTime() ?? 0) - (a.cancelBookedAt?.getTime() ?? 0))[0];
  if (inTerm) return { sub: inTerm, state: "in_term", since: inTerm.cancelBookedAt };
  if (subs.some((s) => s.status !== "cancelled")) return null;
  const ended = subs
    .filter((s) => s.status === "cancelled")
    .sort((a, b) => (b.canceledAt?.getTime() ?? 0) - (a.canceledAt?.getTime() ?? 0))[0];
  return ended ? { sub: ended, state: "ended", since: ended.canceledAt } : null;
}

async function loadItems(organizationId: string, subId: string) {
  return withTenant(organizationId, (tx) =>
    tx
      .select({ item: subscriptionItems, price: prices, product: products })
      .from(subscriptionItems)
      .innerJoin(prices, eq(prices.id, subscriptionItems.priceId))
      .innerJoin(products, eq(products.id, prices.productId))
      .where(eq(subscriptionItems.subscriptionId, subId)),
  );
}

function addMonths(d: Date, months: number): Date {
  const out = new Date(d);
  out.setUTCMonth(out.getUTCMonth() + months);
  return out;
}

export interface WinbackLookup {
  /** Record the offer as shown (a grant), so its validity starts. False = look only. */
  show: boolean;
  /** Shown in the customer portal: offers with `show_in_portal` off are left out. */
  portal?: boolean;
  /**
   * For the win-back email: an offer whose next email day (counted from the cancel) has
   * come, for a plan in term or ended.
   */
  email?: boolean;
}

/** The win-back email's offer: the grant (recorded now if new) and its view, or null. */
export async function winbackOfferForEmail(ctx: WinbackCtx) {
  const r = await resolve(ctx, { show: true, email: true });
  return r?.grant && r.emailStep
    ? { view: r.view, grant: r.grant, subscription: r.sub, step: r.emailStep }
    : null;
}

/** The offer for this customer now, or null. With `show`, records the grant. */
export async function getWinbackOffer(ctx: WinbackCtx, opts: WinbackLookup) {
  const r = await resolve(ctx, opts);
  return r ? r.view : null;
}

async function resolve(ctx: WinbackCtx, opts: WinbackLookup) {
  const cand = await candidate(ctx);
  if (!cand) return null;
  const { sub, state } = cand;
  const now = await businessWallClock(ctx.businessId);
  const [biz] = await withTenant(ctx.organizationId, (tx) =>
    tx.select().from(businesses).where(eq(businesses.id, ctx.businessId)).limit(1),
  );
  if (!biz) return null;
  const cfg = resolveStorefrontConfig(biz);
  const grants = await withTenant(ctx.organizationId, (tx) =>
    tx
      .select()
      .from(winbackGrants)
      .where(eq(winbackGrants.customerId, ctx.customerId))
      .orderBy(desc(winbackGrants.createdAt))
      .limit(10),
  );
  const rows = await listWinbackOffers(ctx.organizationId, ctx.businessId);
  const items = await loadItems(ctx.organizationId, sub.id);

  let grant: GrantRow | null =
    grants.find(
      (g) =>
        !g.claimedAt &&
        !g.checkoutSession &&
        g.expiresAt > now &&
        g.subscriptionId === sub.id &&
        g.state === state,
    ) ??
    // An ended claim with its checkout still open stays on offer until it expires.
    grants.find(
      (g) => !g.claimedAt && g.expiresAt > now && g.subscriptionId === sub.id && g.state === state,
    ) ??
    null;
  // A plan that ended while its offer was open keeps the offer (and its email sequence).
  if (!grant) {
    const moved = grants.find(
      (g) =>
        !g.claimedAt &&
        !g.checkoutSession &&
        g.expiresAt > now &&
        g.subscriptionId === sub.id &&
        g.state === "in_term" &&
        state === "ended",
    );
    if (moved) {
      // A look-only read (API, preview) records nothing.
      if (opts.show)
        await withTenant(ctx.organizationId, (tx) =>
          tx.update(winbackGrants).set({ state }).where(eq(winbackGrants.id, moved.id)),
        );
      grant = { ...moved, state };
    }
  }
  let row: WinbackOfferRow | null = grant
    ? (rows.find((o) => o.id === grant!.offerId) ?? null)
    : null;

  if (!grant) {
    const hit = await firstMatch(ctx, rows, sub, cand, items, now);
    if (!hit) return null;
    const last = grants[0];
    if (last && now < addMonths(last.createdAt, hit.waitMonths)) return null;
    row = hit;
  }
  if (opts.portal && row && !row.showInPortal) return null;
  let emailStep: { due: number; total: number; index: number } | null = null;
  if (opts.email) {
    const days = row?.emailDays ?? [];
    const cancelled = sub.cancelBookedAt ?? sub.canceledAt;
    if (!days.length || !cancelled) return null;
    const sent = grant?.emailsSent ?? 0;
    const elapsed = now.getTime() - cancelled.getTime();
    // Missed days (the worker was down) send once, never as a burst.
    const due = days.filter((d) => elapsed >= d * DAY_MS).length;
    if (due <= sent) return null;
    emailStep = { due, total: days.length, index: sent };
  }

  // An ended subscription restarts through checkout: it must be able to.
  if (state === "ended") {
    const el = await restartEligibility({
      organizationId: ctx.organizationId,
      subscription: sub,
      config: { ...cfg, allowRestart: true, restartWindowDays: null },
      now,
    });
    if (!el.allowed) return null;
  }

  const couponCode = grant?.coupon ?? row!.coupon;
  const coupon = await findCouponByCode({
    organizationId: ctx.organizationId,
    businessId: ctx.businessId,
    code: couponCode,
  });
  if (!coupon || !coupon.active) return null;

  if (!grant && opts.show) {
    grant = await withTenant(ctx.organizationId, async (tx) => {
      const [g] = await tx
        .insert(winbackGrants)
        .values({
          organizationId: ctx.organizationId,
          businessId: ctx.businessId,
          customerId: ctx.customerId,
          subscriptionId: sub.id,
          offerId: row!.id,
          coupon: couponCode,
          state,
          mrrMinor: sub.mrr != null ? Number(sub.mrr) : null,
          currency: sub.currency,
          expiresAt: new Date(now.getTime() + row!.validDays * DAY_MS),
          createdAt: now,
        })
        .returning();
      await emitEvent(tx, {
        organizationId: ctx.organizationId,
        businessId: ctx.businessId,
        type: "subscription_winback_offer_shown",
        data: buildEventData(
          "subscription_winback_offer_shown",
          { id: sub.publicId, status: sub.status },
          sub.resourceVersion,
          { winback: { offer: row!.publicId, state, expires_at: g!.expiresAt } },
        ),
      });
      return g!;
    });
  }

  // The price the figures start from: the restart's term for an ended plan, else the renewal.
  let priceMinor = currentRecurringMinor({ sub, items });
  if (state === "ended") {
    const term = await restartTerm({
      organizationId: ctx.organizationId,
      businessId: ctx.businessId,
      subscriptionId: sub.id,
      price: cfg.restartPrice,
      now,
    });
    if (
      term &&
      term.interval === sub.billingPeriodUnit &&
      term.interval_count === (sub.billingPeriod ?? 1)
    )
      priceMinor = term.subtotal_minor;
  }
  const plan = items.find((i) => i.product.kind === "plan")?.product;
  const started = sub.startedAt ?? sub.startDate ?? sub.createdAt;
  const endedAt = sub.status === "cancelled" ? sub.canceledAt : null;
  const included = await effectiveEntitlements(ctx.organizationId, sub.id)
    .then(benefitLines)
    .catch(() => [] as string[]);

  const view = {
    object: "winback_offer" as const,
    offer: row?.publicId ?? null,
    state,
    subscription: sub.publicId,
    plan: plan ? (plan.externalName ?? plan.name) : null,
    summary: couponSummary(coupon),
    ...discountFigures(coupon, sub.currency, priceMinor),
    currency: sub.currency,
    interval: sub.billingPeriodUnit,
    interval_count: sub.billingPeriod ?? 1,
    /** Whole months the customer paid for, for the "thanks for N months" line. */
    months_subscribed: started ? monthsBetween(started, endedAt ?? now) : 0,
    /** `in_term`: the day the plan ends. */
    period_end: state === "in_term" ? sub.currentPeriodEnd : null,
    /** `ended`: the day it ended. */
    ended_at: endedAt,
    /** Null until the offer is shown; then the last day it can be claimed. */
    expires_at: grant?.expiresAt ?? null,
    valid_days: row?.validDays ?? null,
    included,
    timezone: biz.timezone ?? null,
  };
  return { view, grant, sub, cfg, coupon: couponCode, now, emailStep };
}

async function firstMatch(
  ctx: WinbackCtx,
  rows: WinbackOfferRow[],
  sub: Sub,
  cand: { state: WinbackState; since: Date | null },
  items: Awaited<ReturnType<typeof loadItems>>,
  now: Date,
): Promise<WinbackOfferRow | null> {
  const enabled = rows.filter((r) => r.enabled);
  if (enabled.length === 0) return null;
  const [cust] = await withTenant(ctx.organizationId, (tx) =>
    tx
      .select({ metadata: customers.metadata })
      .from(customers)
      .where(eq(customers.id, ctx.customerId))
      .limit(1),
  );
  const code = sub.cancelReasonCode ?? null;
  const reasons = code
    ? (await resolveOfferedReasons(ctx.organizationId, ctx.businessId, "subscription_cancellation"))
        .reasons
    : [];
  const reason = code ? reasons.find((r) => r.code === code) : undefined;
  const started = sub.startedAt ?? sub.startDate ?? sub.createdAt;
  const end = sub.status === "cancelled" && sub.canceledAt ? sub.canceledAt : now;
  const subject: RuleSubject = {
    reasonCode: code,
    reasonCategory: reason?.category ?? null,
    status: sub.status,
    monthsSubscribed: started ? monthsBetween(started, end) : 0,
    mrrMinor: sub.mrr != null ? Number(sub.mrr) : null,
    currency: sub.currency,
    planProductIds: items.filter((r) => r.product.kind === "plan").map((r) => r.product.publicId),
    billingPeriodUnit: sub.billingPeriodUnit,
    customerMetadata: (cust?.metadata as Record<string, unknown> | null) ?? null,
    subscriptionMetadata: (sub.metadata as Record<string, unknown> | null) ?? null,
    totalPaidMinor: () => totalPaidMinor(ctx, sub.currency),
  };
  const daysSince = cand.since ? Math.floor((now.getTime() - cand.since.getTime()) / DAY_MS) : 0;
  for (const row of enabled) {
    const c = parseConditions(row);
    if (!c) continue;
    if (c.states && !c.states.includes(cand.state)) continue;
    if (
      c.days_since &&
      !(
        (c.days_since.gte === undefined || daysSince >= c.days_since.gte) &&
        (c.days_since.lt === undefined || daysSince < c.days_since.lt)
      )
    )
      continue;
    const { states: _s, days_since: _d, ...rest } = c;
    if (await ruleMatches(rest, subject)) return row;
  }
  return null;
}

/** Advisory-lock namespace for one customer's win-back claim. */
const CLAIM_LOCK_NS = 7407;

/**
 * Claim the open offer. In term: undo the cancel and apply the coupon; nothing is charged.
 * Ended: the restart checkout with the coupon; the caller sends the customer to its URL.
 */
export async function claimWinbackOffer(
  ctx: WinbackCtx,
  input: { returnUrl?: string; cancelUrl?: string; portal?: boolean },
): Promise<
  | { object: "winback_claim"; state: "in_term"; subscription: string }
  | { object: "winback_claim"; state: "ended"; subscription: string; url: string }
> {
  return withTenant(ctx.organizationId, async (lockTx) => {
    await lockTx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${ctx.customerId}::text, ${CLAIM_LOCK_NS}))`,
    );
    const r = await resolve(ctx, { show: true, portal: input.portal });
    if (!r || !r.grant) throw new WinbackError("This offer is no longer available.", 409);
    const { grant, sub, cfg, now } = r;
    if (r.view.state === "in_term") {
      const { reactivateSubscription } = await import("@/modules/subscriptions/service");
      await reactivateSubscription({
        organizationId: ctx.organizationId,
        businessId: ctx.businessId,
        subscriptionId: sub.id,
        now,
      });
      await applyCouponToSubscription({
        organizationId: ctx.organizationId,
        businessId: ctx.businessId,
        subscriptionId: sub.id,
        code: grant.coupon,
        now,
      });
      await markClaimed(ctx.organizationId, grant.id, now);
      return { object: "winback_claim", state: "in_term", subscription: sub.publicId };
    }
    const ref = await mintRestartSession({
      organizationId: ctx.organizationId,
      businessId: ctx.businessId,
      subscription: sub,
      price: cfg.restartPrice,
      coupons: [grant.coupon],
      ...(input.returnUrl ? { returnUrl: input.returnUrl } : {}),
      ...(input.cancelUrl ? { cancelUrl: input.cancelUrl } : {}),
    });
    await withTenant(ctx.organizationId, (tx) =>
      tx
        .update(winbackGrants)
        .set({ checkoutSession: ref.publicId })
        .where(eq(winbackGrants.id, grant.id)),
    );
    return {
      object: "winback_claim",
      state: "ended",
      subscription: sub.publicId,
      url: ref.url,
    };
  });
}

async function markClaimed(organizationId: string, grantId: string, now: Date) {
  await withTenant(organizationId, async (tx) => {
    const [g] = await tx
      .update(winbackGrants)
      .set({ claimedAt: now })
      .where(and(eq(winbackGrants.id, grantId), isNull(winbackGrants.claimedAt)))
      .returning();
    if (!g) return;
    const [s] = await tx
      .select({
        publicId: subscriptions.publicId,
        status: subscriptions.status,
        resourceVersion: subscriptions.resourceVersion,
      })
      .from(subscriptions)
      .where(eq(subscriptions.id, g.subscriptionId))
      .limit(1);
    const [o] = g.offerId
      ? await tx
          .select({ publicId: winbackOffers.publicId })
          .from(winbackOffers)
          .where(eq(winbackOffers.id, g.offerId))
          .limit(1)
      : [];
    if (!s) return;
    await emitEvent(tx, {
      organizationId,
      businessId: g.businessId,
      type: "subscription_winback_offer_claimed",
      data: buildEventData(
        "subscription_winback_offer_claimed",
        { id: s.publicId, status: s.status },
        s.resourceVersion,
        {
          winback: {
            offer: o?.publicId ?? null,
            state: g.state,
            coupon: g.coupon,
            mrr_minor: g.mrrMinor,
            currency: g.currency,
          },
        },
      ),
    });
  });
}

/** The restart checkout of a claimed offer completed: the claim counts now. */
export async function markWinbackClaimedByCheckout(
  organizationId: string,
  checkoutSessionPublicId: string,
  now: Date,
) {
  const rows = await withTenant(organizationId, (tx) =>
    tx
      .select({ id: winbackGrants.id })
      .from(winbackGrants)
      .where(
        and(
          eq(winbackGrants.checkoutSession, checkoutSessionPublicId),
          isNull(winbackGrants.claimedAt),
        ),
      ),
  );
  for (const r of rows) await markClaimed(organizationId, r.id, now);
}

/** What one customer would get now, without recording anything. For the dashboard. */
export async function previewWinbackOffer(
  organizationId: string,
  businessId: string,
  customerPublicId: string,
) {
  const [c] = await withTenant(organizationId, (tx) =>
    tx
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.businessId, businessId), eq(customers.publicId, customerPublicId)))
      .limit(1),
  );
  if (!c) throw new WinbackError(`No such customer: ${customerPublicId}`, 404);
  return getWinbackOffer({ organizationId, businessId, customerId: c.id }, { show: false });
}

/** The win-back figures for the Retention report, over grants shown in [from, to). */
export async function winbackReport(
  organizationId: string,
  businessId: string,
  from: Date,
  to: Date,
) {
  const rows = await withTenant(organizationId, (tx) =>
    tx
      .select({
        offerId: winbackGrants.offerId,
        state: winbackGrants.state,
        claimedAt: winbackGrants.claimedAt,
        emailedAt: winbackGrants.emailedAt,
        expiresAt: winbackGrants.expiresAt,
        mrrMinor: winbackGrants.mrrMinor,
        currency: winbackGrants.currency,
        subStatus: subscriptions.status,
        cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
      })
      .from(winbackGrants)
      .innerJoin(subscriptions, eq(subscriptions.id, winbackGrants.subscriptionId))
      .where(
        and(
          eq(winbackGrants.businessId, businessId),
          sql`${winbackGrants.createdAt} >= ${from.toISOString()}::timestamptz`,
          sql`${winbackGrants.createdAt} < ${to.toISOString()}::timestamptz`,
        ),
      ),
  );
  const offerIds = [...new Set(rows.map((r) => r.offerId).filter((x): x is string => !!x))];
  const names = offerIds.length
    ? await withTenant(organizationId, (tx) =>
        tx
          .select({
            id: winbackOffers.id,
            name: winbackOffers.name,
            publicId: winbackOffers.publicId,
          })
          .from(winbackOffers)
          .where(inArray(winbackOffers.id, offerIds)),
      )
    : [];
  const byOffer = new Map<
    string,
    {
      offer: string | null;
      name: string;
      shown: number;
      emailed: number;
      claimed: number;
      still_paying: number;
    }
  >();
  const mrr = new Map<string, number>();
  let shown = 0;
  let emailed = 0;
  let claimed = 0;
  for (const r of rows) {
    shown++;
    const n = names.find((x) => x.id === r.offerId);
    const key = r.offerId ?? "deleted";
    const b = byOffer.get(key) ?? {
      offer: n?.publicId ?? null,
      name: n?.name ?? "Deleted offer",
      shown: 0,
      emailed: 0,
      claimed: 0,
      still_paying: 0,
    };
    b.shown++;
    if (r.emailedAt) {
      emailed++;
      b.emailed++;
    }
    if (r.claimedAt) {
      claimed++;
      b.claimed++;
      if (r.subStatus !== "cancelled" && !r.cancelAtPeriodEnd) b.still_paying++;
      if (r.mrrMinor != null) mrr.set(r.currency, (mrr.get(r.currency) ?? 0) + r.mrrMinor);
    }
    byOffer.set(key, b);
  }
  return {
    shown,
    /** Of `shown`: grants that went out by email (the rest were seen in the app or portal). */
    emailed,
    claimed,
    claim_rate: shown > 0 ? claimed / shown : null,
    mrr_won_back: [...mrr.entries()].map(([currency, amount_minor]) => ({
      currency,
      amount_minor,
    })),
    by_offer: [...byOffer.values()].sort((a, b) => b.shown - a.shown),
  };
}
