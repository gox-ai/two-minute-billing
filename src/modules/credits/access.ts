/**
 * The access check (design G3 §3.9): "may this customer spend now?". One read-only snapshot, no
 * locks, no writes, no events. Evaluation order, first failure wins: no_subscription →
 * not_entitled → spend_limit_reached → in_flight_limit → insufficient_credit → ok.
 * A meter with a credit cost answers in units, from the figure the gate offers
 * (`unitBalanceView`), and needs no subscription.
 */
import { heldUsageWindow, usageWindowForNextInvoice } from "@/modules/subscriptions/usage-window";
import { snapshotMemo, withSnapshotMemo } from "@/platform/snapshot-memo";
import { and, eq, inArray, sql } from "drizzle-orm";
import { stampNow } from "@/platform/clock";
import { withTenant, withTenantSnapshot, type Tx } from "@/platform/db";
import { formatFixed12, parseFixed12 } from "@/platform/fixed";
import {
  features,
  planEntitlements,
  prices,
  subscriptionEntitlements,
  subscriptionItems,
  subscriptions,
} from "@db/schema";
import { resolveUsageKeys } from "@/modules/metering/meters";
import {
  grantRenewsAt,
  liveAt,
  liveBalance,
  loadBalanceSnapshot,
  serializeAvailableUnits,
  type LiveBalance,
} from "./balance";
import { allowanceUse, resolveAllowanceSchedule, type CreditsItem } from "./allowance";
import { creditWindowsDue, ensureCreditWindows } from "./credit-clock";
import type { CreditReset } from "@db/schema";
import { livePlanCredits, loadCreditContext, resolveMeter } from "./holds";
import {
  ACCESS_MESSAGES,
  CREDIT_CONFIG_DEFAULTS,
  effectivePolicy,
  inFlightRefused,
  type AccessCode,
  type EffectivePolicy,
} from "./policy";
import { spendLimitEvaluator, type SpendLimitHit } from "./spend-limits";
import { defaultEstimateSteps, formatCostE6, type CostSource } from "./credit-cost";
import { formatSteps } from "./units";
import { LIVE_SUBSCRIPTION_STATUSES, liveMeteredItems, ratedUnbilledUsage } from "./usage";

export interface AccessResult {
  allowed: boolean;
  code: AccessCode;
  message: string;
  customer: string;
  meter: string | null;
  currency: string;
  available_minor: number;
  available_units: Array<{
    unit: string;
    units: number;
    /** A unit with no money rate, in the unit's smallest step. */
    held_units?: number;
    unsettled_units?: number;
    /** A unit with no money rate: what happens to usage past its credits. */
    on_exhausted?: UnitOnExhausted;
  }>;
  balance: {
    grants_minor: number;
    unbilled_usage_minor: number;
    open_holds_minor: number;
    overdraft_limit_minor: number;
  };
  on_exhausted: EffectivePolicy;
  usage_this_period: { quantity: string };
  cost_this_period_minor: number;
  limits: SpendLimitHit[];
  entitlement: { feature: string; value: string; used: string; resets_at: string | null } | null;
  /** The soonest renewal of a live plan credit grant (G3b). */
  renews_at: string | null;
  /** Set for a meter that is paid in credits; amounts are in the unit, as decimal text. */
  credits: {
    unit: string;
    credits_per_unit: string;
    cost_source: CostSource;
    /** What the estimate costs. */
    estimate: string;
    /** What the customer can spend now: the open holds are already taken off. */
    available: string;
    /** Reserved by open holds. */
    held: string;
    /** Taken by usage events and not drawn from a credit grant yet. */
    unsettled: string;
    /** `available` less the estimate, never below 0. */
    remaining: string;
  } | null;
  as_of: string;
}

/** `billed`: usage past the credits is billed in money on every meter of the unit, some, or none. */
export interface UnitOnExhausted extends EffectivePolicy {
  billed: "all" | "some" | "none";
  /** Where not billed: units below zero the balance may reach before usage is refused (smallest step). */
  overdraft_units: number;
}

function planCreditsRenewAt(bal: LiveBalance, now: Date): string | null {
  return (
    bal.grants
      .filter((g) => liveAt(g, now))
      .map(grantRenewsAt)
      .filter((d): d is string => !!d)
      .sort()[0] ?? null
  );
}

export class AccessInputError extends Error {
  constructor(
    message: string,
    readonly notFound = false,
  ) {
    super(message);
    this.name = "AccessInputError";
  }
}

/**
 * A meter feature's grant on the subscription (override beats plan; quota max, unlimited wins),
 * with its reset (G3b): the override's, else the plan's; a credits link resolved for this
 * subscription.
 */
export function meterFeature(
  tx: Tx,
  subscriptionId: string,
  meterId: string,
  featureKey?: string,
): Promise<MeterFeature | null> {
  return snapshotMemo(`meterFeature:${subscriptionId}:${meterId}:${featureKey ?? ""}`, () =>
    readMeterFeature(tx, subscriptionId, meterId, featureKey),
  );
}

type MeterFeature = NonNullable<Awaited<ReturnType<typeof readMeterFeature>>>;

async function readMeterFeature(
  tx: Tx,
  subscriptionId: string,
  meterId: string,
  featureKey?: string,
): Promise<{
  id: string;
  key: string;
  type: string;
  value: string | null;
  reset: CreditReset | null;
  /** A linked reset: the credits item whose windows the allowance counts. */
  creditsItem: CreditsItem | null;
} | null> {
  const feats = await tx
    .select({ id: features.id, key: features.key, type: features.type })
    .from(features)
    .where(
      and(
        eq(features.meterId, meterId),
        eq(features.active, true),
        featureKey ? eq(features.key, featureKey) : undefined,
      ),
    );
  if (!feats.length) return null;
  const ids = feats.map((f) => f.id);
  const over = await tx
    .select({
      featureId: subscriptionEntitlements.featureId,
      value: subscriptionEntitlements.value,
      reset: subscriptionEntitlements.reset,
    })
    .from(subscriptionEntitlements)
    .where(
      and(
        eq(subscriptionEntitlements.subscriptionId, subscriptionId),
        inArray(subscriptionEntitlements.featureId, ids),
      ),
    );
  const plan = await tx
    .select({
      featureId: planEntitlements.featureId,
      productId: planEntitlements.productId,
      value: planEntitlements.value,
      reset: planEntitlements.reset,
    })
    .from(planEntitlements)
    .innerJoin(prices, eq(prices.productId, planEntitlements.productId))
    .innerJoin(subscriptionItems, eq(subscriptionItems.priceId, prices.id))
    .where(
      and(
        eq(subscriptionItems.subscriptionId, subscriptionId),
        inArray(planEntitlements.featureId, ids),
      ),
    );
  const f = feats[0]!;
  const rows = plan.filter((r) => r.featureId === f.id);
  const planRow = rows.find((r) => r.reset);
  const none = { reset: null, creditsItem: null };
  const planSched = planRow
    ? await resolveAllowanceSchedule(tx, subscriptionId, planRow.reset, [planRow.productId])
    : none;
  const base = { id: f.id, key: f.key, type: f.type };
  const o = over.find((r) => r.featureId === f.id);
  if (o) {
    const own = o.reset
      ? await resolveAllowanceSchedule(
          tx,
          subscriptionId,
          o.reset,
          rows.map((r) => r.productId),
        )
      : none;
    return { ...base, value: o.value, ...(own.reset ? own : planSched) };
  }
  const vals = rows.map((r) => r.value);
  if (!vals.length) return { ...base, value: null, ...none };
  if (f.type === "switch")
    return { ...base, value: vals.includes("true") ? "true" : "false", ...none };
  if (vals.includes("unlimited")) return { ...base, value: "unlimited", ...planSched };
  const n = Math.max(...vals.map((v) => Number.parseInt(v, 10)).filter(Number.isFinite), 0);
  return { ...base, value: String(n), ...planSched };
}

/** Entitled when on (switch), unlimited, or used + 1 ≤ limit. */
export function meterFeatureAllows(value: string | null, type: string, used: string): boolean {
  if (value == null) return false;
  if (type === "switch") return value === "true";
  if (value === "unlimited") return true;
  const limit = Number.parseInt(value, 10);
  if (!Number.isFinite(limit)) return false;
  return parseFixed12(used) + parseFixed12("1") <= parseFixed12(String(limit));
}

export interface AccessInput {
  organizationId: string;
  businessId: string;
  customerId?: string;
  customerKey?: string;
  meterKey?: string | null;
  estimateMinor?: bigint | null;
  /** A meter with a credit cost: the estimate as a meter quantity, or as credits. */
  estimateQuantity?: string | null;
  estimateUnits?: string | null;
  scope?: Record<string, string> | null;
}

async function resolveCustomerId(tx: Tx, input: AccessInput): Promise<string | null> {
  return (
    input.customerId ??
    (input.customerKey
      ? ((await resolveUsageKeys(tx, input.businessId, [input.customerKey])).get(
          input.customerKey,
        ) ?? null)
      : null)
  );
}

const WINDOWS_DUE = Symbol("windows due");

/** Read every live item's usage windows into the check's memo. */
async function prefetchWindows(tx: Tx, customerId: string, currency: string): Promise<void> {
  const items = await liveMeteredItems(tx, { customerId, currency });
  const subs = new Map(items.map((r) => [r.sub.id, r.sub]));
  await Promise.all(
    [...subs.values()].flatMap((s) => [
      heldUsageWindow(tx, s.id),
      usageWindowForNextInvoice(tx, s),
    ]),
  );
}

export async function checkAccess(input: AccessInput): Promise<AccessResult> {
  // The check reads one snapshot and writes nothing (G3b §3.3). Usually no reset window is
  // due and that one transaction is the whole check.
  const once = await withTenantSnapshot(input.organizationId, async (tx) => {
    const id = await resolveCustomerId(tx, input);
    return withSnapshotMemo(() => evaluateAccess(tx, input, id, true));
  });
  if (once !== WINDOWS_DUE) return once;
  // A window is due: grant it in its own transaction first, then read a fresh snapshot.
  const resolvedId = await withTenant(input.organizationId, async (tx) => {
    const id = await resolveCustomerId(tx, input);
    if (id) await ensureCreditWindows(tx, { customerId: id, now: stampNow(input.businessId) });
    return id;
  });
  return withTenantSnapshot(input.organizationId, (tx) =>
    withSnapshotMemo(() => evaluateAccess(tx, input, resolvedId)),
  );
}

/** `windowsDue`: first ask whether a reset window is due; if so, answer WINDOWS_DUE. */
async function evaluateAccess(
  tx: Tx,
  input: AccessInput,
  resolvedId: string | null,
  windowsDue: true,
): Promise<AccessResult | typeof WINDOWS_DUE>;
async function evaluateAccess(
  tx: Tx,
  input: AccessInput,
  resolvedId: string | null,
): Promise<AccessResult>;
async function evaluateAccess(
  tx: Tx,
  input: AccessInput,
  resolvedId: string | null,
  windowsDue = false,
): Promise<AccessResult | typeof WINDOWS_DUE> {
  const customerId = resolvedId;
  if (!customerId) throw new AccessInputError("No such customer", true);
  // Reads that do not wait on each other go out together: one round trip (`withTenantSnapshot`).
  const [due, ctx, meter] = await Promise.all([
    windowsDue ? creditWindowsDue(tx, customerId, stampNow(input.businessId)) : false,
    loadCreditContext(tx, input.businessId, customerId),
    input.meterKey ? resolveMeter(tx, input.businessId, input.meterKey) : null,
  ]);
  if (due) return WINDOWS_DUE;
  if (!ctx) throw new AccessInputError("No such customer", true);
  if (input.meterKey && !meter)
    throw new AccessInputError(`No such meter: ${input.meterKey}`, true);
  const now = stampNow(input.businessId);

  const unitHolds = meter ? await import("./unit-holds") : null;
  const [cost, items, anySubs, liveSubs] = await Promise.all([
    meter ? unitHolds!.meterCreditCostFor(tx, { meterId: meter.id, customerId }) : null,
    meter ? liveMeteredItems(tx, { customerId, meterId: meter.id }) : [],
    meter
      ? []
      : tx
          .select({ id: subscriptions.id, currency: subscriptions.currency })
          .from(subscriptions)
          .where(
            and(
              eq(subscriptions.customerId, customerId),
              inArray(subscriptions.status, [...LIVE_SUBSCRIPTION_STATUSES]),
            ),
          )
          .limit(1),
    // A meter paid in credits has no priced item: the customer's live subscriptions, oldest
    // first (read whether or not the meter has a cost; it is one more statement in the batch).
    meter
      ? tx
          .select()
          .from(subscriptions)
          .where(
            and(
              eq(subscriptions.customerId, customerId),
              inArray(subscriptions.status, [...LIVE_SUBSCRIPTION_STATUSES]),
              sql`${subscriptions.deletedAt} is null`,
            ),
          )
          .orderBy(subscriptions.createdAt, subscriptions.id)
      : [],
  ]);
  const inUnits = input.estimateQuantity != null || input.estimateUnits != null;
  if (
    cost &&
    (input.estimateMinor != null || (input.estimateQuantity != null && input.estimateUnits != null))
  )
    throw new AccessInputError(
      "This meter is paid in credits. Send estimate_quantity or estimate_units, not both, and no estimate.",
    );
  if (!cost && inUnits)
    throw new AccessInputError(
      "estimate_quantity and estimate_units are for a meter that is paid in credits. Send estimate.",
    );
  const estimateSteps =
    cost && inUnits
      ? unitHolds!.requestedSteps(cost, {
          quantity: input.estimateQuantity,
          units: input.estimateUnits,
        })
      : null;
  if (cost && inUnits && estimateSteps === null)
    throw new AccessInputError(
      `${input.estimateUnits != null ? "estimate_units" : "estimate_quantity"} must be a number of 0 or more, with no more decimals than the unit has.`,
    );

  const [anySub] = anySubs;
  // Of the live subscriptions, the oldest whose plan or override grants the meter's feature;
  // none grants it → the oldest. One live subscription (the usual case) reads nothing extra.
  let creditSub: (typeof items)[number]["sub"] | null = null;
  if (cost && meter) {
    creditSub = liveSubs[0] ?? null;
    if (liveSubs.length > 1) {
      const found = await Promise.all(liveSubs.map((s) => meterFeature(tx, s.id, meter.id)));
      const i = found.findIndex(
        (f) => f != null && f.value != null && (f.type !== "switch" || f.value === "true"),
      );
      if (i >= 0) creditSub = liveSubs[i]!;
    }
  }
  const sub = items[0]?.sub ?? creditSub;
  const currency = (
    sub?.currency ??
    anySub?.currency ??
    ctx.customer.currency ??
    ctx.business.defaultCurrency ??
    "USD"
  ).toUpperCase();

  const blocking = ctx.business.creditConfig?.blocking_enabled === true;
  const gate = cost && meter ? await import("./usage-gate") : null;
  const settlement = cost && meter ? await import("./usage-settlement") : null;
  const at = cost ? { customerId, unitId: cost.unitId, now } : null;
  // The balance and usage, and beside them every read that needs only the currency.
  const [{ snap, usage, bal }, planCredits, , featureAndAllowance, limits, view, terms] =
    await Promise.all([
      (async () => {
        const snap = await loadBalanceSnapshot(tx, {
          customerId,
          currency,
          now,
          business: { id: ctx.business.id, creditConfig: ctx.business.creditConfig },
        });
        // Every item when grants may cover it or a block may spend the overdraft; else this
        // meter only (the response's cost).
        const usage = await ratedUnbilledUsage(tx, {
          customerId,
          currency,
          asOf: now,
          batched: true,
          ...(snap.grants.length || blocking || !meter ? {} : { meterId: meter.id, items }),
        });
        const bal: LiveBalance = await liveBalance(tx, {
          customerId,
          currency,
          now,
          businessConfig: ctx.business.creditConfig,
          customerSettings: ctx.customer.creditSettings,
          usage: snap.grants.length || blocking ? usage : [],
          snapshot: snap,
        });
        return { snap, usage, bal };
      })(),
      livePlanCredits(tx, customerId, sub?.id ?? null),
      // The windows the rating reads (memoized): sent now, beside the balance.
      prefetchWindows(tx, customerId, currency),
      (async () => {
        const feature = meter && sub ? await meterFeature(tx, sub.id, meter.id) : null;
        // The allowance counts its own reset window (G3b §3.5); with none, this period's usage.
        const allowance =
          feature && meter && sub && feature.type !== "switch"
            ? await allowanceUse(tx, {
                customerId,
                meterId: meter.id,
                subscription: sub,
                featureId: feature.id,
                value: feature.value,
                reset: feature.reset,
                creditsItem: feature.creditsItem,
                now,
              })
            : null;
        return { feature, allowance };
      })(),
      sub || anySub
        ? spendLimitEvaluator().evaluate(tx, {
            organizationId: input.organizationId,
            businessId: input.businessId,
            customerId,
            meterId: meter?.id ?? null,
            currency,
            scope: input.scope ?? null,
            estimateMinor: input.estimateMinor ?? null,
          })
        : [],
      // In units: the figure the gate offers at this instant, and what it applies past it.
      settlement && at ? settlement.unitBalanceView(tx, at) : null,
      gate && at && meter
        ? gate.shortTerms(tx, { businessId: input.businessId, meterId: meter.id, ...at })
        : null,
    ]);
  const { feature, allowance } = featureAndAllowance;
  // This period's usage: a held invoice's closed window is not in it.
  const meterLines = meter ? usage.filter((l) => l.meterId === meter.id && !l.held) : [];
  const periodUsed = formatFixed12(meterLines.reduce((a, l) => a + parseFixed12(l.quantity), 0n));
  const policy = effectivePolicy({
    businessConfig: ctx.business.creditConfig,
    customerSettings: ctx.customer.creditSettings,
    now,
    grants: snap.grants,
    meterPriceIds: meter ? items.map((i) => i.snap.publicId) : null,
    planCredits,
  });
  const ownWindow =
    !!feature?.reset || !!(feature && sub?.resetState?.allowance_changes?.[feature.id]);
  const used = allowance && ownWindow ? allowance.used : periodUsed;
  const limit = allowance ? allowance.limit : (feature?.value ?? null);
  const cfg = ctx.business.creditConfig ?? {};

  let code: AccessCode = "ok";
  let credits: AccessResult["credits"] = null;
  let onExhausted = policy;
  if (cost && meter && view && terms) {
    // No subscription needed.
    const { splitEventUnits } = await import("./credit-cost");
    onExhausted = terms.policy;
    const estimate =
      estimateSteps ?? defaultEstimateSteps(cost.aggregation, cost.costE6, cost.decimals);
    if (feature && !meterFeatureAllows(limit, feature.type, used)) code = "not_entitled";
    else if (limits.some((l) => l.reached)) code = "spend_limit_reached";
    else if (
      onExhausted.policy === "block" &&
      estimateSteps != null &&
      inFlightRefused({
        balanceBeforeHoldsMinor: view.beforeHolds,
        openHoldsMinor: view.held,
        amountMinor: estimateSteps,
        shareBps: cfg.in_flight_share_bps ?? CREDIT_CONFIG_DEFAULTS.in_flight_share_bps,
        applies: cfg.in_flight_applies,
      })
    )
      code = "in_flight_limit";
    else if (
      splitEventUnits({
        due: estimate,
        offered: view.raw,
        policy: onExhausted.policy,
        priced: terms.price !== null,
        floor: terms.floor,
      }).refused
    )
      code = "insufficient_credit";
    const fmt = (v: bigint) => formatSteps(v, cost.decimals);
    credits = {
      unit: cost.unitKey,
      credits_per_unit: formatCostE6(cost.costE6),
      cost_source: cost.source,
      estimate: fmt(estimate),
      available: fmt(view.offered),
      held: fmt(view.held),
      unsettled: fmt(view.unsettled),
      remaining: fmt(view.offered > estimate ? view.offered - estimate : 0n),
    };
  } else if (meter ? !sub : !anySub) code = "no_subscription";
  else if (feature && !meterFeatureAllows(limit, feature.type, used)) code = "not_entitled";
  else if (limits.some((l) => l.reached)) code = "spend_limit_reached";
  else if (
    policy.policy === "block" &&
    input.estimateMinor != null &&
    inFlightRefused({
      balanceBeforeHoldsMinor: bal.availableMinor + bal.openHoldsMinor,
      openHoldsMinor: bal.openHoldsMinor,
      amountMinor: input.estimateMinor,
      shareBps: cfg.in_flight_share_bps ?? CREDIT_CONFIG_DEFAULTS.in_flight_share_bps,
      applies: cfg.in_flight_applies,
    })
  )
    code = "in_flight_limit";
  else if (policy.policy === "block" && (input.estimateMinor ?? 1n) > bal.availableMinor)
    code = "insufficient_credit";

  // A unit with no rate: the gate's own outcome, per unit.
  const unitIds = new Map<string, string>();
  for (const g of snap.grants) if (g.unitKey && g.unitId) unitIds.set(g.unitKey, g.unitId);
  const unitOutcomes = new Map<string, UnitOnExhausted>();
  const unrated = bal.availableUnits.flatMap((u) => {
    const unitId = unitIds.get(u.unit);
    return u.heldUnits === undefined || !unitId ? [] : [{ unit: u.unit, unitId }];
  });
  if (unrated.length) {
    const { unitShortOutcome } = await import("./usage-gate");
    const outs = await Promise.all(
      unrated.map((u) =>
        unitShortOutcome(tx, { businessId: input.businessId, customerId, unitId: u.unitId, now }),
      ),
    );
    unrated.forEach((u, i) =>
      unitOutcomes.set(u.unit, {
        ...outs[i]!.policy,
        billed: outs[i]!.billed,
        overdraft_units: Number(outs[i]!.floor),
      }),
    );
  }

  return {
    allowed: code === "ok",
    code,
    message: ACCESS_MESSAGES[code],
    customer: ctx.customer.publicId,
    meter: meter?.key ?? null,
    currency,
    available_minor: Number(bal.availableMinor),
    available_units: bal.availableUnits.map((u) => {
      const o = unitOutcomes.get(u.unit);
      return { ...serializeAvailableUnits(u), ...(o ? { on_exhausted: o } : {}) };
    }),
    balance: {
      grants_minor: Number(bal.grantsMinor),
      unbilled_usage_minor: Number(bal.unbilledUsageMinor),
      open_holds_minor: Number(bal.openHoldsMinor),
      overdraft_limit_minor: Number(bal.overdraftLimitMinor),
    },
    on_exhausted: onExhausted,
    usage_this_period: { quantity: periodUsed },
    cost_this_period_minor: Number(meterLines.reduce((a, l) => a + l.amountMinor, 0n)),
    limits,
    entitlement: feature
      ? {
          feature: feature.key,
          value: limit ?? feature.value ?? "false",
          used,
          resets_at: allowance?.resetsAt ?? null,
        }
      : null,
    renews_at: planCreditsRenewAt(bal, now),
    credits,
    as_of: now.toISOString(),
  };
}
