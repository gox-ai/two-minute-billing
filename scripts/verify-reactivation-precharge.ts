/**
 * Charge-first reactivation (on_charge_failure=refuse): the up-front charge equals what the
 * fresh term's invoice collects, so the reactivation stands instead of refunding.
 *
 * Regression: a monthly add-on on a yearly plan stores a snapshot already scaled ×12 to the
 * cycle. The pre-charge re-derived the kept lines from the catalogue and scaled it again, so it
 * charged far more than the invoice billed: the reactivation was refunded and refused, or
 * answered 500 when the add-on's monthly cadence was taken as the cycle. A checkout or portal
 * restart that lists a custom-priced aligned add-on scaled it again in the booking (overbilled).
 *
 *   pnpm verify:reactivation-precharge
 */
import { desc, eq } from "drizzle-orm";
import { buildApp } from "@/index";
import { closeDb, systemDb } from "@/platform/db";
import { createOrganization } from "@/modules/tenancy/service";
import {
  completeCheckout,
  createCheckoutSession,
  getCheckoutView,
  resolveCheckoutSession,
} from "@/modules/checkout/service";
import { mintRestartSession, restartTerm } from "@/modules/customer-portal/restart";
import { businesses, invoices, payments, subscriptions } from "@db/schema";
import { Tmbilling } from "../sdk/index";

const checks: Array<[string, boolean]> = [];
const ok = (n: string, c: boolean) => checks.push([n, c]);

const app = await buildApp({ logger: false });
await app.listen({ port: 0, host: "127.0.0.1" });
const port = (app.server.address() as { port: number }).port;
const base = `http://127.0.0.1:${port}`;

const org = await createOrganization({ name: "Reactivation Precharge Co" });
const tmb = new Tmbilling({ apiKey: org.secret, baseUrl: base });
const biz = await tmb.businesses.create({
  name: "Precharge Biz",
  default_currency: "USD",
  livemode: "test",
});
const plan = await tmb.products.create(biz.id, { name: "Pro" });
const monthly = await tmb.prices.create(biz.id, {
  product: plan.id,
  model: "flat",
  currency: "USD",
  amount_minor: 5000,
  interval: "month",
});
const yearly = await tmb.prices.create(biz.id, {
  product: plan.id,
  model: "flat",
  currency: "USD",
  amount_minor: 50000,
  interval: "year",
});
const addonProduct = await tmb.products.create(biz.id, { name: "Seats", kind: "addon" } as never);
const seat = await tmb.prices.create(biz.id, {
  product: addonProduct.id,
  model: "per_unit",
  currency: "USD",
  amount_minor: 399,
  interval: "month",
});
await tmb.coupons.create(biz.id, {
  code: "LOYAL",
  kind: "fixed_amount",
  amount_off_minor: 500,
  currency: "USD",
  duration_type: "forever",
} as never);

type Json = Record<string, any>;
const raw = async (method: string, path: string, body?: unknown) => {
  const r = await fetch(`${base}/v1/businesses/${biz.id}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${org.secret}`,
      "content-type": "application/json",
      "idempotency-key": crypto.randomUUID(),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: r.status, json: (await r.json().catch(() => ({}))) as Json };
};

const createSub = async (
  cus: string,
  items: Array<{ price: string; quantity?: number }>,
  extra: Record<string, unknown> = {},
) => (await tmb.subscriptions.create(biz.id, cus, { items, ...extra } as never)).id;
const cancelNow = (id: string, credit: "none" | "prorate" = "none") =>
  tmb.subscriptions.cancel(biz.id, id, {
    cancel_option: "immediately",
    credit_option_for_current_term_charges: credit,
  });
const itemOf = async (subId: string, priceId: string) =>
  ((await tmb.subscriptions.get(biz.id, subId)) as Json).items.find(
    (i: Json) => (i.price?.id ?? i.price) === priceId,
  ).id as string;

/**
 * Reactivate charge-first. It must stand, its invoice must be paid, and the one payment for
 * it must be `charged` (null: credit covered it and nothing was charged).
 */
async function expectReactivated(
  name: string,
  setup: (cusId: string) => Promise<string>,
  want: { total: number; charged: number | null },
) {
  const cus = await tmb.customers.create(biz.id, { email: `${name}@example.com` });
  await tmb.paymentMethods.create(biz.id, cus.id, { token: "tok_4242" });
  const subId = await setup(cus.id);
  const r = await raw("POST", `/subscriptions/${subId}/reactivate`, {
    on_charge_failure: "refuse",
  });
  const got = `${r.status} ${r.json.error?.code ?? r.json.status}`;
  ok(`${name}: reactivated (got ${got})`, r.status === 200 && r.json.status === "active");
  const invPub = r.json.latest_invoice?.id as string | undefined;
  const [inv] = invPub
    ? await systemDb.select().from(invoices).where(eq(invoices.publicId, invPub))
    : [];
  ok(
    `${name}: the fresh term is invoiced at ${want.total} and paid (got ${inv?.totalMinor} ${inv?.status})`,
    inv?.totalMinor === BigInt(want.total) && inv?.status === "paid",
  );
  const paid = inv
    ? (await systemDb.select().from(payments).where(eq(payments.invoiceId, inv.id))).filter(
        (p) => p.status === "succeeded",
      )
    : [];
  ok(
    `${name}: charged ${want.charged ?? "nothing"} (got ${paid.map((p) => p.amountMinor).join(",") || "nothing"})`,
    want.charged == null
      ? paid.length === 0
      : paid.length === 1 && paid[0]!.amountMinor === BigInt(want.charged),
  );
}

// Controls: a plain term, a coupon kept on the subscription, a partial balance credit.
await expectReactivated(
  "plain",
  async (cus) => {
    const id = await createSub(cus, [{ price: monthly.id }]);
    await cancelNow(id);
    return id;
  },
  { total: 5000, charged: 5000 },
);
await expectReactivated(
  "kept-coupon",
  async (cus) => {
    const id = await createSub(cus, [{ price: monthly.id }], { coupon_ids: ["LOYAL"] });
    await cancelNow(id);
    return id;
  },
  { total: 4500, charged: 4500 },
);
await expectReactivated(
  "partial-credit",
  async (cus) => {
    const id = await createSub(cus, [{ price: monthly.id }]);
    const [first] = (await raw("GET", `/invoices?subscription=${id}`)).json.data ?? [];
    const cn = await raw("POST", `/credit_notes`, {
      invoice: first?.id,
      kind: "refundable",
      reason: "goodwill",
      items: [{ description: "Goodwill credit", amount_minor: 1000 }],
    });
    ok(`partial-credit: credit note issued (got ${cn.status})`, cn.status === 201);
    await cancelNow(id);
    return id;
  },
  { total: 5000, charged: 4000 },
);
// Cancelled at once with a prorated credit: the credit covers the fresh term.
await expectReactivated(
  "covered-by-credit",
  async (cus) => {
    const id = await createSub(cus, [{ price: monthly.id }]);
    await cancelNow(id, "prorate");
    return id;
  },
  { total: 5000, charged: null },
);

// A monthly add-on on a yearly plan: 50000 + 2 × 399 × 12 = 59576 (the bug charged 164912).
const alignedTotal = 50000 + 2 * 399 * 12;
await expectReactivated(
  "aligned-addon-at-signup",
  async (cus) => {
    const id = await createSub(cus, [{ price: yearly.id }, { price: seat.id, quantity: 2 }]);
    await cancelNow(id);
    return id;
  },
  { total: alignedTotal, charged: alignedTotal },
);
await expectReactivated(
  "aligned-addon-after-plan-change",
  async (cus) => {
    const id = await createSub(cus, [{ price: monthly.id }, { price: seat.id, quantity: 2 }]);
    const c = await raw("POST", `/subscriptions/${id}/change`, {
      changes: [{ item: await itemOf(id, monthly.id), price: yearly.id }],
      timing: "now",
      invoice_immediately: true,
    });
    ok(`aligned-addon-after-plan-change: plan moved to yearly (got ${c.status})`, c.status === 200);
    await cancelNow(id);
    return id;
  },
  { total: alignedTotal, charged: alignedTotal },
);
// Added after the plan, the add-on can be read first; the cycle came out monthly (a 500).
await expectReactivated(
  "aligned-addon-added-later",
  async (cus) => {
    const id = await createSub(cus, [{ price: yearly.id }]);
    const a = await raw("POST", `/subscriptions/${id}/items`, {
      price: seat.id,
      quantity: 2,
      invoice_immediately: true,
    });
    ok(`aligned-addon-added-later: add-on attached (got ${a.status})`, a.status === 201);
    await cancelNow(id);
    return id;
  },
  { total: alignedTotal, charged: alignedTotal },
);

// A custom-priced monthly add-on on a yearly plan (snapshot 300 × 12, overridden), restarted
// through a checkout that lists it: the booking must not scale the stored ×12 amount again.
const orgId = org.organization.id;
const [bizRow] = await systemDb.select().from(businesses).where(eq(businesses.publicId, biz.id));
async function customAddonEnded(name: string) {
  const cus = await tmb.customers.create(biz.id, { email: `${name}@example.com` });
  await tmb.paymentMethods.create(biz.id, cus.id, { token: "tok_4242" });
  const pub = (
    await tmb.subscriptions.create(biz.id, cus.id, {
      items: [{ price: yearly.id }, { price: seat.id, quantity: 2, unit_price_minor: 300 }],
    } as never)
  ).id;
  await cancelNow(pub);
  const [row] = await systemDb.select().from(subscriptions).where(eq(subscriptions.publicId, pub));
  return row!;
}
async function completeAndCheck(
  name: string,
  sub: typeof subscriptions.$inferSelect,
  token: string,
  total: number,
) {
  const ctx = await resolveCheckoutSession(token);
  const quoted = (await getCheckoutView(ctx!))?.change?.preview?.totalMinor;
  ok(`${name}: the page quotes ${total} (got ${quoted})`, quoted === total);
  await completeCheckout(ctx!, { paymentMethodToken: "tok_4242" });
  const [inv] = await systemDb
    .select()
    .from(invoices)
    .where(eq(invoices.subscriptionId, sub.id))
    .orderBy(desc(invoices.createdAt))
    .limit(1);
  ok(
    `${name}: the fresh term is invoiced at ${total} and paid (got ${inv?.totalMinor} ${inv?.status})`,
    inv?.totalMinor === BigInt(total) && inv?.status === "paid",
  );
  const paid = inv
    ? (await systemDb.select().from(payments).where(eq(payments.invoiceId, inv.id))).filter(
        (p) => p.status === "succeeded",
      )
    : [];
  ok(
    `${name}: charged ${total} (got ${paid.map((p) => p.amountMinor).join(",") || "nothing"})`,
    paid.length === 1 && paid[0]!.amountMinor === BigInt(total),
  );
}
{
  // 50000 + 2 × 300 × 12; the bug billed 50000 + 2 × 300 × 144 = 136400.
  const sub = await customAddonEnded("restart-current-custom-addon");
  const term = await restartTerm({
    organizationId: orgId,
    businessId: bizRow!.id,
    subscriptionId: sub.id,
    price: "current",
    now: new Date(),
  });
  ok(
    `portal restart (current): the per-term total is 57200 (got ${term?.subtotal_minor})`,
    term?.subtotal_minor === 57200,
  );
  const minted = await mintRestartSession({
    organizationId: orgId,
    businessId: bizRow!.id,
    subscription: { id: sub.id, publicId: sub.publicId },
    price: "current",
  });
  await completeAndCheck(
    "portal restart (current)",
    sub,
    minted.url.split("/checkout/s/")[1]!,
    57200,
  );
}
{
  // The add-on listed at a new quantity keeps its custom price: 50000 + 3 × 300 × 12.
  const sub = await customAddonEnded("checkout-reactivate-custom-addon");
  const session = await createCheckoutSession({
    organizationId: orgId,
    businessId: bizRow!.id,
    mode: "change",
    subscriptionId: sub.publicId,
    reactivate: true,
    items: [{ price: seat.id, quantity: 3 }],
  });
  await completeAndCheck("checkout reactivation", sub, session.token, 60800);
}

await app.close();
await closeDb();
let failed = 0;
for (const [n, c] of checks) {
  console.log(`${c ? "  ✓" : "  ✗"} ${n}`);
  if (!c) failed++;
}
console.log(
  failed
    ? `❌ REACTIVATION-PRECHARGE: FAIL (${failed}/${checks.length})`
    : `✅ REACTIVATION-PRECHARGE: PASS (${checks.length} checks)`,
);
process.exit(failed ? 1 : 0);
