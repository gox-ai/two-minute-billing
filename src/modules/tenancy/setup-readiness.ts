import { and, eq, sql } from "drizzle-orm";
import { withTenant, type Tx } from "@/platform/db";
import { businessSetupHidden, businesses, gatewayAccounts, organizations } from "@db/schema";
import { handlesCurrency } from "@/modules/gateway/router";

/** Same names as `metrics/billing-models.ts`, which detects a model from data. */
export const BILLING_MODELS = ["subscriptions", "one_time", "usage", "credits"] as const;
export type BillingModel = (typeof BILLING_MODELS)[number];
export const ONBOARDING_TRACKS = ["import", "api"] as const;
export type OnboardingTrack = (typeof ONBOARDING_TRACKS)[number];

/** Dedupe and keep the canonical order; an empty answer is "not answered". */
export function normalizeChoice<T extends string>(all: readonly T[], v: T[] | null): T[] | null {
  if (v == null) return null;
  const out = all.filter((m) => v.includes(m));
  return out.length ? out : null;
}

export type SetupStepId =
  | "gateway"
  | "gateway_default"
  | "price"
  | "plan"
  | "one_time_price"
  | "meter"
  | "usage_price"
  | "credit_unit"
  | "credit_pack"
  | "customer"
  | "first_bill"
  | "subscription"
  | "sale"
  | "usage_event"
  | "credit_grant";

/** Stage 3, read from the LIVE business of the pair. Guides only: nothing here blocks live mode. */
export type GoLiveStepId = "live_gateway" | "live_price" | "tax_id" | "sender" | "brand" | "team";
/** The API track. Keys are organization-wide; webhooks belong to the business pair. */
export type ApiStepId = "api_key" | "api_call" | "webhook";

/** Countries whose invoices must carry the seller's tax ID: India (GSTIN) and the EU (VAT ID). */
const TAX_ID_COUNTRIES = new Set([
  "IN",
  "AT",
  "BE",
  "BG",
  "HR",
  "CY",
  "CZ",
  "DK",
  "EE",
  "FI",
  "FR",
  "DE",
  "GR",
  "HU",
  "IE",
  "IT",
  "LV",
  "LT",
  "LU",
  "MT",
  "NL",
  "PL",
  "PT",
  "RO",
  "SK",
  "SI",
  "ES",
  "SE",
]);

export function needsTaxId(country: string | null): boolean {
  return country != null && TAX_ID_COUNTRIES.has(country.toUpperCase());
}

export interface GoLive {
  /** Public id of the live business; the steps link there. */
  business: string;
  country: string | null;
  steps: Array<{ id: GoLiveStepId; done: boolean }>;
}

export interface SetupReadiness {
  billingModels: BillingModel[] | null;
  onboardingTracks: OnboardingTrack[] | null;
  currency: string;
  /** Active gateway accounts that can charge `currency`. */
  matchingGateways: number;
  steps: Array<{ id: SetupStepId; done: boolean }>;
  /** The asking member hid "Get started"; null when no member asked (an API key). */
  hidden: boolean | null;
  /**
   * Test businesses only: the latest completed checkout and what it made ("See it work").
   * undefined on a live business; null when no checkout has completed.
   */
  testCheckout?: TestCheckout | null;
  /** null when this business has no live twin (a standalone test business). */
  goLive: GoLive | null;
  api: Array<{ id: ApiStepId; done: boolean }>;
  /** An import finished, with at least some rows written, on either business of the pair. */
  imported: boolean;
}

export interface TestCheckout {
  session: string;
  customer: string | null;
  subscription: string | null;
  invoice: string | null;
  invoiceNumber: string | null;
  invoiceStatus: string | null;
  totalMinor: number | null;
  currency: string | null;
}

/**
 * Which steps a business still needs before it can bill the way it said it bills.
 *
 * Every `done` reads stored state; nothing is ticked by hand. The gateway steps use the
 * router's own `handlesCurrency` and default rule, so they cannot drift from what a charge
 * does. Unanswered models keep the generic list: a gateway, any price, a customer, a bill.
 */
export function stepsFor(
  models: BillingModel[] | null,
  facts: Record<Exclude<SetupStepId, "gateway_default">, boolean> & { ambiguous: boolean | null },
): Array<{ id: SetupStepId; done: boolean }> {
  const has = (m: BillingModel) => models?.includes(m) ?? false;
  const ids: SetupStepId[] = ["gateway"];
  // Only listed when several accounts match: with one, the router never asks.
  if (facts.ambiguous !== null) ids.push("gateway_default");
  if (!models) {
    ids.push("price", "customer", "first_bill");
  } else {
    if (has("subscriptions")) ids.push("plan");
    if (has("one_time")) ids.push("one_time_price");
    if (has("usage")) ids.push("meter", "usage_price");
    if (has("credits")) ids.push("credit_unit", "credit_pack");
    // A payment link creates its own customer, so a one-time-only seller skips this step.
    if (models.some((m) => m !== "one_time")) ids.push("customer");
    // Usage bills through a subscription item.
    if (has("subscriptions") || has("usage")) ids.push("subscription");
    if (has("one_time")) ids.push("sale");
    if (has("usage")) ids.push("usage_event");
    if (has("credits")) ids.push("credit_grant");
  }
  return ids.map((id) => ({
    id,
    done: id === "gateway_default" ? facts.ambiguous === false : facts[id],
  }));
}

export async function getSetupReadiness(
  organizationId: string,
  businessId: string,
  /** The signed-in member asking, for `hidden`. */
  userId?: string,
): Promise<SetupReadiness | null> {
  return withTenant(organizationId, async (tx) => {
    const [biz] = await tx.select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
    if (!biz) return null;
    const currency = biz.defaultCurrency;
    const accounts = await tx
      .select()
      .from(gatewayAccounts)
      .where(and(eq(gatewayAccounts.businessId, businessId), eq(gatewayAccounts.status, "active")));
    const matching = accounts.filter((a) => handlesCurrency(a, currency));

    // One round trip: each step is an EXISTS on an indexed business_id column.
    const res = await tx.execute(sql`
      SELECT
        EXISTS (SELECT 1 FROM prices WHERE business_id = ${businessId} AND active) AS price,
        EXISTS (SELECT 1 FROM prices WHERE business_id = ${businessId} AND active
                  AND type = 'recurring' AND meter_id IS NULL) AS plan,
        EXISTS (SELECT 1 FROM prices WHERE business_id = ${businessId} AND active
                  AND type = 'one_time') AS one_time_price,
        EXISTS (SELECT 1 FROM meters WHERE business_id = ${businessId}
                  AND status = 'active') AS meter,
        EXISTS (SELECT 1 FROM prices WHERE business_id = ${businessId} AND active
                  AND meter_id IS NOT NULL) AS usage_price,
        EXISTS (SELECT 1 FROM credit_units WHERE business_id = ${businessId}) AS credit_unit,
        EXISTS (SELECT 1 FROM prices WHERE business_id = ${businessId} AND active
                  AND grants_credit->>'kind' = 'pack') AS credit_pack,
        EXISTS (SELECT 1 FROM customers WHERE business_id = ${businessId}) AS customer,
        EXISTS (SELECT 1 FROM subscriptions WHERE business_id = ${businessId}
                  AND deleted_at IS NULL) AS subscription,
        EXISTS (SELECT 1 FROM invoices WHERE business_id = ${businessId}) AS invoice,
        EXISTS (SELECT 1 FROM payment_links WHERE business_id = ${businessId}) AS link,
        EXISTS (SELECT 1 FROM usage_events WHERE business_id = ${businessId}) AS usage_event,
        EXISTS (SELECT 1 FROM credit_grants WHERE business_id = ${businessId}) AS credit_grant
    `);
    const f = (res as unknown as Array<Record<string, boolean>>)[0]!;

    const pair = await readPair(tx, organizationId, biz);
    const billingModels = normalizeChoice(BILLING_MODELS, biz.billingModels as BillingModel[]);
    const steps = stepsFor(billingModels, {
      ambiguous:
        matching.length > 1 ? !matching.some((a) => a.id === biz.defaultGatewayAccountId) : null,
      gateway: matching.length > 0,
      price: f.price!,
      plan: f.plan!,
      one_time_price: f.one_time_price!,
      meter: f.meter!,
      usage_price: f.usage_price!,
      credit_unit: f.credit_unit!,
      credit_pack: f.credit_pack!,
      customer: f.customer!,
      first_bill: f.subscription! || f.invoice!,
      subscription: f.subscription!,
      sale: f.link! || f.invoice!,
      usage_event: f.usage_event!,
      credit_grant: f.credit_grant!,
    });
    return {
      billingModels,
      onboardingTracks: normalizeChoice(
        ONBOARDING_TRACKS,
        biz.onboardingTracks as OnboardingTrack[],
      ),
      currency,
      matchingGateways: matching.length,
      steps,
      goLive: pair.goLive,
      api: pair.api,
      imported: pair.imported,
      ...(biz.livemode === "test" ? { testCheckout: await latestTestCheckout(tx, biz.id) } : {}),
      hidden: userId
        ? (
            await tx
              .select({ u: businessSetupHidden.userId })
              .from(businessSetupHidden)
              .where(
                and(
                  eq(businessSetupHidden.businessId, biz.liveBusinessId ?? biz.id),
                  eq(businessSetupHidden.userId, userId),
                ),
              )
              .limit(1)
          ).length > 0
        : null,
    };
  });
}

/**
 * Hide or show "Get started" for one member. Stored on the live business of the pair, so
 * switching mode does not bring it back.
 */
export async function setSetupHidden(
  organizationId: string,
  businessId: string,
  userId: string,
  hidden: boolean,
): Promise<void> {
  await withTenant(organizationId, async (tx) => {
    const [biz] = await tx
      .select({ id: businesses.id, live: businesses.liveBusinessId })
      .from(businesses)
      .where(eq(businesses.id, businessId))
      .limit(1);
    if (!biz) return;
    const key = biz.live ?? biz.id;
    if (hidden)
      await tx
        .insert(businessSetupHidden)
        .values({ organizationId, businessId: key, userId })
        .onConflictDoNothing();
    else
      await tx
        .delete(businessSetupHidden)
        .where(
          and(eq(businessSetupHidden.businessId, key), eq(businessSetupHidden.userId, userId)),
        );
  });
}

/** The latest completed checkout of a business, with the public ids of what it made. */
async function latestTestCheckout(tx: Tx, businessId: string): Promise<TestCheckout | null> {
  const rows = (await tx.execute(sql`
    SELECT s.public_id AS session, c.public_id AS customer, sub.public_id AS subscription,
           i.public_id AS invoice, i.number AS invoice_number, i.status AS invoice_status,
           i.total_minor AS total_minor, i.currency AS currency
    FROM checkout_sessions s
    LEFT JOIN customers c ON c.id = s.resulting_customer_id
    LEFT JOIN subscriptions sub ON sub.id = s.resulting_subscription_id
    -- A subscription checkout leaves resulting_invoice_id empty: use its first invoice.
    LEFT JOIN invoices i ON i.id = COALESCE(s.resulting_invoice_id, (
      SELECT fi.id FROM invoices fi WHERE fi.subscription_id = sub.id
      ORDER BY fi.created_at ASC LIMIT 1))
    WHERE s.business_id = ${businessId} AND s.status = 'completed'
    ORDER BY s.created_at DESC
    LIMIT 1
  `)) as unknown as Array<Record<string, string | null>>;
  const r = rows[0];
  if (!r) return null;
  return {
    session: r.session!,
    customer: r.customer ?? null,
    subscription: r.subscription ?? null,
    invoice: r.invoice ?? null,
    invoiceNumber: r.invoice_number ?? null,
    invoiceStatus: r.invoice_status ?? null,
    totalMinor: r.total_minor == null ? null : Number(r.total_minor),
    currency: r.currency ?? null,
  };
}

type Biz = typeof businesses.$inferSelect;

/** Stage 3 and the side tracks: they read both businesses of the live/test pair. */
async function readPair(
  tx: Tx,
  organizationId: string,
  biz: Biz,
): Promise<Pick<SetupReadiness, "goLive" | "api" | "imported">> {
  let live: Biz | null = biz.livemode === "live" ? biz : null;
  if (!live && biz.liveBusinessId)
    [live = null] = await tx
      .select()
      .from(businesses)
      .where(eq(businesses.id, biz.liveBusinessId))
      .limit(1);
  const ids = [biz.id, ...(live && live.id !== biz.id ? [live.id] : [])];
  if (live && biz.livemode === "live") {
    const twins = await tx
      .select({ id: businesses.id })
      .from(businesses)
      .where(eq(businesses.liveBusinessId, live.id));
    ids.push(...twins.map((t) => t.id));
  }
  const idList = sql.join(
    ids.map((id) => sql`${id}::uuid`),
    sql`, `,
  );

  const res = await tx.execute(sql`
    SELECT
      EXISTS (SELECT 1 FROM api_keys WHERE organization_id = ${organizationId}
                AND kind = 'api' AND revoked_at IS NULL) AS api_key,
      EXISTS (SELECT 1 FROM api_keys WHERE organization_id = ${organizationId}
                AND kind = 'api' AND last_used_at IS NOT NULL) AS api_call,
      EXISTS (SELECT 1 FROM webhook_endpoints e
                JOIN webhook_deliveries d ON d.endpoint_id = e.id AND d.status = 'delivered'
                WHERE e.organization_id = ${organizationId}
                  AND (e.business_id IN (${idList}) OR e.business_id IS NULL)) AS webhook,
      EXISTS (SELECT 1 FROM import_runs WHERE business_id IN (${idList})
                AND status IN ('succeeded', 'partially_failed')) AS imported,
      (SELECT count(*) FROM memberships WHERE organization_id = ${organizationId}) AS members
  `);
  const f = (res as unknown as Array<Record<string, unknown>>)[0]!;
  const api = (["api_key", "api_call", "webhook"] as const).map((id) => ({
    id,
    done: f[id] === true,
  }));
  if (!live) return { goLive: null, api, imported: f.imported === true };

  const accounts = await tx
    .select()
    .from(gatewayAccounts)
    .where(and(eq(gatewayAccounts.businessId, live.id), eq(gatewayAccounts.status, "active")));
  const [livePrice] = (await tx.execute(
    sql`SELECT EXISTS (SELECT 1 FROM prices WHERE business_id = ${live.id} AND active) AS p`,
  )) as unknown as Array<{ p: boolean }>;
  const country = (live.address as { country?: string } | null)?.country?.toUpperCase() ?? null;
  let taxId = !!live.taxRegistrationNumber;
  if (!taxId && live.invoiceIssuer === "organization") {
    const [org] = await tx
      .select({ t: organizations.taxRegistrationNumber })
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .limit(1);
    taxId = !!org?.t;
  }
  // The stored shape of emails/config.ts `EmailConfig`; read here so tenancy needs no emails import.
  const email = (live.emailConfig ?? {}) as {
    enabled?: unknown;
    fromName?: unknown;
    replyTo?: unknown;
  };
  const steps: Array<{ id: GoLiveStepId; done: boolean }> = [
    // Asked from the live business, Stage 2 already reads its gateway and prices.
    ...(biz.livemode === "live"
      ? []
      : [
          {
            id: "live_gateway" as const,
            done: accounts.some((a) => handlesCurrency(a, live.defaultCurrency)),
          },
          { id: "live_price" as const, done: livePrice?.p === true },
        ]),
    ...(needsTaxId(country) ? [{ id: "tax_id" as const, done: taxId }] : []),
    // Without a From name, mail goes out under the deployment's name, not the business's.
    {
      id: "sender",
      done: !!email.fromName && !!email.replyTo,
    },
    { id: "brand", done: !!live.logoUrl },
    { id: "team", done: Number(f.members) > 1 },
  ];
  return {
    goLive: { business: live.publicId, country, steps },
    api,
    imported: f.imported === true,
  };
}
