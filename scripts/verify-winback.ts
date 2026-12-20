/**
 * verify:winback — win-back offers for customers who cancelled or whose subscription ended.
 *
 * No offer while the customer has a live subscription. In term: the first matching offer is
 * shown once (one grant, its validity fixed), claiming it undoes the cancel and applies the
 * coupon, and the customer gets no other offer during the wait. Ended: the claim returns the
 * restart checkout with the coupon, and paying it marks the claim. Validation, the portal
 * switch, the link action, the report, reorder, delete and tenant scope are checked too.
 */
import { and, desc, eq } from "drizzle-orm";
import { buildApp } from "@/index";
import { withTenant, closeDb } from "@/platform/db";
import { createOrganization, createBusiness } from "@/modules/tenancy/service";
import { createProduct, createPrice } from "@/modules/catalog/service";
import { createCoupon } from "@/modules/coupons/service";
import { createPortalSession } from "@/modules/customer-portal/service";
import { clearPublicRateLimits } from "./lib/rate-limit-reset";
import { loadFacts } from "@/modules/notifications/facts";
import { businesses, customers, events, subscriptions, winbackGrants } from "@db/schema";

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

const org = await createOrganization({ name: "Winback Co" });
const orgId = org.organization.id;
const biz = await createBusiness({
  organizationId: orgId,
  name: "Winback Biz",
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
  return { sub: done.subscription_id, token: ex.token, customerId: cus!.id, cus: done.customer_id };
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
const setConfig = (cfg: Record<string, unknown>) =>
  withTenant(orgId, (tx) =>
    tx.update(businesses).set({ storefrontConfig: cfg }).where(eq(businesses.id, biz.id)),
  );

await createCoupon({
  organizationId: orgId,
  businessId: biz.id,
  code: "BACK30",
  kind: "percentage",
  percentOffBps: 3000,
  durationType: "repeating",
  durationInPeriods: 3,
});
await createCoupon({
  organizationId: orgId,
  businessId: biz.id,
  code: "FREEMONTH",
  kind: "percentage",
  percentOffBps: 10000,
  durationType: "once",
});
void lite;

const cfg = {
  allow_cancel_subscription: true,
  cancel_timing: "end_of_term",
  allow_reactivate: true,
  retention_coupon: "STAY30",
};
await setConfig(cfg);

const grants = (customerId: string) =>
  withTenant(orgId, (tx) =>
    tx.select().from(winbackGrants).where(eq(winbackGrants.customerId, customerId)),
  );
const evCount = (type: string) =>
  withTenant(orgId, async (tx) => {
    const rows = await tx
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.businessId, biz.id), eq(events.type, type)));
    return rows.length;
  });
const subRow = (pub: string) =>
  withTenant(orgId, async (tx) => {
    const [s] = await tx.select().from(subscriptions).where(eq(subscriptions.publicId, pub));
    return s!;
  });
type Offer = {
  offer: string | null;
  state?: string;
  percent_off?: number | null;
  payments?: number | null;
  price_minor?: number | null;
  discounted_minor?: number | null;
  saving_minor?: number | null;
  free?: boolean;
  expires_at?: string | null;
  months_subscribed?: number;
};
const winback = async (b: Buyer): Promise<Offer> =>
  body(await portal(b.token, "GET", "/portal/v1/winback"));
const cancel = (b: Buyer, reason: string, competitor?: string) =>
  portal(b.token, "POST", `/portal/v1/subscriptions/${b.sub}/cancel`, {
    reason_code: reason,
    ...(competitor ? { competitor } : {}),
  });
/** The notification text for the newest event of this type. */
const noteFor = (type: string, kind: "winback_claimed" | "customer_portal_change") =>
  withTenant(orgId, async (tx) => {
    const [ev] = await tx
      .select()
      .from(events)
      .where(and(eq(events.businessId, biz.id), eq(events.type, type)))
      .orderBy(desc(events.createdAt))
      .limit(1);
    const f = await loadFacts(tx, {
      organizationId: orgId,
      businessId: biz.id,
      kind,
      event: ev ?? null,
    });
    return f?.facts.reason ?? null;
  });

// ── Validation ──────────────────────────────────────────────────────────────
ok(
  "create with an unknown coupon → 400",
  (await op("POST", "/winback_offers", { name: "X", coupon: "NOPE" })).statusCode === 400,
);
const cf = await op("POST", "/winback_offers", { name: "X", coupon: "STAY30" });
ok(
  "create with the cancel flow's coupon → 400",
  cf.statusCode === 400 && /cancel flow/.test(body(cf)?.error?.message ?? ""),
  body(cf),
);
ok(
  "valid_days under 3 → 400",
  (await op("POST", "/winback_offers", { name: "X", coupon: "BACK30", valid_days: 2 }))
    .statusCode === 400,
);
ok(
  "an unknown condition → 400",
  (
    await op("POST", "/winback_offers", {
      name: "X",
      coupon: "BACK30",
      conditions: { statuses: ["active"] },
    })
  ).statusCode === 400,
);
const r1res = await op("POST", "/winback_offers", {
  name: "Price leavers, in term",
  coupon: "BACK30",
  conditions: { states: ["in_term"], reason_categories: ["pricing"] },
});
const r1 = body(r1res);
ok(
  "create → 201 with defaults (14 days, 12 months, portal on)",
  r1res.statusCode === 201 &&
    r1.id.startsWith("wbo_") &&
    r1.valid_days === 14 &&
    r1.wait_months === 12 &&
    r1.show_in_portal === true,
  r1,
);
const r2 = body(
  await op("POST", "/winback_offers", {
    name: "Ended, free month",
    coupon: "FREEMONTH",
    valid_days: 7,
    conditions: { states: ["ended"] },
  }),
);
ok("second offer is after the first", r2.position > r1.position, r2);

// ── In term ─────────────────────────────────────────────────────────────────
const a = await buyer("wb-a@example.com");
ok("a paying customer has no offer", (await winback(a)).offer === null);
ok(
  "API: a paying customer has no offer",
  body(await op("GET", `/customers/${a.cus}/winback_offer`)).offer === null,
);
const ca = await cancel(a, "pricing_high", "Supermetrics");
ok("customer cancels at term end", ca.statusCode === 200, body(ca));
const cancelNote = await noteFor("subscription_cancel_scheduled", "customer_portal_change");
ok(
  "the cancel notification names the reason and the competitor",
  !!cancelNote &&
    /Reason: Pricing high/i.test(cancelNote) &&
    cancelNote.includes("Leaving for: Supermetrics"),
  cancelNote,
);
const preview = body(await op("GET", `/customers/${a.cus}/winback_offer`)) as Offer;
ok(
  "API preview shows the offer without starting it",
  preview.offer === r1.id &&
    preview.expires_at === null &&
    (await grants(a.customerId)).length === 0,
  preview,
);
const o1 = await winback(a);
ok(
  "portal: the in-term offer with figures",
  o1.offer === r1.id &&
    o1.state === "in_term" &&
    o1.percent_off === 30 &&
    o1.payments === 3 &&
    o1.price_minor === 4900 &&
    o1.discounted_minor === 3430 &&
    o1.saving_minor === 4410,
  o1,
);
const g1 = await grants(a.customerId);
const days = g1[0] ? (g1[0].expiresAt.getTime() - g1[0].createdAt.getTime()) / 86_400_000 : 0;
ok("showing it records one grant, open 14 days", g1.length === 1 && Math.round(days) === 14, g1);
ok("shown event emitted", (await evCount("subscription_winback_offer_shown")) === 1);
const o1b = await winback(a);
ok(
  "a second look keeps the same grant and end date",
  (await grants(a.customerId)).length === 1 && o1b.expires_at === o1.expires_at,
);
const cl = await portal(a.token, "POST", "/portal/v1/winback/claim", {});
ok("claim → 200, in term", cl.statusCode === 200 && body(cl).state === "in_term", body(cl));
const sa = await subRow(a.sub);
ok("claim undoes the cancel", sa.cancelAtPeriodEnd === false && sa.status === "active", sa.status);
const ga = (await grants(a.customerId))[0];
ok("grant marked claimed", !!ga?.claimedAt);
ok("claimed event emitted", (await evCount("subscription_winback_offer_claimed")) === 1);
const claimNote = await noteFor("subscription_winback_offer_claimed", "winback_claimed");
ok(
  "the win-back notification says they kept the plan, with the coupon",
  claimNote === "They kept the plan. Coupon: BACK30",
  claimNote,
);
const subApi = body(await op("GET", `/subscriptions/${a.sub}`));
ok(
  "the coupon is on the subscription",
  JSON.stringify(subApi).includes("BACK30"),
  Object.keys(subApi ?? {}),
);
ok("no offer once the plan continues", (await winback(a)).offer === null);
ok(
  "a second claim → 409",
  (await portal(a.token, "POST", "/portal/v1/winback/claim", {})).statusCode === 409,
);
await cancel(a, "pricing_high");
ok("after a claim, no other offer during the wait", (await winback(a)).offer === null);

// ── No match, portal switch, link action ────────────────────────────────────
const c = await buyer("wb-c@example.com");
await cancel(c, "trying_out");
ok("a reason no offer covers gets no offer", (await winback(c)).offer === null);
const r3 = body(
  await op("POST", "/winback_offers", {
    name: "App only",
    coupon: "BACK30",
    show_in_portal: false,
    conditions: { states: ["in_term"] },
  }),
);
ok("portal: an app-only offer is not shown", (await winback(c)).offer === null);
ok(
  "API: the app-only offer is there",
  body(await op("GET", `/customers/${c.cus}/winback_offer`)).offer === r3.id,
);
const link = body(
  await op("POST", `/customers/${c.cus}/portal_sessions`, { action: "winback" }),
) as { forward_url?: string; access_url?: string; url?: string };
ok("a winback link opens /portal/winback", link.forward_url === "/portal/winback", link);
ok(
  "a winback link with an object → 400",
  (await op("POST", `/customers/${c.cus}/portal_sessions`, { action: "winback", object: "sub_x" }))
    .statusCode === 400,
);

// ── Ended ───────────────────────────────────────────────────────────────────
await setConfig({ ...cfg, cancel_timing: "immediately" });
const b = await buyer("wb-b@example.com");
const cb = await cancel(b, "trying_out");
ok("customer cancels now", cb.statusCode === 200, body(cb));
ok("ended", (await subRow(b.sub)).status === "cancelled");
const o2 = await winback(b);
ok(
  "portal: the ended offer, a free payment, open 7 days",
  o2.offer === r2.id && o2.state === "ended" && o2.free === true && o2.payments === 1,
  o2,
);
const cl2 = await portal(b.token, "POST", "/portal/v1/winback/claim", {
  return_url: "https://example.com/back",
});
const claim2 = body(cl2) as { state: string; url: string };
ok(
  "claim → the restart checkout",
  cl2.statusCode === 200 && claim2.state === "ended" && !!claim2.url,
  claim2,
);
const gb = (await grants(b.customerId))[0];
ok("grant holds the checkout, not yet claimed", !!gb?.checkoutSession && !gb.claimedAt, gb);
const tok = /cstk_[A-Za-z0-9_-]+/.exec(claim2.url ?? "")?.[0];
if (tok) {
  const co = (path: string, payload: object) =>
    app.inject({
      method: "POST",
      url: path,
      headers: { authorization: `Bearer ${tok}`, "idempotency-key": crypto.randomUUID() },
      payload,
    });
  const done = await co("/checkout/v1/complete", { token: "tok_4242" });
  ok("restart checkout completes", done.statusCode < 300, body(done));
  ok("subscription active again", (await subRow(b.sub)).status === "active");
  ok("paying the restart marks the claim", !!(await grants(b.customerId))[0]?.claimedAt);
} else ok("restart checkout URL carries its token", false, claim2.url);

// ── Report, reorder, delete, scope ──────────────────────────────────────────
const today = new Date().toISOString().slice(0, 10);
const rep = body(await op("GET", `/winback_report?start=${today}&end=${today}`));
ok(
  "report counts shown and claimed",
  rep.shown >= 2 && rep.claimed >= 1 && Array.isArray(rep.by_offer),
  rep,
);
const re = await op("POST", "/winback_offers/reorder", { ids: [r3.id, r2.id, r1.id] });
ok(
  "reorder",
  re.statusCode === 200 && body(re).data.map((x: { id: string }) => x.id)[0] === r3.id,
  body(re),
);
ok(
  "reorder missing an id → 400",
  (await op("POST", "/winback_offers/reorder", { ids: [r1.id] })).statusCode === 400,
);
const org2 = await createOrganization({ name: "Other Co" });
ok(
  "another organization cannot read the offers",
  (await op("GET", "/winback_offers", undefined, org2.secret)).statusCode === 404,
);
ok("delete → 204", (await op("DELETE", `/winback_offers/${r3.id}`)).statusCode === 204);
ok("deleted → 404", (await op("GET", `/winback_offers/${r3.id}`)).statusCode === 404);

console.log(`\n${pass} passed, ${fail} failed`);
await app.close();
await closeDb();
process.exit(fail ? 1 : 0);
