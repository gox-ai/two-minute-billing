/**
 * verify:retention-rules — the cancel flow's offers by reason and by who is cancelling.
 *
 * Rules are checked in order; the first enabled match wins, a rule with no offers shows none,
 * and no match falls back to the default offers. An offer is taken only for the reason that
 * made it. The rule's coupon is refused by coupon boxes. Events, the report and the API
 * (validation, reorder, preview, delete, tenant scope) are checked too.
 */
import { and, eq, sql } from "drizzle-orm";
import { buildApp } from "@/index";
import { withTenant, closeDb } from "@/platform/db";
import { createOrganization, createBusiness } from "@/modules/tenancy/service";
import { createProduct, createPrice } from "@/modules/catalog/service";
import { createCoupon } from "@/modules/coupons/service";
import { createFeature, setPlanEntitlement } from "@/modules/entitlements/service";
import { assignVariant } from "@/modules/retention/rules";
import { createPortalSession } from "@/modules/customer-portal/service";
import { clearPublicRateLimits } from "./lib/rate-limit-reset";
import { businesses, customers, events, retentionEvents, subscriptions } from "@db/schema";

let pass = 0;
let fail = 0;
function ok(label: string, cond: boolean, detail?: unknown) {
  if (cond) {
    pass++;
    console.log("✓", label);
  } else {
    fail++;
    console.log("✗", label, detail === undefined ? "" : JSON.stringify(detail));
  }
}

const app = await buildApp({ logger: false });
await clearPublicRateLimits();
const body = (r: { body: string }) => (r.body ? JSON.parse(r.body) : null);

const org = await createOrganization({ name: "Rules Co" });
const orgId = org.organization.id;
const biz = await createBusiness({
  organizationId: orgId,
  name: "Rules Biz",
  defaultCurrency: "USD",
  livemode: "test",
  timezone: "UTC",
});
const plan = await createProduct({
  organizationId: orgId,
  businessId: biz.id,
  name: "Team",
  kind: "plan",
});
const mk = (amountMinor: number) =>
  createPrice({
    organizationId: orgId,
    businessId: biz.id,
    productId: plan.id,
    type: "recurring",
    model: "flat",
    currency: "USD",
    amountMinor,
    interval: "month",
  });
const team = await mk(4900);
const lite = await mk(1900);
await createCoupon({
  organizationId: orgId,
  businessId: biz.id,
  code: "STAY30",
  kind: "percentage",
  percentOffBps: 3000,
  durationType: "repeating",
  durationInPeriods: 3,
});
await createCoupon({
  organizationId: orgId,
  businessId: biz.id,
  code: "WELCOME10",
  kind: "percentage",
  percentOffBps: 1000,
  durationType: "forever",
});

const op = (
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  payload?: object,
  secret = org.secret,
) =>
  app.inject({
    method,
    url: `/v1/businesses/${biz.publicId}${path}`,
    headers: {
      authorization: `Bearer ${secret}`,
      ...(method !== "GET" ? { "idempotency-key": crypto.randomUUID() } : {}),
    },
    ...(payload ? { payload } : {}),
  });

const address = {
  line1: "1 Market St",
  city: "San Francisco",
  state: "California",
  state_code: "CA",
  postal_code: "94105",
  country: "US",
  first_name: "Sam",
  last_name: "Rivera",
};
const buyer = async (email: string) => {
  const mint = body(
    await app.inject({
      method: "POST",
      url: `/v1/businesses/${biz.publicId}/checkout_sessions`,
      headers: { authorization: `Bearer ${org.secret}`, "idempotency-key": crypto.randomUUID() },
      payload: { price: team.publicId },
    }),
  ) as { token: string };
  const as = (path: string, payload: object) =>
    app.inject({
      method: "POST",
      url: path,
      headers: { authorization: `Bearer ${mint.token}`, "idempotency-key": crypto.randomUUID() },
      payload,
    });
  await as("/checkout/v1/customer", { email, address });
  const done = body(await as("/checkout/v1/complete", { token: "tok_4242" })) as {
    subscription_id: string;
    customer_id: string;
  };
  const [cus] = await withTenant(orgId, (tx) =>
    tx.select().from(customers).where(eq(customers.publicId, done.customer_id)),
  );
  const session = await createPortalSession({
    organizationId: orgId,
    businessId: biz.id,
    customerId: cus!.id,
  });
  const ex = body(
    await app.inject({
      method: "POST",
      url: "/portal/v1/session",
      headers: { authorization: `Bearer ${session.accessToken}` },
    }),
  ) as { token: string };
  return { sub: done.subscription_id, token: ex.token, customerId: cus!.id };
};
type Buyer = Awaited<ReturnType<typeof buyer>>;
const portal = (token: string, method: "GET" | "POST", url: string, payload?: object) =>
  app.inject({
    method,
    url,
    headers: {
      authorization: `Bearer ${token}`,
      ...(method !== "GET" ? { "idempotency-key": crypto.randomUUID() } : {}),
    },
    ...(payload ? { payload } : {}),
  });
type Flow = {
  reason: string;
  reason_first: boolean;
  rule: string | null;
  offers: Array<{ offer: string; summary?: string }>;
  reasons: Array<{ code: string }>;
};
const flow = async (b: Buyer, reason?: string): Promise<Flow> =>
  body(
    await portal(
      b.token,
      "GET",
      `/portal/v1/subscriptions/${b.sub}/cancel_flow${reason ? `?reason_code=${reason}` : ""}`,
    ),
  );
const kinds = (f: Flow) =>
  f.offers
    .map((o) => o.offer)
    .sort()
    .join(",");
const take = (b: Buyer, payload: object) =>
  portal(b.token, "POST", `/portal/v1/subscriptions/${b.sub}/retention_offer`, payload);
const setConfig = (cfg: Record<string, unknown>) =>
  withTenant(orgId, (tx) =>
    tx.update(businesses).set({ storefrontConfig: cfg }).where(eq(businesses.id, biz.id)),
  );
const retEvents = (customerId: string) =>
  withTenant(orgId, (tx) =>
    tx.select().from(retentionEvents).where(eq(retentionEvents.customerId, customerId)),
  );

// ── Reason categories ───────────────────────────────────────────────────────
const offered = body(
  await op("GET", "/reason_codes?applies_to=subscription_cancellation&offered=true"),
);
const byCode = new Map(
  (offered.data as Array<{ code: string; category: string | null }>).map((r) => [r.code, r]),
);
ok(
  "defaults carry categories (pricing_high → pricing)",
  byCode.get("pricing_high")?.category === "pricing",
);
ok(
  "defaults include a competitor reason",
  byCode.get("switched_competitor")?.category === "competitor",
);
const own = await op("POST", "/reason_codes", {
  applies_to: "refund",
  code: "dup_charge",
  label: "Charged twice",
  category: "support",
});
ok(
  "a reason code takes a category",
  own.statusCode === 201 && body(own).category === "support",
  body(own),
);
ok(
  "an unknown category → 400",
  (
    await op("POST", "/reason_codes", {
      applies_to: "refund",
      code: "x_y",
      label: "X",
      category: "money",
    })
  ).statusCode === 400,
);

// ── Validation ──────────────────────────────────────────────────────────────
const bad = async (label: string, payload: object) => {
  const r = await op("POST", "/retention_rules", payload);
  ok(label, r.statusCode === 400, body(r));
};
await bad("rule: unknown coupon → 400", { name: "x", offers: { discount: { coupon: "NOPE" } } });
await bad("rule: unknown price → 400", {
  name: "x",
  offers: { downgrade: { price: "price_nope" } },
});
await bad("rule: unknown condition key → 400", { name: "x", conditions: { country: ["US"] } });
await bad("rule: gte not below lt → 400", {
  name: "x",
  conditions: { months_subscribed: { gte: 6, lt: 6 } },
});
await bad("rule: money range without currency → 400", {
  name: "x",
  conditions: { mrr: { gte_minor: 100 } },
});
await bad("rule: javascript: contact URL → 400", {
  name: "x",
  offers: { contact: { url: "javascript:alert(1)" } },
});

// ── Rules ───────────────────────────────────────────────────────────────────
const create = async (payload: object) => {
  const r = await op("POST", "/retention_rules", payload);
  if (r.statusCode !== 201) console.log("  create failed:", r.body);
  return body(r) as { id: string; position: number };
};
const rPrice = await create({
  name: "Price or competitor",
  conditions: { reason_categories: ["pricing", "competitor"] },
  offers: { discount: { coupon: "STAY30" }, downgrade: { price: lite.publicId } },
});
const rTrying = await create({
  name: "Just trying",
  conditions: { reason_codes: ["trying_out"] },
  offers: {},
});
const rLoyal = await create({
  name: "Loyal",
  conditions: { months_subscribed: { gte: 6 } },
  offers: { pause: { months: 2, customer_chooses: false } },
});
ok(
  "rules are created in order",
  rPrice.position === 0 && rTrying.position === 1 && rLoyal.position === 2,
);

// Default offers: a contact link only. Reason off: rules by reason still ask it.
await setConfig({
  allow_cancel_subscription: true,
  cancel_timing: "end_of_term",
  cancel_reason: "off",
  retention_contact_url: "https://help.example.com/contact",
});
const a = await buyer("rules-a@example.com");
const f0 = await flow(a);
ok(
  "reason off + a rule by reason → the reason is asked (optional)",
  f0.reason === "optional" && f0.reasons.length > 0,
  f0,
);
ok("reason_first is true", f0.reason_first === true);
ok("no reason yet → default offers", f0.rule === null && kinds(f0) === "contact", f0);

const fPrice = await flow(a, "pricing_high");
ok(
  "pricing reason → the price rule's offers",
  fPrice.rule === rPrice.id && kinds(fPrice) === "discount,downgrade",
  fPrice,
);
ok(
  "the discount says what it is, not its code",
  fPrice.offers.some(
    (o) => o.offer === "discount" && o.summary === "30% off on your next 3 payments",
  ),
  fPrice.offers,
);
const fComp = await flow(a, "switched_competitor");
ok("competitor reason → the same rule", fComp.rule === rPrice.id);
const fTry = await flow(a, "trying_out");
ok("a rule with no offers → no offers", fTry.rule === rTrying.id && fTry.offers.length === 0, fTry);
const fOther = await flow(a, "complicated_to_use");
ok("no rule matches → default offers", fOther.rule === null && kinds(fOther) === "contact", fOther);

ok(
  "an offer the reason did not get → 409",
  (await take(a, { offer: "discount", reason_code: "complicated_to_use" })).statusCode === 409,
);
const accepted = await take(a, { offer: "discount", reason_code: "pricing_high" });
ok("the pricing reason's discount is taken", accepted.statusCode === 200, body(accepted));
const aSub = (
  await withTenant(orgId, (tx) =>
    tx.select().from(subscriptions).where(eq(subscriptions.publicId, a.sub)),
  )
)[0]!;
const aEv = await retEvents(a.customerId);
const took = aEv.find((e) => e.kind === "offer_accepted");
const [rPriceRow] = await withTenant(orgId, (tx) =>
  tx.execute<{ id: string }>(
    sql`select id::text as id from retention_rules where public_id = ${rPrice.id}`,
  ),
);
ok("the save names its rule", took?.ruleId === rPriceRow?.id, took);
// MRR before the discount (Team 49.00/month); the discount's cost is kept apart.
ok(
  "the save keeps the MRR before the discount",
  took?.mrrMinor === 4900 && took?.currency === "USD",
  took,
);
ok("the discount's monthly cost = 30% of MRR", took?.discountMrrMinor === 1470, took);
ok("the coupon is on the subscription (MRR now discounted)", Number(aSub.mrr) === 3430, aSub.mrr);
ok(
  "one flow_started for repeated loads",
  aEv.filter((e) => e.kind === "flow_started").length === 1,
);
const [outbound] = await withTenant(orgId, (tx) =>
  tx
    .select()
    .from(events)
    .where(
      and(eq(events.businessId, biz.id), eq(events.type, "subscription_retention_offer_accepted")),
    ),
);
const outData = outbound?.data as
  | { retention?: { offer?: string; rule?: string; reason_code?: string } }
  | undefined;
ok(
  "webhook event subscription_retention_offer_accepted carries offer, reason and rule",
  outData?.retention?.offer === "discount" &&
    outData.retention.rule === rPrice.id &&
    outData.retention.reason_code === "pricing_high",
  outbound?.data,
);

// The rule's coupon is not for coupon boxes.
await withTenant(orgId, (tx) =>
  tx.update(businesses).set({ allowCustomerCoupons: true }).where(eq(businesses.id, biz.id)),
);
const b = await buyer("rules-b@example.com");
const typed = await portal(b.token, "POST", `/portal/v1/subscriptions/${b.sub}/coupon`, {
  code: "STAY30",
});
ok("portal coupon box refuses a rule's coupon", typed.statusCode === 400, body(typed));
const other = await portal(b.token, "POST", `/portal/v1/subscriptions/${b.sub}/coupon`, {
  code: "WELCOME10",
});
ok("another coupon still applies", other.statusCode === 200, body(other));

// ── Conditions ──────────────────────────────────────────────────────────────
const c = await buyer("rules-c@example.com");
await withTenant(orgId, (tx) =>
  tx
    .update(subscriptions)
    .set({ startedAt: new Date(Date.now() - 200 * 86_400_000) })
    .where(eq(subscriptions.publicId, c.sub)),
);
const fLoyal = await flow(c);
ok(
  "6+ months subscribed → the loyal rule (pause)",
  fLoyal.rule === rLoyal.id && kinds(fLoyal) === "pause",
  fLoyal,
);
ok("a matching earlier rule still wins", (await flow(c, "pricing_high")).rule === rPrice.id);

await op("PATCH", `/retention_rules/${rPrice.id}`, { enabled: false });
ok("a disabled rule is skipped", (await flow(c, "pricing_high")).rule === rLoyal.id);
await op("PATCH", `/retention_rules/${rPrice.id}`, { enabled: true });

const rPaid = await create({
  name: "Big spender",
  conditions: {
    total_paid: { gte_minor: 4000, currency: "usd" },
    customer_metadata: { tier: "gold" },
  },
  offers: { contact: { url: "https://help.example.com/vip" } },
});
const d = await buyer("rules-d@example.com");
await op("POST", "/retention_rules/reorder", { ids: [rPaid.id, rPrice.id, rTrying.id, rLoyal.id] });
ok("metadata not set → no match", (await flow(d)).rule === null);
await withTenant(orgId, (tx) =>
  tx
    .update(customers)
    .set({ metadata: { tier: "gold" } })
    .where(eq(customers.id, d.customerId)),
);
ok("paid 49.00 ≥ 40.00 USD + metadata → match", (await flow(d)).rule === rPaid.id);
await op("PATCH", `/retention_rules/${rPaid.id}`, {
  conditions: {
    total_paid: { gte_minor: 4000, currency: "EUR" },
    customer_metadata: { tier: "gold" },
  },
});
ok("another currency → no match", (await flow(d)).rule === null);
await op("PATCH", `/retention_rules/${rPaid.id}`, {
  conditions: {
    mrr: { lt_minor: 5000, currency: "USD" },
    plans: [plan.publicId],
    billing_periods: ["month"],
  },
});
ok("MRR below 50.00 + plan + monthly → match", (await flow(d)).rule === rPaid.id);
await op("PATCH", `/retention_rules/${rPaid.id}`, { conditions: { billing_periods: ["year"] } });
ok("yearly only → no match on a monthly plan", (await flow(d)).rule === null);

// ── Reorder, preview, list ──────────────────────────────────────────────────
ok(
  "reorder without every id → 400",
  (await op("POST", "/retention_rules/reorder", { ids: [rPrice.id] })).statusCode === 400,
);
const list = body(await op("GET", "/retention_rules")) as { data: Array<{ id: string }> };
ok(
  "list follows the order",
  list.data.map((r) => r.id).join() === [rPaid.id, rPrice.id, rTrying.id, rLoyal.id].join(),
);
const pv = await op("POST", "/retention_rules/preview", {
  subscription: c.sub,
  reason_code: "trying_out",
});
ok(
  "preview: the rule and offers for a subscription + reason",
  body(pv)?.rule === rTrying.id && body(pv).offers.length === 0,
  body(pv),
);
ok(
  "preview: unknown subscription → 404",
  (await op("POST", "/retention_rules/preview", { subscription: "sub_nope" })).statusCode === 404,
);

// ── Cancel: reason, comment, rule ───────────────────────────────────────────
const cancelled = await portal(c.token, "POST", `/portal/v1/subscriptions/${c.sub}/cancel`, {
  end_of_term: true,
  reason_code: "trying_out",
  reason: "Only needed it for one project",
  offers_shown: false,
});
ok("the cancel succeeds", cancelled.statusCode === 200, body(cancelled));
const cEv = (await retEvents(c.customerId)).find((e) => e.kind === "cancelled");
ok("the cancel keeps the comment", cEv?.comment === "Only needed it for one project", cEv);
ok("the cancel names the rule its reason matched", cEv?.ruleId != null, cEv);

// ── Report ──────────────────────────────────────────────────────────────────
const today = new Date().toISOString().slice(0, 10);
const rep = await op("GET", `/portal_report?start=${today}&end=${today}`);
const ret = body(rep)?.retention as {
  opened: number;
  saved_mrr_minor: number;
  discount_mrr_minor: number;
  net_saved_mrr_minor: number;
  rules: Array<{ rule: string | null; name: string | null; saved: number; started: number }>;
};
ok("report answers 200", rep.statusCode === 200, body(rep));
ok("report counts opened flows", (ret?.opened ?? 0) >= 3, ret);
const priceLine = ret?.rules.find((r) => r.rule === rPrice.id);
ok(
  "report: saves by rule",
  priceLine?.saved === 1 && priceLine.name === "Price or competitor",
  ret?.rules,
);
ok(
  "report: net saved MRR = saved − discount",
  ret?.saved_mrr_minor === 4900 &&
    ret.net_saved_mrr_minor === ret.saved_mrr_minor - ret.discount_mrr_minor &&
    ret.discount_mrr_minor > 0,
  ret,
);

// ── P2: lost benefits, free wording, session override, staff, activity ───────
const seats = await createFeature({
  organizationId: orgId,
  businessId: biz.id,
  key: "seats",
  name: "Seats",
  type: "quota",
  unit: "users",
});
const sso = await createFeature({
  organizationId: orgId,
  businessId: biz.id,
  key: "sso",
  name: "Single sign-on",
  type: "switch",
});
await setPlanEntitlement({
  organizationId: orgId,
  businessId: biz.id,
  productId: plan.id,
  featureId: seats.id,
  value: "10",
});
await setPlanEntitlement({
  organizationId: orgId,
  businessId: biz.id,
  productId: plan.id,
  featureId: sso.id,
  value: "true",
});
const e2 = await buyer("rules-e@example.com");
ok(
  "lost benefits off by default",
  ((await flow(e2)) as Flow & { lost_benefits: string[] }).lost_benefits.length === 0,
);
await setConfig({
  allow_cancel_subscription: true,
  cancel_timing: "end_of_term",
  cancel_reason: "off",
  retention_contact_url: "https://help.example.com/contact",
  cancel_show_lost_benefits: true,
});
const lb = ((await flow(e2)) as Flow & { lost_benefits: string[] }).lost_benefits;
ok(
  "lost benefits list the plan's features",
  lb.includes("Seats: 10 users") && lb.includes("Single sign-on"),
  lb,
);

await createCoupon({
  organizationId: orgId,
  businessId: biz.id,
  code: "FREE2",
  kind: "percentage",
  percentOffBps: 10_000,
  durationType: "repeating",
  durationInPeriods: 2,
});
await op("PATCH", `/retention_rules/${rTrying.id}`, { offers: { discount: { coupon: "FREE2" } } });
ok(
  "a 100% coupon reads as free",
  (await flow(e2, "trying_out")).offers.some((o) => o.summary === "Your next 2 payments are free"),
);

// The merchant app's override on the portal session.
const mintSession = async (customerId: string, retention: object) => {
  const [cus] = await withTenant(orgId, (tx) =>
    tx.select().from(customers).where(eq(customers.id, customerId)),
  );
  return app.inject({
    method: "POST",
    url: `/v1/businesses/${biz.publicId}/customers/${cus!.publicId}/portal_sessions`,
    headers: { authorization: `Bearer ${org.secret}`, "idempotency-key": crypto.randomUUID() },
    payload: { retention },
  });
};
const exchange = async (mint: { body: string }) =>
  (
    body(
      await app.inject({
        method: "POST",
        url: "/portal/v1/session",
        headers: { authorization: `Bearer ${body(mint).token}` },
      }),
    ) as { token: string }
  ).token;
ok(
  "session override: unknown coupon → 400",
  (await mintSession(e2.customerId, { coupon: "NOPE" })).statusCode === 400,
);
const skipMint = await mintSession(e2.customerId, { skip_offers: true });
ok(
  "session override is accepted and echoed",
  skipMint.statusCode === 201 && body(skipMint).retention?.skip_offers === true,
  body(skipMint),
);
const skipFlow = await flow({ ...e2, token: await exchange(skipMint) }, "pricing_high");
ok("skip_offers → no offers", skipFlow.offers.length === 0, skipFlow);
const couponMint = await mintSession(e2.customerId, { coupon: "FREE2" });
const couponBuyer = { ...e2, token: await exchange(couponMint) };
const couponFlow = await flow(couponBuyer, "complicated_to_use");
ok(
  "session coupon → it is the discount offer",
  couponFlow.offers.some(
    (o) => o.offer === "discount" && o.summary === "Your next 2 payments are free",
  ),
  couponFlow,
);
{
  const d = couponFlow.offers.find((o) => o.offer === "discount") as
    | Record<string, unknown>
    | undefined;
  ok(
    "discount offer carries its figures (free, 2 payments, today's price)",
    d?.free === true && d?.payments === 2 && typeof d?.price_minor === "number",
    d,
  );
  const f = couponFlow as unknown as Record<string, unknown>;
  ok(
    "flow carries the period, today and the timezone",
    typeof f.interval === "string" && typeof f.today === "string" && "timezone" in f,
    f,
  );
  ok("flow carries months subscribed", typeof f.months_subscribed === "number", f);
}
const noteMint = await mintSession(e2.customerId, { note: "You built 42 reports." });
const noteFlow = (await flow(
  { ...e2, token: await exchange(noteMint) },
  "complicated_to_use",
)) as unknown as { note?: string | null };
ok("session note → the flow shows it", noteFlow.note === "You built 42 reports.", noteFlow);
ok(
  "session note over 120 characters → 400",
  (await mintSession(e2.customerId, { note: "x".repeat(121) })).statusCode === 400,
);

// Staff: the same offers, without the portal's cancel switch.
await setConfig({ allow_cancel_subscription: false });
const staffOffers = await op(
  "GET",
  `/subscriptions/${e2.sub}/retention_offers?reason_code=pricing_high`,
);
ok(
  "staff: offers for a reason, with portal cancel off",
  staffOffers.statusCode === 200 &&
    body(staffOffers).rule === rPrice.id &&
    body(staffOffers).offers.length === 2,
  body(staffOffers),
);
const staffTake = await op("POST", `/subscriptions/${e2.sub}/retention_offer`, {
  offer: "discount",
  reason_code: "pricing_high",
});
ok("staff: take the discount for the customer", staffTake.statusCode === 200, body(staffTake));
const staffEvents = await withTenant(orgId, (tx) =>
  tx
    .select()
    .from(events)
    .where(
      and(eq(events.businessId, biz.id), eq(events.type, "subscription_retention_offer_accepted")),
    ),
);
ok(
  "staff: the event says staff took it",
  staffEvents.some((x) => (x.data as { retention?: { by?: string } }).retention?.by === "staff"),
);
ok(
  "staff: unknown subscription → 404",
  (await op("GET", "/subscriptions/sub_nope/retention_offers")).statusCode === 404,
);
await setConfig({
  allow_cancel_subscription: true,
  cancel_timing: "end_of_term",
  cancel_reason: "optional",
});

// Activity.
const act = await op(
  "GET",
  `/retention_events?start=${new Date().toISOString().slice(0, 10)}&end=${new Date().toISOString().slice(0, 10)}`,
);
const actData = body(act)?.data as Array<{
  kind: string;
  outcome: string;
  comment: string | null;
  customer: { email: string };
  rule_name: string | null;
}>;
ok("activity answers 200", act.statusCode === 200, body(act));
ok(
  "activity: a taken offer is pending during the hold",
  actData?.some(
    (x) =>
      x.kind === "offer_accepted" &&
      x.outcome === "pending" &&
      x.rule_name === "Price or competitor",
  ),
  actData,
);
ok(
  "activity: the cancel with its comment and customer",
  actData?.some(
    (x) =>
      x.outcome === "cancelled" &&
      x.comment === "Only needed it for one project" &&
      x.customer.email === "rules-c@example.com",
  ),
);
ok(
  "activity: a bad date → 400",
  (await op("GET", "/retention_events?start=2026-1-1&end=2026-01-02")).statusCode === 400,
);

// ── P3: experiments, competitor question, titles, cancel flow page ─────────
ok(
  "experiment arms are fixed per subscription",
  assignVariant("s1", "r1", { contact: { url: "https://x.example.com" } }, { control_percent: 30 })
    .variant === assignVariant("s1", "r1", {}, { control_percent: 30 }).variant,
);
const arms = { a: 0, b: 0, control: 0 };
for (let i = 0; i < 2000; i++) {
  const v = assignVariant(
    `sub-${i}`,
    "rule-x",
    {},
    { control_percent: 20, variant_b: { percent: 50, offers: {} } },
  ).variant!;
  arms[v]++;
}
ok(
  "arms split as set: ~20% control, the rest ~half b",
  arms.control > 300 && arms.control < 500 && arms.b > 650 && arms.b < 950,
  arms,
);
await bad("experiment: control over 50% → 400", { name: "x", experiment: { control_percent: 60 } });
await bad("experiment: unknown coupon in variant b → 400", {
  name: "x",
  experiment: { variant_b: { percent: 50, offers: { discount: { coupon: "NOPE" } } } },
});

await setConfig({
  allow_cancel_subscription: true,
  cancel_timing: "end_of_term",
  cancel_reason: "optional",
  cancel_competitors: ["Rival One", "Rival Two"],
  cancel_copy: { reason_title: "Before you leave, tell us why" },
});
await op("PATCH", `/retention_rules/${rPrice.id}`, {
  experiment: {
    control_percent: 50,
    variant_b: { percent: 50, offers: { contact: { url: "https://help.example.com/b" } } },
  },
});
const g = await buyer("rules-g@example.com");
const gFlow = (await flow(g, "switched_competitor")) as Omit<Flow, "reasons"> & {
  competitors: string[];
  copy: { reason_title: string | null };
  reasons: Array<{ code: string; category: string | null }>;
};
ok(
  "flow lists the competitors",
  gFlow.competitors.join() === "Rival One,Rival Two",
  gFlow.competitors,
);
ok(
  "flow carries the business's title",
  gFlow.copy.reason_title === "Before you leave, tell us why",
);
ok(
  "flow reasons carry their category",
  gFlow.reasons.some((r) => r.code === "switched_competitor" && r.category === "competitor"),
);
const [gSub] = await withTenant(orgId, (tx) =>
  tx.select().from(subscriptions).where(eq(subscriptions.publicId, g.sub)),
);
const [gRule] = await withTenant(orgId, (tx) =>
  tx.execute<{ id: string }>(
    sql`select id::text as id from retention_rules where public_id = ${rPrice.id}`,
  ),
);
const expected = assignVariant(
  gSub!.id,
  gRule!.id,
  { discount: { coupon: "STAY30" } },
  {
    control_percent: 50,
    variant_b: { percent: 50, offers: { contact: { url: "https://help.example.com/b" } } },
  },
);
const gKinds = kinds(gFlow as unknown as Flow);
ok(
  "the flow shows the subscription's arm",
  expected.variant === "control"
    ? gKinds === ""
    : expected.variant === "b"
      ? gKinds === "contact"
      : gKinds === "discount,downgrade",
  { expected: expected.variant, gKinds },
);
const gViewed = (await retEvents(g.customerId)).find((e) => e.kind === "offers_viewed");
ok("offers_viewed records the arm", gViewed?.variant === expected.variant, gViewed);
const gCancel = await portal(g.token, "POST", `/portal/v1/subscriptions/${g.sub}/cancel`, {
  end_of_term: true,
  reason_code: "switched_competitor",
  competitor: "rival one",
});
ok("cancel with a competitor", gCancel.statusCode === 200, body(gCancel));
const gEv = (await retEvents(g.customerId)).find((e) => e.kind === "cancelled");
ok("the competitor is stored as the business wrote it", gEv?.competitor === "Rival One", gEv);
ok("the cancel records the arm", gEv?.variant === expected.variant, gEv);
const repToday = new Date().toISOString().slice(0, 10);
const rep3 = body(await op("GET", `/portal_report?start=${repToday}&end=${repToday}`))
  ?.retention as {
  experiments: Array<{
    rule: string;
    arms: Array<{ variant: string; saw: number; cancelled: number }>;
  }>;
  competitors: Array<{ competitor: string; cancelled: number }>;
};
const expRow = rep3?.experiments.find((x) => x.rule === rPrice.id);
ok(
  "report: the experiment by arm",
  !!expRow && expRow.arms.find((a) => a.variant === expected.variant)?.cancelled === 1,
  rep3?.experiments,
);
ok(
  "report: competitors",
  rep3?.competitors.some((c) => c.competitor === "Rival One" && c.cancelled === 1),
  rep3?.competitors,
);
await op("PATCH", `/retention_rules/${rPrice.id}`, { experiment: null });
// No list: the customer types the product.
await setConfig({
  allow_cancel_subscription: true,
  cancel_timing: "end_of_term",
  cancel_reason: "optional",
});
const k = await buyer("rules-k@example.com");
ok(
  "no list: the flow lists no competitors",
  ((await flow(k, "switched_competitor")) as unknown as { competitors: string[] }).competitors
    .length === 0,
);
await portal(k.token, "POST", `/portal/v1/subscriptions/${k.sub}/cancel`, {
  end_of_term: true,
  reason_code: "switched_competitor",
  competitor: "  Typed   Product ",
});
ok(
  "no list: the typed product is stored, tidied",
  (await retEvents(k.customerId)).find((e) => e.kind === "cancelled")?.competitor ===
    "Typed Product",
);

// The cancel flow on its own page, for TMB.cancelFlow.
const h = await buyer("rules-h@example.com");
const [hCus] = await withTenant(orgId, (tx) =>
  tx.select().from(customers).where(eq(customers.id, h.customerId)),
);
const cfLink = await app.inject({
  method: "POST",
  url: `/v1/businesses/${biz.publicId}/customers/${hCus!.publicId}/portal_sessions`,
  headers: { authorization: `Bearer ${org.secret}`, "idempotency-key": crypto.randomUUID() },
  payload: { action: "cancel_flow", object: h.sub },
});
ok(
  "a cancel_flow link opens the cancel flow page",
  cfLink.statusCode === 201 && body(cfLink).forward_url === `/portal/cancel?sub=${h.sub}`,
  body(cfLink),
);
const js = await app.inject({ method: "GET", url: "/js/v1/embed.js" });
ok(
  "the loader offers TMB.cancelFlow.open and .mount",
  js.body.includes("window.TMB.cancelFlow") && js.body.includes('mount(t, o, "cancel_flow")'),
);

// Cancel only in the business's app: the portal hides Cancel, a cancel-flow link still works.
const cancelCfg = {
  allow_cancel_subscription: true,
  cancel_timing: "end_of_term",
  cancel_reason: "optional",
};
await setConfig({ ...cancelCfg, cancel_in_portal: false });
const subRow = async (token: string) =>
  (
    body(await portal(token, "GET", "/portal/v1/subscriptions")) as {
      data: Array<{ id: string; actions?: { cancel: unknown } }>;
    }
  ).data.find((x) => x.id === h.sub);
ok("app only: the portal shows no Cancel", (await subRow(h.token))?.actions?.cancel === null);
ok(
  "app only: the portal's cancel flow → 403",
  (await portal(h.token, "GET", `/portal/v1/subscriptions/${h.sub}/cancel_flow`)).statusCode ===
    403,
);
ok(
  "app only: the portal's cancel → 403",
  (await portal(h.token, "POST", `/portal/v1/subscriptions/${h.sub}/cancel`, {})).statusCode ===
    403,
);
const cancelLinkMint = await app.inject({
  method: "POST",
  url: `/v1/businesses/${biz.publicId}/customers/${hCus!.publicId}/portal_sessions`,
  headers: { authorization: `Bearer ${org.secret}`, "idempotency-key": crypto.randomUUID() },
  payload: { action: "cancel_subscription", object: h.sub },
});
ok(
  "app only: a cancel_subscription link opens the portal home",
  cancelLinkMint.statusCode === 201 && !body(cancelLinkMint).forward_url,
  body(cancelLinkMint),
);
const cfMint = await app.inject({
  method: "POST",
  url: `/v1/businesses/${biz.publicId}/customers/${hCus!.publicId}/portal_sessions`,
  headers: { authorization: `Bearer ${org.secret}`, "idempotency-key": crypto.randomUUID() },
  payload: { action: "cancel_flow", object: h.sub },
});
const cfToken = await exchange(cfMint);
ok("app only: the cancel-flow link shows Cancel", (await subRow(cfToken))?.actions?.cancel != null);
ok(
  "app only: the cancel-flow link opens the flow",
  (await portal(cfToken, "GET", `/portal/v1/subscriptions/${h.sub}/cancel_flow`)).statusCode ===
    200,
);
const cfCancel = await portal(cfToken, "POST", `/portal/v1/subscriptions/${h.sub}/cancel`, {});
ok("app only: the cancel-flow link cancels", cfCancel.statusCode === 200, body(cfCancel));
await setConfig(cancelCfg);

// Preview from the dashboard: the real flow, and nothing changes (0577).
await setConfig({ ...cancelCfg, allow_cancel_subscription: false });
const pvb = await buyer("rules-preview@example.com");
const pvMint = await op("POST", "/retention_rules/preview_session", { subscription: pvb.sub });
ok(
  "preview session → 200 with a link",
  pvMint.statusCode === 200 && /\/portal\/s\/pstk_/.test(body(pvMint).url ?? ""),
  body(pvMint),
);
const pvToken = (
  body(
    await app.inject({
      method: "POST",
      url: "/portal/v1/session",
      headers: { authorization: `Bearer ${String(body(pvMint).url).split("/portal/s/")[1]}` },
    }),
  ) as { token: string }
).token;
const pvMe = body(await portal(pvToken, "GET", "/portal/v1/me")) as { preview?: boolean };
ok("preview: /me says preview", pvMe.preview === true, pvMe);
const eventsBefore = (await retEvents(pvb.customerId)).length;
const pvFlow = await portal(
  pvToken,
  "GET",
  `/portal/v1/subscriptions/${pvb.sub}/cancel_flow?reason_code=pricing_high`,
);
ok("preview: the flow opens even with cancelling off", pvFlow.statusCode === 200, body(pvFlow));
const pvTake = await portal(
  pvToken,
  "POST",
  `/portal/v1/subscriptions/${pvb.sub}/retention_offer`,
  {
    offer: "discount",
    reason_code: "pricing_high",
  },
);
ok(
  "preview: taking an offer answers as done",
  pvTake.statusCode === 200 && body(pvTake).preview === true,
  body(pvTake),
);
const pvCancel = await portal(pvToken, "POST", `/portal/v1/subscriptions/${pvb.sub}/cancel`, {});
ok(
  "preview: cancel answers as done",
  pvCancel.statusCode === 200 && body(pvCancel).preview === true,
  body(pvCancel),
);
const [pvRow] = await withTenant(orgId, (tx) =>
  tx.select().from(subscriptions).where(eq(subscriptions.publicId, pvb.sub)),
);
ok(
  "preview: the subscription did not change",
  pvRow?.status === "active" && !pvRow?.cancelAtPeriodEnd,
  { status: pvRow?.status, cancelAtPeriodEnd: pvRow?.cancelAtPeriodEnd },
);
ok("preview: nothing recorded", (await retEvents(pvb.customerId)).length === eventsBefore);
const pvOther = await portal(pvToken, "POST", `/portal/v1/subscriptions/${pvb.sub}/pause`, {});
ok("preview: any other change → 403", pvOther.statusCode === 403, body(pvOther));
const pvSession = String(body(pvMint).url).split("/portal/s/")[1];
const pvFrame = body(
  await app.inject({ method: "GET", url: `/storefront/v1/frame_ancestor?credential=${pvSession}` }),
) as { frame_ancestor: string | null };
ok("preview: the dashboard may frame it", typeof pvFrame.frame_ancestor === "string", pvFrame);
ok(
  "preview session: unknown subscription → 404",
  (await op("POST", "/retention_rules/preview_session", { subscription: "sub_nope" }))
    .statusCode === 404,
);
await setConfig(cancelCfg);

// ── Tenant scope, delete ────────────────────────────────────────────────────
const org2 = await createOrganization({ name: "Other Co" });
ok(
  "another organization cannot read the rules",
  (await op("GET", "/retention_rules", undefined, org2.secret)).statusCode === 404,
);
ok("delete → 204", (await op("DELETE", `/retention_rules/${rPaid.id}`)).statusCode === 204);
ok("deleted → 404", (await op("GET", `/retention_rules/${rPaid.id}`)).statusCode === 404);

// ── Staff-only reasons ──────────────────────────────────────────────────────
// Last: once the business has cancellation codes of its own, the defaults stop.
const custReason = await op("POST", "/reason_codes", {
  applies_to: "subscription_cancellation",
  code: "pricing_high",
  label: "Pricing was high",
  category: "pricing",
});
const staffReason = await op("POST", "/reason_codes", {
  applies_to: "subscription_cancellation",
  code: "payment_method_unavailable",
  label: "Payment method unavailable",
  staff_only: true,
});
ok(
  "a cancellation reason takes staff_only",
  custReason.statusCode === 201 &&
    body(custReason).staff_only === false &&
    staffReason.statusCode === 201 &&
    body(staffReason).staff_only === true,
  [body(custReason), body(staffReason)],
);
const staffOffered = body(
  await op("GET", "/reason_codes?applies_to=subscription_cancellation&offered=true"),
).data as Array<{ code: string; staff_only: boolean }>;
ok(
  "the team's picker offers both, marked",
  staffOffered.map((r) => `${r.code}:${r.staff_only}`).join(",") ===
    "pricing_high:false,payment_method_unavailable:true",
  staffOffered,
);
const e = await buyer("rules-e@example.com");
const eFlow = await flow(e);
ok(
  "the customer's cancel flow leaves the staff-only reason out",
  eFlow.reasons.map((r) => r.code).join(",") === "pricing_high",
  eFlow.reasons,
);
const staffPick = await portal(e.token, "POST", `/portal/v1/subscriptions/${e.sub}/cancel`, {
  reason_code: "payment_method_unavailable",
});
ok(
  "the customer cannot cancel with a staff-only reason → 400",
  staffPick.statusCode === 400,
  body(staffPick),
);
const flipped = await op("PATCH", `/reason_codes/${body(staffReason).id}`, { staff_only: false });
ok("staff_only can be turned off", body(flipped).staff_only === false, body(flipped));
ok(
  "then the customer's flow offers it",
  (await flow(e)).reasons.some((r) => r.code === "payment_method_unavailable"),
);

console.log(`\n${pass} passed, ${fail} failed`);
await app.close();
await closeDb();
process.exit(fail ? 1 : 0);
