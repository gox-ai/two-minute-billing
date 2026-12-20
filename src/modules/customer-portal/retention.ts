/**
 * The portal cancel flow (storefront Phase 3): a reason, then offers, then the cancel.
 *
 * Every offer is a real engine action: a pause (with a resume date), a move to a cheaper plan
 * (scheduled for the term end, or now in a trial), a coupon, or a link to the merchant. Which
 * offers show comes from the first matching retention rule (`src/modules/retention/rules.ts`),
 * else the business defaults (`storefront_config.retention_*`); unset = today's flow (an
 * optional reason, no offers). The cancel itself is never hidden behind an offer.
 */
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { withTenant } from "@/platform/db";
import { formatMoney } from "@/platform/currency";
import { businessWallClock } from "@/platform/clock";
import {
  businesses,
  customers,
  portalSessions,
  payments,
  prices,
  products,
  refunds,
  retentionEvents,
  type CancelAnswer,
  subscriptionItems,
  subscriptions,
} from "@db/schema";
import { emitEvent } from "@/modules/events/emit";
import { effectiveEntitlements, type EffectiveEntitlement } from "@/modules/entitlements/service";
import { buildEventData } from "@/modules/events/registry";
import {
  listRetentionRules,
  assignVariant,
  matchRule,
  monthsBetween,
  type Variant,
  rulesUseReason,
  type RuleSubject,
} from "@/modules/retention/rules";
import { notDeleted } from "@/modules/subscriptions/deleted-sql";
import {
  fixedChargeMinor,
  isMeteredPrice,
  ratableForItem,
  ratableFromSnapshot,
  snapshotPrice,
  type PriceSnapshot,
  type RatablePrice,
} from "@/modules/catalog/pricing";
import { resolveStorefrontConfig } from "@/modules/checkout/storefront-config";
import { resolveOfferedReasons } from "@/modules/reason-codes/service";
import { resolveAnswers, AnswerError } from "@/modules/reason-codes/questions";
import { findCouponByCode, applyCouponToSubscription } from "@/modules/coupons/service";
import {
  listApplicableAddonsForPlan,
  resolveMandatoryAttachedItems,
} from "@/modules/catalog/service";
import { pauseSubscriptionWithOptions } from "@/modules/subscriptions/service";
import { changeSubscription } from "@/modules/subscriptions/proration";
import { listScheduledChanges, scheduleChange } from "@/modules/subscriptions/scheduled-changes";
import { PortalChangeError, type PortalCtx } from "./plan-change";
import { cancelFlowSub, mayCancelHere } from "./actions";

export type RetentionOffer = "pause" | "downgrade" | "discount" | "contact";

const MONTH_MS = 30 * 86_400_000;

async function load(ctx: PortalCtx, subPublicId: string) {
  return withTenant(ctx.organizationId, async (tx) => {
    const [sub] = await tx
      .select()
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.publicId, subPublicId),
          eq(subscriptions.businessId, ctx.businessId),
          eq(subscriptions.customerId, ctx.customerId),
          notDeleted(),
        ),
      )
      .limit(1);
    if (!sub) throw new PortalChangeError(`No such subscription: ${subPublicId}`, 404);
    const [biz] = await tx
      .select()
      .from(businesses)
      .where(eq(businesses.id, ctx.businessId))
      .limit(1);
    const items = await tx
      .select({ item: subscriptionItems, price: prices, product: products })
      .from(subscriptionItems)
      .innerJoin(prices, eq(prices.id, subscriptionItems.priceId))
      .innerJoin(products, eq(products.id, prices.productId))
      .where(eq(subscriptionItems.subscriptionId, sub.id));
    const [tookOffer] = await tx
      .select({ id: retentionEvents.id })
      .from(retentionEvents)
      .where(
        and(
          eq(retentionEvents.customerId, ctx.customerId),
          eq(retentionEvents.kind, "offer_accepted"),
        ),
      )
      .limit(1);
    const [cust] = await tx
      .select({ metadata: customers.metadata })
      .from(customers)
      .where(eq(customers.id, ctx.customerId))
      .limit(1);
    return {
      sub,
      biz: biz!,
      items,
      tookOffer: !!tookOffer,
      customerMetadata: (cust?.metadata as Record<string, unknown> | null) ?? null,
    };
  });
}

type Loaded = Awaited<ReturnType<typeof load>>;

/** The cheaper plan a downgrade offer names, when it is a real option for this subscription. */
async function downgradeTarget(ctx: PortalCtx, l: Loaded, pricePublicId: string | null) {
  if (!pricePublicId) return null;
  const planItem = l.items.find((r) => r.product.kind === "plan");
  if (!planItem || planItem.price.publicId === pricePublicId) return null;
  const [row] = await withTenant(ctx.organizationId, (tx) =>
    tx
      .select({ price: prices, product: products })
      .from(prices)
      .innerJoin(products, eq(products.id, prices.productId))
      .where(
        and(
          eq(prices.businessId, ctx.businessId),
          eq(prices.publicId, pricePublicId),
          eq(prices.active, true),
          eq(prices.type, "recurring"),
          eq(prices.currency, l.sub.currency),
          eq(products.kind, "plan"),
        ),
      )
      .limit(1),
  );
  if (!row || row.price.amountMinor == null) return null;
  // The engine adds the cheaper plan's mandatory add-ons and drops auto-included ones it
  // does not require. Both are named in the change, and the offer's price includes the adds.
  const required = new Set(
    (await listApplicableAddonsForPlan(ctx.organizationId, ctx.businessId, row.product.id))
      .filter((a) => a.applicability === "mandatory")
      .map((a) => a.addon),
  );
  const removes = l.items
    .filter(
      (r) =>
        r.product.kind === "addon" &&
        (r.item.metadata as { auto_included?: string } | null)?.auto_included === "mandatory" &&
        !required.has(r.product.publicId),
    )
    .map((r) => r.item.publicId);
  const mandatory = await withTenant(ctx.organizationId, (tx) =>
    resolveMandatoryAttachedItems(tx, {
      businessId: ctx.businessId,
      planProductIds: [row.product.id],
      currency: l.sub.currency,
      interval: l.sub.billingPeriodUnit,
      intervalCount: l.sub.billingPeriod ?? 1,
      existingProductIds: l.items
        .filter((r) => !removes.includes(r.item.publicId))
        .map((r) => (r.item.id === planItem.item.id ? row.product.id : r.price.productId)),
    }),
  ).then((ms) => ms.filter((m) => !m.chargeOnce));
  // The price is what the first renewal after the switch bills, before tax and discounts:
  // the new plan, every add-on the subscription keeps, and every one the plan brings. Each
  // line is rated the way the renewal rates it. A line we cannot state as one fixed amount
  // on the plan's period (metered, or another period) means the offer is not made.
  const lines: Array<{ snap: PriceSnapshot; ratable: RatablePrice; qty: number; name?: string }> =
    [];
  for (const r of l.items) {
    if (removes.includes(r.item.publicId)) continue;
    if (r.item.id === planItem.item.id) {
      const snap = snapshotPrice(row.price);
      lines.push({ snap, ratable: ratableFromSnapshot(snap, null), qty: r.item.quantity });
      continue;
    }
    const snap = (r.item.priceSnapshot as PriceSnapshot | null) ?? snapshotPrice(r.price);
    if (snap.type !== "recurring") continue; // a one-time charge does not renew
    lines.push({
      snap,
      ratable: ratableForItem(r.item, r.price),
      qty: r.item.quantity,
      name: r.product.externalName ?? r.product.name,
    });
  }
  const broughtNames = await withTenant(ctx.organizationId, (tx) =>
    mandatory.length
      ? tx
          .select({ id: products.id, name: products.name, externalName: products.externalName })
          .from(products)
          .where(
            inArray(
              products.id,
              mandatory.map((m) => m.addonProductId),
            ),
          )
      : Promise.resolve([]),
  );
  for (const m of mandatory) {
    const snap = snapshotPrice(
      m.price,
      m.differentialAmountMinor ?? undefined,
      m.differentialTiers ?? undefined,
    );
    const n = broughtNames.find((b) => b.id === m.addonProductId);
    lines.push({
      snap,
      ratable: ratableFromSnapshot(snap, null),
      qty: m.quantity,
      name: n ? (n.externalName ?? n.name) : undefined,
    });
  }
  const statable = lines.every(
    (x) =>
      !isMeteredPrice(x.snap) &&
      x.snap.interval === row.price.interval &&
      (x.snap.intervalCount ?? 1) === (row.price.intervalCount ?? 1),
  );
  if (!statable) return null;
  const totalMinor = lines.reduce(
    (sum, x) => sum + Number(fixedChargeMinor(x.snap, x.ratable, x.qty)),
    0,
  );
  return {
    planItem,
    ...row,
    totalMinor,
    /** Every add-on the subscription carries after the switch, priced into `totalMinor`. */
    includes: lines.flatMap((x) => (x.name ? [x.name] : [])),
    adds: mandatory.map((m) => ({
      priceId: m.price.publicId,
      quantity: m.quantity,
      autoIncluded: true,
      billingCycles: m.billingCycles,
    })),
    removes,
  };
}

/** "30% off on your next 3 payments", from the coupon itself; 100% off reads as free. */
export function couponSummary(
  c: NonNullable<Awaited<ReturnType<typeof findCouponByCode>>>,
): string {
  if (c.percentOffBps === 10_000) {
    if (c.durationType === "once") return "Your next payment is free";
    if (c.durationType === "repeating" && c.durationInPeriods)
      return c.durationInPeriods === 1
        ? "Your next payment is free"
        : `Your next ${c.durationInPeriods} payments are free`;
  }
  const off =
    c.percentOffBps != null
      ? `${c.percentOffBps / 100}% off`
      : c.amountOffMinor != null && c.currency
        ? `${formatMoney(Number(c.amountOffMinor), c.currency)} off`
        : "A discount";
  const when =
    c.durationType === "forever"
      ? "on every payment"
      : c.durationType === "once"
        ? "on your next payment"
        : c.durationInPeriods
          ? `on your next ${c.durationInPeriods} payments`
          : "";
  return when ? `${off} ${when}` : off;
}

/**
 * What the next renewal bills before tax and discounts, when every line is one fixed amount on
 * the subscription's period; null when a line is metered or on another period.
 */
export function currentRecurringMinor(l: Pick<Loaded, "sub" | "items">): number | null {
  let total = 0;
  for (const r of l.items) {
    const snap = (r.item.priceSnapshot as PriceSnapshot | null) ?? snapshotPrice(r.price);
    if (snap.type !== "recurring") continue;
    if (
      isMeteredPrice(snap) ||
      snap.interval !== l.sub.billingPeriodUnit ||
      (snap.intervalCount ?? 1) !== (l.sub.billingPeriod ?? 1)
    )
      return null;
    total += Number(fixedChargeMinor(snap, ratableForItem(r.item, r.price), r.item.quantity));
  }
  return total > 0 ? total : null;
}

/**
 * The discount as figures for the offer card: today's price, the price with the coupon, how
 * many payments it covers and the total saved. Figures are null when they cannot be stated.
 */
export function discountFigures(
  c: {
    percentOffBps: number | null;
    amountOffMinor: bigint | number | null;
    currency: string | null;
    durationType: string;
    durationInPeriods: number | null;
  },
  currency: string,
  priceMinor: number | null,
) {
  const payments =
    c.durationType === "once"
      ? 1
      : c.durationType === "repeating"
        ? (c.durationInPeriods ?? null)
        : null;
  const amountOff =
    c.amountOffMinor != null && c.currency === currency ? Number(c.amountOffMinor) : null;
  const discounted =
    priceMinor == null
      ? null
      : c.percentOffBps != null
        ? priceMinor - Math.round((priceMinor * c.percentOffBps) / 10_000)
        : amountOff != null
          ? Math.max(0, priceMinor - amountOff)
          : null;
  return {
    percent_off: c.percentOffBps != null ? c.percentOffBps / 100 : null,
    amount_off_minor: amountOff,
    /** Payments the discount covers; null = every payment (`forever`). */
    payments,
    free: discounted === 0 || c.percentOffBps === 10_000,
    price_minor: priceMinor,
    discounted_minor: discounted,
    saving_minor:
      priceMinor != null && discounted != null && payments != null
        ? (priceMinor - discounted) * payments
        : null,
  };
}

/** The offers one cancel can get: a rule's, or the business defaults. */
interface OfferSet {
  ruleId: string | null;
  rulePublicId: string | null;
  /** The rule experiment arm this subscription sees; null = no test. */
  variant: Variant | null;
  pause: { months: number | null; customerChooses: boolean } | null;
  downgradePrice: string | null;
  coupon: string | null;
  contactUrl: string | null;
}

/** Net paid by the customer in one currency: succeeded payments less succeeded refunds. */
export async function totalPaidMinor(ctx: PortalCtx, currency: string): Promise<number> {
  return withTenant(ctx.organizationId, async (tx) => {
    const [paid] = await tx
      .select({ v: sql<string>`coalesce(sum(${payments.amountMinor}), 0)` })
      .from(payments)
      .where(
        and(
          eq(payments.customerId, ctx.customerId),
          eq(payments.currency, currency),
          eq(payments.status, "succeeded"),
        ),
      );
    const [back] = await tx
      .select({ v: sql<string>`coalesce(sum(${refunds.amountMinor}), 0)` })
      .from(refunds)
      .innerJoin(payments, eq(payments.id, refunds.paymentId))
      .where(
        and(
          eq(payments.customerId, ctx.customerId),
          eq(refunds.currency, currency),
          eq(refunds.status, "succeeded"),
        ),
      );
    return Number(paid?.v ?? 0) - Number(back?.v ?? 0);
  });
}

/**
 * `staff`: an operator asks on the customer's behalf, so the portal's cancel switch does not
 * apply. `session`: the merchant app's override on the portal session (0571).
 */
export interface FlowOpts {
  staff?: boolean;
  session?: SessionRetention | null;
  /** The subscription the session's cancel-flow link names (`cancelFlowSub`). */
  linkSub?: string | null;
}
export type SessionRetention = { skip_offers?: boolean; coupon?: string; note?: string };

/** The override a portal session carries, if any. */
export async function sessionRetention(
  organizationId: string,
  sessionPublicId: string,
): Promise<SessionRetention | null> {
  const [row] = await withTenant(organizationId, (tx) =>
    tx
      .select({ retention: portalSessions.retention })
      .from(portalSessions)
      .where(eq(portalSessions.publicId, sessionPublicId))
      .limit(1),
  );
  return (row?.retention as SessionRetention | null) ?? null;
}

/** The session's override and the subscription its cancel-flow link names, in one read. */
export async function sessionCancelGrant(
  organizationId: string,
  sessionPublicId: string,
): Promise<{ session: SessionRetention | null; linkSub: string | null }> {
  const [row] = await withTenant(organizationId, (tx) =>
    tx
      .select({ retention: portalSessions.retention, forwardUrl: portalSessions.forwardUrl })
      .from(portalSessions)
      .where(eq(portalSessions.publicId, sessionPublicId))
      .limit(1),
  );
  return {
    session: (row?.retention as SessionRetention | null) ?? null,
    linkSub: cancelFlowSub(row?.forwardUrl),
  };
}

async function resolveFlow(
  ctx: PortalCtx,
  subPublicId: string,
  reasonCode?: string,
  opts: FlowOpts = {},
) {
  const l = await load(ctx, subPublicId);
  const cfg = resolveStorefrontConfig(l.biz);
  if (!opts.staff && !mayCancelHere(cfg, subPublicId, opts.linkSub ?? null))
    throw new PortalChangeError(
      "This account does not offer cancellation here. Contact us to cancel.",
      403,
    );
  const rules = await listRetentionRules(ctx.organizationId, ctx.businessId);
  const usesReason = rulesUseReason(rules);
  // A rule that offers by reason needs the question, so "off" asks it as optional.
  const reasonMode = cfg.cancelReason === "off" && usesReason ? "optional" : cfg.cancelReason;
  const reasons =
    reasonMode === "off"
      ? []
      : (
          await resolveOfferedReasons(
            ctx.organizationId,
            ctx.businessId,
            "subscription_cancellation",
            // The team's cancel dialog may pick a staff-only reason; the customer's may not.
            opts.staff ? "staff" : "customer",
          )
        ).reasons;
  const reason = reasonCode ? reasons.find((r) => r.code === reasonCode) : undefined;
  const now = await businessWallClock(ctx.businessId);
  const started = l.sub.startedAt ?? l.sub.startDate ?? l.sub.createdAt;
  const subject: RuleSubject = {
    reasonCode: reason?.code ?? null,
    reasonCategory: reason?.category ?? null,
    status: l.sub.status,
    monthsSubscribed: started ? monthsBetween(started, now) : 0,
    mrrMinor: l.sub.mrr != null ? Number(l.sub.mrr) : null,
    currency: l.sub.currency,
    planProductIds: l.items.filter((r) => r.product.kind === "plan").map((r) => r.product.publicId),
    billingPeriodUnit: l.sub.billingPeriodUnit,
    customerMetadata: l.customerMetadata,
    subscriptionMetadata: (l.sub.metadata as Record<string, unknown> | null) ?? null,
    totalPaidMinor: () => totalPaidMinor(ctx, l.sub.currency),
  };
  const hit = await matchRule(rules, subject);
  // A rule under test: the subscription's arm decides which offers it sees.
  const arm = hit ? assignVariant(l.sub.id, hit.row.id, hit.offers, hit.experiment) : null;
  const o = arm?.offers ?? {};
  const set: OfferSet = hit
    ? {
        ruleId: hit.row.id,
        rulePublicId: hit.row.publicId,
        variant: arm?.variant ?? null,
        pause: o.pause
          ? { months: o.pause.months, customerChooses: o.pause.customer_chooses }
          : null,
        downgradePrice: o.downgrade?.price ?? null,
        coupon: o.discount?.coupon ?? null,
        contactUrl: o.contact?.url ?? null,
      }
    : {
        ruleId: null,
        rulePublicId: null,
        variant: null,
        pause: cfg.retentionPause
          ? { months: cfg.retentionPauseMonths, customerChooses: cfg.retentionPauseChoice }
          : null,
        downgradePrice: cfg.retentionDowngradePrice,
        coupon: cfg.retentionCoupon,
        contactUrl: cfg.retentionContactUrl,
      };
  // The merchant app chose the discount for this session.
  if (opts.session?.coupon) set.coupon = opts.session.coupon;
  return {
    l,
    cfg,
    set,
    reasons,
    reasonMode,
    usesReason,
    now,
    opts,
    monthsSubscribed: subject.monthsSubscribed,
  };
}

/**
 * The flow for one subscription. With `reasonCode` the offers are the ones for that reason;
 * `reason_first` tells the page to ask the reason before it shows offers.
 */
export async function getCancelFlow(
  ctx: PortalCtx,
  subPublicId: string,
  reasonCode?: string,
  opts: FlowOpts = {},
) {
  const r = await resolveFlow(ctx, subPublicId, reasonCode, opts);
  return { ...(await buildFlow(ctx, r)), _set: r.set };
}

async function buildFlow(ctx: PortalCtx, r: Awaited<ReturnType<typeof resolveFlow>>) {
  const { l, cfg, set, reasons, reasonMode, usesReason, opts } = r;
  const canOffer =
    l.sub.status !== "cancelled" &&
    !l.sub.cancelAtPeriodEnd &&
    !(cfg.retentionOfferOnce && l.tookOffer) &&
    !opts.session?.skip_offers;
  const offers: Array<Record<string, unknown>> = [];
  const currentPrice = canOffer ? currentRecurringMinor(l) : null;
  if (canOffer && set.pause && l.sub.status === "active") {
    offers.push({
      offer: "pause",
      months: set.pause.months,
      customer_chooses: set.pause.customerChooses && set.pause.months != null,
    });
  }
  // A plan change already scheduled (a downgrade taken earlier) is not offered again.
  const changeScheduled = (await listScheduledChanges(ctx.organizationId, l.sub.id)).some(
    (c) => c.type === "change" && c.status === "scheduled",
  );
  const target =
    canOffer && !changeScheduled ? await downgradeTarget(ctx, l, set.downgradePrice) : null;
  if (target) {
    offers.push({
      offer: "downgrade",
      plan: target.product.externalName ?? target.product.name,
      // The plan plus the mandatory add-ons it brings: what the customer will pay.
      amount_minor: target.totalMinor,
      /** Today's price on the same basis, to state the difference; null when unknown. */
      current_minor: currentPrice,
      includes: target.includes,
      interval: target.price.interval,
      interval_count: target.price.intervalCount,
      starts: l.sub.status === "in_trial" || !l.sub.currentPeriodEnd ? "now" : "end_of_term",
      starts_at: l.sub.status === "in_trial" ? null : l.sub.currentPeriodEnd,
    });
  }
  if (canOffer && set.coupon) {
    const c = await findCouponByCode({
      organizationId: ctx.organizationId,
      businessId: ctx.businessId,
      code: set.coupon,
    });
    if (c && c.active)
      offers.push({
        offer: "discount",
        summary: couponSummary(c),
        ...discountFigures(c, l.sub.currency, currentPrice),
        starts_at: l.sub.status === "in_trial" ? null : l.sub.currentPeriodEnd,
      });
  }
  if (canOffer && set.contactUrl) {
    offers.push({ offer: "contact", url: set.contactUrl });
  }
  const lostBenefits =
    cfg.cancelShowLostBenefits && l.sub.status !== "cancelled"
      ? benefitLines(await effectiveEntitlements(ctx.organizationId, l.sub.id))
      : [];
  return {
    object: "portal_cancel_flow" as const,
    /** What the customer loses, from the plan's features (`cancel_show_lost_benefits`). */
    lost_benefits: lostBenefits,
    currency: l.sub.currency,
    /** Whole months since the subscription started, for the "thanks for N months" line. */
    months_subscribed: r.monthsSubscribed,
    /** The subscription's billing period, so the page says "a month" or "a year". */
    interval: l.sub.billingPeriodUnit,
    interval_count: l.sub.billingPeriod ?? 1,
    /** The business's today: a pause taken now resumes this many months later. */
    today: r.now,
    /** Dates on the page show in the business timezone. */
    timezone: l.biz.timezone ?? null,
    /** One line from the business's app for this session (`retention.note`). */
    note: opts.session?.note ?? null,
    reason: reasonMode,
    reasons: reasons.map((x) => ({
      code: x.code,
      label: x.label,
      category: x.category,
      /** Follow-up questions to ask once the customer picks this reason. */
      questions: x.questions,
    })),
    /** After a competitor reason, ask which product: these names, plus Other. */
    competitors: cfg.cancelCompetitors,
    /** The business's own titles for the steps; null = the built-in text. */
    copy: {
      reason_title: cfg.cancelCopy.reasonTitle,
      offers_title: cfg.cancelCopy.offersTitle,
      confirm_title: cfg.cancelCopy.confirmTitle,
    },
    // Offers depend on the reason: ask it first, then load the offers for it.
    reason_first: usesReason && reasonMode !== "off" && reasons.length > 0,
    offers,
    rule: set.rulePublicId,
    // A paused subscription ends now (it has no term end); the cancel route does the same.
    timing: l.sub.status === "paused" ? ("immediately" as const) : cfg.cancelTiming,
    period_end: l.sub.currentPeriodEnd,
    status: l.sub.status,
    // "You can undo this until then" is true only when the business lets customers undo.
    can_undo:
      cfg.allowReactivate && cfg.cancelTiming === "end_of_term" && l.sub.status !== "paused",
  };
}

/** The flow as the page receives it (no internal offer details). */
export function publicCancelFlow(flow: Awaited<ReturnType<typeof getCancelFlow>>) {
  const { _set: _, ...rest } = flow;
  return rest;
}

/**
 * The CURRENT pause came from its customer's pause offer, so they may resume it. Read from
 * the pause itself: an offer taken once must not unlock a later pause the business set.
 */
export async function pausedByOffer(
  organizationId: string,
  subscriptionId: string,
): Promise<boolean> {
  const [row] = await withTenant(organizationId, (tx) =>
    tx
      .select({ status: subscriptions.status, pauseSource: subscriptions.pauseSource })
      .from(subscriptions)
      .where(eq(subscriptions.id, subscriptionId))
      .limit(1),
  );
  return row?.status === "paused" && row.pauseSource === "retention_offer";
}

async function record(
  ctx: PortalCtx,
  sub: {
    id: string;
    publicId: string;
    mrr: bigint | null;
    currency: string;
    status: string;
    resourceVersion: number;
  },
  event: {
    kind: "flow_started" | "offers_viewed" | "offer_accepted" | "cancelled";
    offer?: RetentionOffer;
    reasonCode?: string;
    offersShown?: boolean;
    ruleId?: string | null;
    rulePublicId?: string | null;
    comment?: string;
    discountMrrMinor?: number | null;
    /** Who took the offer: the customer in the portal, or staff for them. */
    by?: "customer" | "staff";
    variant?: Variant | null;
    competitor?: string | null;
    /** `offers_viewed`: the offer kinds shown. */
    offers?: string[];
    /** `cancelled`: the follow-up answers. */
    answers?: CancelAnswer[];
  },
) {
  await withTenant(ctx.organizationId, async (tx) => {
    await tx.insert(retentionEvents).values({
      organizationId: ctx.organizationId,
      businessId: ctx.businessId,
      customerId: ctx.customerId,
      subscriptionId: sub.id,
      kind: event.kind,
      offer: event.offer ?? null,
      reasonCode: event.reasonCode ?? null,
      offersShown: event.offersShown ?? false,
      ruleId: event.ruleId ?? null,
      comment: event.comment ?? null,
      mrrMinor: sub.mrr != null ? Number(sub.mrr) : null,
      discountMrrMinor: event.discountMrrMinor ?? null,
      currency: sub.currency,
      variant: event.variant ?? null,
      competitor: event.competitor ?? null,
      actor: event.by ?? "customer",
      offers: event.offers ?? null,
      answers: event.answers ?? null,
    });
    if (event.kind === "offer_accepted")
      await emitEvent(tx, {
        organizationId: ctx.organizationId,
        businessId: ctx.businessId,
        type: "subscription_retention_offer_accepted",
        data: buildEventData(
          "subscription_retention_offer_accepted",
          { id: sub.publicId, status: sub.status },
          sub.resourceVersion,
          {
            retention: {
              offer: event.offer,
              reason_code: event.reasonCode ?? null,
              rule: event.rulePublicId ?? null,
              mrr_minor: sub.mrr != null ? Number(sub.mrr) : null,
              currency: sub.currency,
              by: event.by ?? "customer",
            },
          },
        ),
      });
  });
}

const FLOW_START_DEDUPE_MS = 30 * 60_000;

/**
 * The product a customer leaves for: a name from the business's list as the business wrote it,
 * else the customer's own words (typed when there is no list, or after "Other"); null for none.
 */
function competitorOf(cfg: { cancelCompetitors: string[] }, raw?: string): string | null {
  const v = raw?.trim().replace(/\s+/g, " ").slice(0, 60);
  if (!v || v.toLowerCase() === "other") return null;
  return cfg.cancelCompetitors.find((c) => c.toLowerCase() === v.toLowerCase()) ?? v;
}

/**
 * The customer saw the offers the flow resolved for them (the experiment's base). One per
 * subscription per half hour; the arm is fixed per subscription, so a repeat adds nothing.
 */
export async function recordOffersViewed(
  ctx: PortalCtx,
  subPublicId: string,
  flow: Awaited<ReturnType<typeof getCancelFlow>>,
  reasonCode?: string,
) {
  const l = await load(ctx, subPublicId);
  const since = new Date(Date.now() - FLOW_START_DEDUPE_MS);
  const [recent] = await withTenant(ctx.organizationId, (tx) =>
    tx
      .select({ id: retentionEvents.id })
      .from(retentionEvents)
      .where(
        and(
          eq(retentionEvents.subscriptionId, l.sub.id),
          eq(retentionEvents.kind, "offers_viewed"),
          gte(retentionEvents.createdAt, since),
        ),
      )
      .limit(1),
  );
  if (recent) return;
  await record(ctx, l.sub, {
    kind: "offers_viewed",
    ...(reasonCode ? { reasonCode } : {}),
    offersShown: flow.offers.length > 0,
    ruleId: flow._set.ruleId,
    variant: flow._set.variant,
    offers: [...new Set(flow.offers.map((o) => String(o.offer)))],
  });
}

/** The customer opened the cancel flow; one per subscription per half hour (the funnel's top). */
export async function recordFlowStarted(ctx: PortalCtx, subPublicId: string) {
  const l = await load(ctx, subPublicId);
  const since = new Date(Date.now() - FLOW_START_DEDUPE_MS);
  const [recent] = await withTenant(ctx.organizationId, (tx) =>
    tx
      .select({ id: retentionEvents.id })
      .from(retentionEvents)
      .where(
        and(
          eq(retentionEvents.subscriptionId, l.sub.id),
          eq(retentionEvents.kind, "flow_started"),
          gte(retentionEvents.createdAt, since),
        ),
      )
      .limit(1),
  );
  if (!recent) await record(ctx, l.sub, { kind: "flow_started" });
}

/** What a coupon takes off the subscription's MRR each month while it lasts (an estimate). */
function discountMrr(
  c: NonNullable<Awaited<ReturnType<typeof findCouponByCode>>>,
  sub: {
    mrr: bigint | null;
    currency: string;
    billingPeriodUnit: string | null;
    billingPeriod: number | null;
  },
): number | null {
  const mrr = sub.mrr != null ? Number(sub.mrr) : null;
  if (mrr == null) return null;
  if (c.percentOffBps != null) return Math.round((mrr * c.percentOffBps) / 10_000);
  if (c.amountOffMinor != null && c.currency === sub.currency) {
    const n = sub.billingPeriod ?? 1;
    const months =
      sub.billingPeriodUnit === "year"
        ? 12 * n
        : sub.billingPeriodUnit === "week"
          ? (12 / 52) * n
          : sub.billingPeriodUnit === "day"
            ? (12 / 365) * n
            : n;
    return Math.min(mrr, Math.round(Number(c.amountOffMinor) / months));
  }
  return null;
}

/** Advisory-lock namespace for one customer's offer acceptance. */
const OFFER_LOCK_NS = 7406;

/**
 * Take an offer from the cancel flow. Refuses an offer the flow did not make.
 *
 * The check, the action and the record run under one per-customer lock, so parallel
 * requests cannot each take an offer when the business allows one.
 */
export async function acceptRetentionOffer(
  ctx: PortalCtx,
  subPublicId: string,
  input: { offer: RetentionOffer; months?: number; reasonCode?: string; competitor?: string },
  opts: FlowOpts = {},
) {
  return withTenant(ctx.organizationId, async (lockTx) => {
    await lockTx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${ctx.customerId}::text, ${OFFER_LOCK_NS}))`,
    );
    return acceptRetentionOfferLocked(ctx, subPublicId, input, opts);
  });
}

async function acceptRetentionOfferLocked(
  ctx: PortalCtx,
  subPublicId: string,
  input: { offer: RetentionOffer; months?: number; reasonCode?: string; competitor?: string },
  opts: FlowOpts,
) {
  // The offers for the reason the customer gave: a rule may make a different set per reason.
  const r = await resolveFlow(ctx, subPublicId, input.reasonCode, opts);
  const flow = await buildFlow(ctx, r);
  const made = flow.offers.find((o) => o.offer === input.offer);
  if (!made) throw new PortalChangeError("This offer is not available. Reload the page.", 409);
  const { l, set, now } = r;
  let result: Record<string, unknown> = {};
  let discountMrrMinor: number | null = null;

  if (input.offer === "pause") {
    const max = set.pause?.months ?? null;
    let months = max;
    if (max != null && set.pause?.customerChooses && input.months !== undefined) {
      if (!Number.isInteger(input.months) || input.months < 1 || input.months > max)
        throw new PortalChangeError(`Select a pause from 1 to ${max} months.`);
      months = input.months;
    }
    const r = await pauseSubscriptionWithOptions({
      organizationId: ctx.organizationId,
      businessId: ctx.businessId,
      subscriptionId: l.sub.id,
      now,
      source: "retention_offer",
      ...(months != null ? { resumeDate: new Date(now.getTime() + months * MONTH_MS) } : {}),
    });
    result = { status: r.subscription.status, resume_scheduled_at: r.resumeScheduledAt };
  } else if (input.offer === "downgrade") {
    const target = await downgradeTarget(ctx, l, set.downgradePrice);
    if (!target) throw new PortalChangeError("This offer is not available. Reload the page.", 409);
    const change = [{ itemId: target.planItem.item.publicId, newPriceId: target.price.publicId }];
    if (l.sub.status === "in_trial" || !l.sub.currentPeriodEnd) {
      await changeSubscription({
        organizationId: ctx.organizationId,
        businessId: ctx.businessId,
        subscriptionId: l.sub.id,
        now,
        changes: change,
        adds: target.adds,
        removes: target.removes,
        refuseUnrequestedItems: true,
      });
      result = { starts: "now" };
    } else {
      const row = await scheduleChange({
        organizationId: ctx.organizationId,
        businessId: ctx.businessId,
        subscriptionId: l.sub.id,
        type: "change",
        effectiveAt: l.sub.currentPeriodEnd,
        changes: change,
        adds: target.adds,
        removes: target.removes,
      });
      result = {
        starts: "end_of_term",
        scheduled_change: row.publicId,
        effective_at: row.effectiveAt,
      };
    }
  } else if (input.offer === "discount") {
    await applyCouponToSubscription({
      organizationId: ctx.organizationId,
      businessId: ctx.businessId,
      subscriptionId: l.sub.id,
      code: set.coupon!,
      now,
    });
    const c = await findCouponByCode({
      organizationId: ctx.organizationId,
      businessId: ctx.businessId,
      code: set.coupon!,
    });
    discountMrrMinor = c ? discountMrr(c, l.sub) : null;
    // The description only: the code itself would let the customer apply it again later.
    result = { summary: (made as { summary?: string }).summary ?? null };
  } else {
    result = { url: set.contactUrl };
  }

  await record(ctx, l.sub, {
    kind: "offer_accepted",
    offer: input.offer,
    ...(input.reasonCode ? { reasonCode: input.reasonCode } : {}),
    ruleId: set.ruleId,
    rulePublicId: set.rulePublicId,
    discountMrrMinor,
    by: opts.staff ? "staff" : "customer",
    variant: set.variant,
    competitor: competitorOf(r.cfg, input.competitor),
  });
  return { object: "portal_retention_offer" as const, offer: input.offer, ...result };
}

/** A cancellation from the flow, for the saves report. Called after the cancel succeeded. */
export async function recordPortalCancellation(
  ctx: PortalCtx,
  subPublicId: string,
  input: {
    reasonCode?: string;
    offersShown: boolean;
    comment?: string;
    competitor?: string;
    /** Already checked by `resolveCancelAnswers`. */
    answers?: CancelAnswer[];
  },
) {
  // The rule the flow matched for this reason, so the report can say which rule lost it.
  // The cancel route checked the gate already; this read only attributes the rule.
  const r = await resolveFlow(ctx, subPublicId, input.reasonCode, { linkSub: subPublicId }).catch(
    () => null,
  );
  const l = r?.l ?? (await load(ctx, subPublicId));
  await record(ctx, l.sub, {
    kind: "cancelled",
    ...(input.reasonCode ? { reasonCode: input.reasonCode } : {}),
    offersShown: input.offersShown,
    ruleId: r?.set.ruleId ?? null,
    variant: r?.set.variant ?? null,
    competitor: r ? competitorOf(r.cfg, input.competitor) : null,
    ...(input.comment ? { comment: input.comment } : {}),
    ...(input.answers && input.answers.length > 0 ? { answers: input.answers } : {}),
  });
}

/**
 * The customer's follow-up answers checked against the CURRENT questions of the reason they
 * chose. Throws `PortalChangeError` (400) when a required answer is missing or a yes/no is
 * neither. Run before the cancel so a bad form does not cancel.
 */
export async function resolveCancelAnswers(
  ctx: PortalCtx,
  reasonCode: string | undefined,
  raw: Record<string, string> | undefined,
): Promise<CancelAnswer[]> {
  if (!reasonCode) return [];
  const { reasons } = await resolveOfferedReasons(
    ctx.organizationId,
    ctx.businessId,
    "subscription_cancellation",
    "customer",
  );
  const questions = reasons.find((x) => x.code === reasonCode)?.questions ?? [];
  try {
    return resolveAnswers(questions, raw);
  } catch (e) {
    if (e instanceof AnswerError) throw new PortalChangeError(e.message, 400);
    throw e;
  }
}

/**
 * What a customer would see if they started to cancel now with `reasonCode`: the rule that
 * matches and its offers. For the settings page's "Test a subscription"; records nothing.
 */
export async function previewCancelFlow(
  organizationId: string,
  businessId: string,
  subPublicId: string,
  reasonCode?: string,
) {
  const [row] = await withTenant(organizationId, (tx) =>
    tx
      .select({ customerId: subscriptions.customerId })
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.publicId, subPublicId),
          eq(subscriptions.businessId, businessId),
          notDeleted(),
        ),
      )
      .limit(1),
  );
  if (!row) throw new PortalChangeError(`No such subscription: ${subPublicId}`, 404);
  const flow = await getCancelFlow(
    { organizationId, businessId, customerId: row.customerId },
    subPublicId,
    reasonCode,
    // The preview shows the flow as a cancel-flow link would: it works in either setting.
    { linkSub: subPublicId },
  );
  return { ...publicCancelFlow(flow), object: "retention_preview" as const };
}

/** "Unlimited projects", "10 seats", "Priority support": one line per feature the plan grants. */
export function benefitLines(ents: EffectiveEntitlement[]): string[] {
  const out: string[] = [];
  for (const e of ents) {
    if (e.type === "switch") {
      if (e.value === "true") out.push(e.feature_name);
      continue;
    }
    if (e.value === "unlimited") out.push(`Unlimited ${e.feature_name.toLowerCase()}`);
    else if (Number(e.value) > 0)
      out.push(
        `${e.feature_name}: ${Number(e.value).toLocaleString("en-US")}${e.unit ? ` ${e.unit}` : ""}`,
      );
  }
  return out.slice(0, 8);
}

async function staffCtx(organizationId: string, businessId: string, subPublicId: string) {
  const [row] = await withTenant(organizationId, (tx) =>
    tx
      .select({ customerId: subscriptions.customerId })
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.publicId, subPublicId),
          eq(subscriptions.businessId, businessId),
          notDeleted(),
        ),
      )
      .limit(1),
  );
  if (!row) throw new PortalChangeError(`No such subscription: ${subPublicId}`, 404);
  return { organizationId, businessId, customerId: row.customerId };
}

/** The offers the rules give this subscription for `reasonCode`: the staff cancel dialog. */
export async function staffRetentionOffers(
  organizationId: string,
  businessId: string,
  subPublicId: string,
  reasonCode?: string,
) {
  const ctx = await staffCtx(organizationId, businessId, subPublicId);
  const flow = await getCancelFlow(ctx, subPublicId, reasonCode, { staff: true });
  return {
    object: "retention_offers" as const,
    rule: flow.rule,
    currency: flow.currency,
    offers: flow.offers,
  };
}

/** Staff take an offer for the customer instead of cancelling (same checks as the portal). */
export async function staffAcceptRetentionOffer(
  organizationId: string,
  businessId: string,
  subPublicId: string,
  input: { offer: RetentionOffer; months?: number; reasonCode?: string; competitor?: string },
) {
  const ctx = await staffCtx(organizationId, businessId, subPublicId);
  return acceptRetentionOffer(ctx, subPublicId, input, { staff: true });
}

/**
 * What the customer said at their last cancel: reason, comment, competitor and follow-up
 * answers, from the newest `cancelled` event. Null when the subscription has none.
 */
export async function getCancellationFeedback(
  organizationId: string,
  businessId: string,
  subPublicId: string,
) {
  const [row] = await withTenant(organizationId, (tx) =>
    tx
      .select({
        at: retentionEvents.createdAt,
        reasonCode: retentionEvents.reasonCode,
        comment: retentionEvents.comment,
        competitor: retentionEvents.competitor,
        answers: retentionEvents.answers,
        offersShown: retentionEvents.offersShown,
      })
      .from(retentionEvents)
      .innerJoin(subscriptions, eq(subscriptions.id, retentionEvents.subscriptionId))
      .where(
        and(
          eq(subscriptions.publicId, subPublicId),
          eq(retentionEvents.businessId, businessId),
          eq(retentionEvents.kind, "cancelled"),
        ),
      )
      .orderBy(desc(retentionEvents.createdAt))
      .limit(1),
  );
  if (!row) return null;
  return {
    object: "cancellation_feedback" as const,
    subscription: subPublicId,
    cancelled_at: row.at,
    reason_code: row.reasonCode,
    comment: row.comment,
    competitor: row.competitor,
    answers: row.answers ?? [],
    offers_shown: row.offersShown,
  };
}
