/**
 * Retention rules: which offers the portal cancel flow shows, by reason and by who is
 * cancelling. Rules are checked in `position` order and the first enabled rule whose
 * conditions all match wins. A rule with no offers shows none. No match = the business's
 * default offers (`storefront_config.retention_*`), so a business without rules keeps
 * today's flow.
 */
import { and, asc, eq, sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { z } from "zod";
import { withTenant } from "@/platform/db";
import { publicId as newPublicId } from "@/platform/ids";
import { prices, products, retentionRules } from "@db/schema";
import { findCouponByCode } from "@/modules/coupons/service";
import { REASON_CATEGORIES, type ReasonCategory } from "@/modules/reason-codes/service";

export class RetentionRuleError extends Error {}

/** Statuses a subscription can be cancelled from in the portal. */
export const RULE_STATUSES = ["active", "in_trial", "non_renewing", "paused"] as const;
export const RULE_PERIODS = ["day", "week", "month", "year"] as const;
export const MAX_RULES = 50;

export const range = z
  .object({ gte: z.number().int().min(0).optional(), lt: z.number().int().min(1).optional() })
  .strict()
  .refine((r) => r.gte !== undefined || r.lt !== undefined, "Set gte, lt or both.")
  .refine(
    (r) => r.gte === undefined || r.lt === undefined || r.gte < r.lt,
    "gte must be below lt.",
  );

export const moneyRange = z
  .object({
    gte_minor: z.number().int().min(0).optional(),
    lt_minor: z.number().int().min(1).optional(),
    currency: z
      .string()
      .length(3)
      .transform((c) => c.toUpperCase()),
  })
  .strict()
  .refine(
    (r) => r.gte_minor !== undefined || r.lt_minor !== undefined,
    "Set gte_minor, lt_minor or both.",
  )
  .refine(
    (r) => r.gte_minor === undefined || r.lt_minor === undefined || r.gte_minor < r.lt_minor,
    "gte_minor must be below lt_minor.",
  );

export const metadataMatch = z
  .record(z.string().min(1).max(100), z.string().max(500))
  .refine((m) => Object.keys(m).length <= 10, "At most 10 keys.");

export const ids = (max = 50) => z.array(z.string().trim().min(1).max(100)).min(1).max(max);

/** Every set key must match (AND). An empty object matches every cancel. */
export const conditionsSchema = z
  .object({
    reason_codes: ids().optional(),
    reason_categories: z.array(z.enum(REASON_CATEGORIES)).min(1).optional(),
    months_subscribed: range.optional(),
    mrr: moneyRange.optional(),
    total_paid: moneyRange.optional(),
    /** Plan product ids. */
    plans: ids().optional(),
    billing_periods: z.array(z.enum(RULE_PERIODS)).min(1).optional(),
    statuses: z.array(z.enum(RULE_STATUSES)).min(1).optional(),
    customer_metadata: metadataMatch.optional(),
    subscription_metadata: metadataMatch.optional(),
  })
  .strict();
export type RetentionConditions = z.infer<typeof conditionsSchema>;

/** At most one offer of each kind; an empty object = the rule shows no offers. */
export const offersSchema = z
  .object({
    pause: z
      .object({
        /** Pause length in months; null = no end date. */
        months: z.number().int().min(1).max(12).nullable(),
        /** The customer picks 1..months. */
        customer_chooses: z.boolean().default(false),
      })
      .strict()
      .optional(),
    /** A cheaper plan price. */
    downgrade: z
      .object({ price: z.string().trim().min(1).max(100) })
      .strict()
      .optional(),
    /** A coupon code, applied at once. */
    discount: z
      .object({ coupon: z.string().trim().min(1).max(100) })
      .strict()
      .optional(),
    contact: z
      .object({
        url: z
          .string()
          .trim()
          .max(2000)
          .url()
          .refine((u) => /^https?:\/\//i.test(u), "Use an http or https URL."),
      })
      .strict()
      .optional(),
  })
  .strict();
export type RetentionRuleOffers = z.infer<typeof offersSchema>;

/**
 * A rule's test: `control_percent` of the matching subscriptions see no offers; of the rest,
 * `variant_b.percent` see `variant_b.offers` instead of the rule's offers. Fixed per subscription.
 */
export const experimentSchema = z
  .object({
    control_percent: z.number().int().min(0).max(50).default(0),
    variant_b: z
      .object({ percent: z.number().int().min(1).max(99), offers: offersSchema })
      .strict()
      .optional(),
  })
  .strict()
  .refine((e) => e.control_percent > 0 || !!e.variant_b, "Set control_percent or variant_b.");
export type RetentionExperiment = z.infer<typeof experimentSchema>;
export type Variant = "a" | "b" | "control";

/** Stable 0–99 bucket for a subscription in a rule; `salt` separates the two draws. */
function bucket(subscriptionId: string, ruleId: string, salt: string): number {
  const h = createHash("sha256").update(`${subscriptionId}:${ruleId}:${salt}`).digest();
  return h.readUInt32BE(0) % 100;
}

/** The arm a subscription sees in a rule's experiment, and the offers that arm shows. */
export function assignVariant(
  subscriptionId: string,
  ruleId: string,
  offers: RetentionRuleOffers,
  exp: RetentionExperiment | null,
): { variant: Variant | null; offers: RetentionRuleOffers } {
  if (!exp) return { variant: null, offers };
  if (exp.control_percent > 0 && bucket(subscriptionId, ruleId, "control") < exp.control_percent)
    return { variant: "control", offers: {} };
  if (exp.variant_b && bucket(subscriptionId, ruleId, "b") < exp.variant_b.percent)
    return { variant: "b", offers: exp.variant_b.offers };
  return { variant: "a", offers };
}

export type RetentionRuleRow = typeof retentionRules.$inferSelect;

/** Read a stored rule; a row that no longer parses (hand-edited) matches nothing. */
export function parseRule(row: RetentionRuleRow): {
  conditions: RetentionConditions | null;
  offers: RetentionRuleOffers;
  experiment: RetentionExperiment | null;
} {
  const c = conditionsSchema.safeParse(row.conditions ?? {});
  const o = offersSchema.safeParse(row.offers ?? {});
  const e = row.experiment ? experimentSchema.safeParse(row.experiment) : null;
  return {
    conditions: c.success ? c.data : null,
    offers: o.success ? o.data : {},
    experiment: e?.success ? e.data : null,
  };
}

export function serializeRule(row: RetentionRuleRow) {
  const { conditions, offers, experiment } = parseRule(row);
  return {
    object: "retention_rule" as const,
    id: row.publicId,
    name: row.name,
    position: row.position,
    enabled: row.enabled,
    conditions: conditions ?? {},
    offers,
    experiment,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
    resource_version: row.resourceVersion,
  };
}

/** Every reference must exist on the business, so a rule never offers something it cannot do. */
async function checkOffers(organizationId: string, businessId: string, o: RetentionRuleOffers) {
  if (o.discount) {
    const c = await findCouponByCode({ organizationId, businessId, code: o.discount.coupon });
    if (!c || !c.active)
      throw new RetentionRuleError(`No active coupon with code '${o.discount.coupon}'.`);
  }
  if (o.downgrade) {
    const [row] = await withTenant(organizationId, (tx) =>
      tx
        .select({ id: prices.id })
        .from(prices)
        .innerJoin(products, eq(products.id, prices.productId))
        .where(
          and(
            eq(prices.businessId, businessId),
            eq(prices.publicId, o.downgrade!.price),
            eq(prices.active, true),
            eq(prices.type, "recurring"),
            eq(products.kind, "plan"),
          ),
        )
        .limit(1),
    );
    if (!row)
      throw new RetentionRuleError(`No active recurring plan price '${o.downgrade.price}'.`);
  }
}

export async function listRetentionRules(organizationId: string, businessId: string) {
  return withTenant(organizationId, (tx) =>
    tx
      .select()
      .from(retentionRules)
      .where(eq(retentionRules.businessId, businessId))
      .orderBy(asc(retentionRules.position), asc(retentionRules.createdAt)),
  );
}

export async function getRetentionRule(organizationId: string, businessId: string, id: string) {
  const [row] = await withTenant(organizationId, (tx) =>
    tx
      .select()
      .from(retentionRules)
      .where(and(eq(retentionRules.businessId, businessId), eq(retentionRules.publicId, id)))
      .limit(1),
  );
  return row ?? null;
}

export async function createRetentionRule(input: {
  organizationId: string;
  businessId: string;
  name: string;
  conditions: RetentionConditions;
  offers: RetentionRuleOffers;
  experiment?: RetentionExperiment | null;
  enabled?: boolean;
  position?: number;
}) {
  const name = input.name.trim();
  if (!name) throw new RetentionRuleError("Name is required.");
  await checkOffers(input.organizationId, input.businessId, input.offers);
  if (input.experiment?.variant_b)
    await checkOffers(input.organizationId, input.businessId, input.experiment.variant_b.offers);
  return withTenant(input.organizationId, async (tx) => {
    const [agg] = await tx
      .select({
        n: sql<number>`count(*)::int`,
        max: sql<number>`coalesce(max(${retentionRules.position}), -1)::int`,
      })
      .from(retentionRules)
      .where(eq(retentionRules.businessId, input.businessId));
    if ((agg?.n ?? 0) >= MAX_RULES)
      throw new RetentionRuleError(`A business can have at most ${MAX_RULES} retention rules.`);
    const [row] = await tx
      .insert(retentionRules)
      .values({
        publicId: newPublicId("rrl"),
        organizationId: input.organizationId,
        businessId: input.businessId,
        name,
        position: input.position ?? (agg?.max ?? -1) + 1,
        enabled: input.enabled ?? true,
        conditions: input.conditions,
        offers: input.offers,
        experiment: input.experiment ?? null,
      })
      .returning();
    return row!;
  });
}

export async function updateRetentionRule(
  organizationId: string,
  businessId: string,
  id: string,
  patch: {
    name?: string;
    conditions?: RetentionConditions;
    offers?: RetentionRuleOffers;
    experiment?: RetentionExperiment | null;
    enabled?: boolean;
    position?: number;
  },
) {
  const set: Partial<typeof retentionRules.$inferInsert> = { updatedAt: new Date() };
  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (!name) throw new RetentionRuleError("Name is required.");
    set.name = name;
  }
  if (patch.offers !== undefined) {
    await checkOffers(organizationId, businessId, patch.offers);
    set.offers = patch.offers;
  }
  if (patch.experiment !== undefined) {
    if (patch.experiment?.variant_b)
      await checkOffers(organizationId, businessId, patch.experiment.variant_b.offers);
    set.experiment = patch.experiment;
  }
  if (patch.conditions !== undefined) set.conditions = patch.conditions;
  if (patch.enabled !== undefined) set.enabled = patch.enabled;
  if (patch.position !== undefined) set.position = patch.position;
  const [row] = await withTenant(organizationId, (tx) =>
    tx
      .update(retentionRules)
      .set(set)
      .where(and(eq(retentionRules.businessId, businessId), eq(retentionRules.publicId, id)))
      .returning(),
  );
  return row ?? null;
}

/** Set the order: `ids` lists every rule of the business, first checked first. */
export async function reorderRetentionRules(
  organizationId: string,
  businessId: string,
  ids: string[],
) {
  return withTenant(organizationId, async (tx) => {
    const rows = await tx
      .select({ id: retentionRules.id, publicId: retentionRules.publicId })
      .from(retentionRules)
      .where(eq(retentionRules.businessId, businessId));
    const known = new Map(rows.map((r) => [r.publicId, r.id]));
    if (
      ids.length !== rows.length ||
      new Set(ids).size !== ids.length ||
      ids.some((i) => !known.has(i))
    )
      throw new RetentionRuleError("Send every retention rule id of the business once.");
    for (const [i, pid] of ids.entries())
      await tx
        .update(retentionRules)
        .set({ position: i, updatedAt: new Date() })
        .where(eq(retentionRules.id, known.get(pid)!));
    return tx
      .select()
      .from(retentionRules)
      .where(eq(retentionRules.businessId, businessId))
      .orderBy(asc(retentionRules.position));
  });
}

export async function deleteRetentionRule(
  organizationId: string,
  businessId: string,
  id: string,
): Promise<boolean> {
  const rows = await withTenant(organizationId, (tx) =>
    tx
      .delete(retentionRules)
      .where(and(eq(retentionRules.businessId, businessId), eq(retentionRules.publicId, id)))
      .returning({ id: retentionRules.id }),
  );
  return rows.length > 0;
}

/** What a cancel looks like to the rules. Total paid is read only when a rule asks. */
export interface RuleSubject {
  reasonCode: string | null;
  reasonCategory: ReasonCategory | null;
  status: string;
  monthsSubscribed: number;
  mrrMinor: number | null;
  currency: string;
  planProductIds: string[];
  billingPeriodUnit: string | null;
  customerMetadata: Record<string, unknown> | null;
  subscriptionMetadata: Record<string, unknown> | null;
  totalPaidMinor: () => Promise<number>;
}

function inRange(v: number, r: { gte?: number; lt?: number }) {
  return (r.gte === undefined || v >= r.gte) && (r.lt === undefined || v < r.lt);
}

function inMoney(v: number | null, currency: string, r: NonNullable<RetentionConditions["mrr"]>) {
  if (v == null || currency.toUpperCase() !== r.currency) return false;
  return inRange(v, { gte: r.gte_minor, lt: r.lt_minor });
}

function metaMatches(meta: Record<string, unknown> | null, want: Record<string, string>) {
  return Object.entries(want).every(([k, v]) => meta != null && String(meta[k] ?? "") === v);
}

export async function ruleMatches(c: RetentionConditions, s: RuleSubject): Promise<boolean> {
  if (c.reason_codes && !(s.reasonCode && c.reason_codes.includes(s.reasonCode))) return false;
  if (c.reason_categories && !(s.reasonCategory && c.reason_categories.includes(s.reasonCategory)))
    return false;
  if (c.statuses && !(c.statuses as readonly string[]).includes(s.status)) return false;
  if (c.months_subscribed && !inRange(s.monthsSubscribed, c.months_subscribed)) return false;
  if (c.mrr && !inMoney(s.mrrMinor, s.currency, c.mrr)) return false;
  if (c.plans && !s.planProductIds.some((p) => c.plans!.includes(p))) return false;
  if (
    c.billing_periods &&
    !(s.billingPeriodUnit && (c.billing_periods as readonly string[]).includes(s.billingPeriodUnit))
  )
    return false;
  if (c.customer_metadata && !metaMatches(s.customerMetadata, c.customer_metadata)) return false;
  if (c.subscription_metadata && !metaMatches(s.subscriptionMetadata, c.subscription_metadata))
    return false;
  if (c.total_paid && !inMoney(await s.totalPaidMinor(), s.currency, c.total_paid)) return false;
  return true;
}

/** True when some enabled rule looks at the reason, so the flow must ask it before offers. */
export function rulesUseReason(rows: RetentionRuleRow[]): boolean {
  return rows.some((r) => {
    if (!r.enabled) return false;
    const c = parseRule(r).conditions;
    return !!c && (!!c.reason_codes || !!c.reason_categories);
  });
}

/** The first enabled rule that matches, or null. */
export async function matchRule(
  rows: RetentionRuleRow[],
  subject: RuleSubject,
): Promise<{
  row: RetentionRuleRow;
  offers: RetentionRuleOffers;
  experiment: RetentionExperiment | null;
} | null> {
  for (const row of rows) {
    if (!row.enabled) continue;
    const { conditions, offers, experiment } = parseRule(row);
    if (conditions && (await ruleMatches(conditions, subject))) return { row, offers, experiment };
  }
  return null;
}

/** Whole calendar months from `from` to `to`. */
export function monthsBetween(from: Date, to: Date): number {
  let m =
    (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth());
  if (to.getUTCDate() < from.getUTCDate()) m -= 1;
  return Math.max(0, m);
}
