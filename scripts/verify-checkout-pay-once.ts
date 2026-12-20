/**
 * verify:checkout-pay-once — a card the gateway takes once but cannot charge automatically
 * (Razorpay: American Express), through the hosted checkout.
 *
 * The test gateway stands in for Razorpay with `cards_without_autopay=amex`. Covers: the
 * offer on the view (create mode only, off without the capability or with `refuse`), a brand
 * not offered, the two legs (402, then the intent consumed into the first invoice), the
 * subscription it leaves (auto collection off, the brand, no saved method), no recurring
 * consent asked, and automatic collection back when the customer saves a method.
 */
import { eq } from "drizzle-orm";
import { buildApp } from "@/index";
import { withTenant, closeDb } from "@/platform/db";
import { createOrganization, createBusiness } from "@/modules/tenancy/service";
import { createProduct, createPrice } from "@/modules/catalog/service";
import {
  createGatewayAccount,
  listGatewayAccounts,
  updateGatewayAccount,
} from "@/modules/gateway/service";
import { vaultPaymentMethod } from "@/modules/payment-methods/service";
import { createCustomer, getCustomerById } from "@/modules/customers/service";
import { createSubscription } from "@/modules/subscriptions/service";
import { payEachInvoiceAfterOneTimeCard } from "@/modules/payment-methods/cards-without-autopay";
import { billSubscriptionPeriod } from "@/modules/invoicing/service";
import { consumePaymentIntent, createPaymentIntent } from "@/modules/payment-intents/service";
import { clearPublicRateLimits } from "./lib/rate-limit-reset";
import { businesses, invoices, paymentIntents, paymentMethods, subscriptions } from "@db/schema";

let pass = 0;
let fail = 0;
function ok(label: string, cond: boolean) {
  if (cond) {
    pass++;
    console.log("✓", label);
  } else {
    fail++;
    console.log("✗", label);
  }
}

const app = await buildApp({ logger: false });
await clearPublicRateLimits();

const org = await createOrganization({ name: "Pay Once Co" });
const orgId = org.organization.id;
const biz = await createBusiness({
  organizationId: orgId,
  name: "Pay Once Biz",
  defaultCurrency: "USD",
  livemode: "test",
  timezone: "UTC",
});
const plan = await createProduct({ organizationId: orgId, businessId: biz.id, name: "Plan" });
const planPrice = await createPrice({
  organizationId: orgId,
  businessId: biz.id,
  productId: plan.id,
  type: "recurring",
  model: "flat",
  currency: "USD",
  amountMinor: 5000,
  interval: "month",
});
const pack = await createProduct({
  organizationId: orgId,
  businessId: biz.id,
  name: "Pack",
  kind: "charge",
});
const packPrice = await createPrice({
  organizationId: orgId,
  businessId: biz.id,
  productId: pack.id,
  type: "one_time",
  model: "flat",
  currency: "USD",
  amountMinor: 2500,
});

const body = (r: { body: string }) => JSON.parse(r.body);
const mint = (payload: object) =>
  app
    .inject({
      method: "POST",
      url: `/v1/businesses/${biz.publicId}/checkout_sessions`,
      headers: { authorization: `Bearer ${org.secret}`, "idempotency-key": crypto.randomUUID() },
      payload,
    })
    .then((r) => body(r) as { token: string; id: string });
const call = (path: string, token: string, method: "GET" | "POST" = "GET", payload?: unknown) =>
  app.inject({
    method,
    url: path,
    headers: {
      authorization: `Bearer ${token}`,
      ...(method === "POST" ? { "idempotency-key": crypto.randomUUID() } : {}),
    },
    ...(payload !== undefined ? { payload: payload as object } : {}),
  });
const address = {
  line1: "1 Market St",
  city: "San Francisco",
  state: "California",
  state_code: "CA",
  postal_code: "94105",
  country: "US",
  first_name: "Bu",
  last_name: "Yer",
};
const setConfig = (sc: Record<string, unknown>) =>
  withTenant(orgId, (tx) =>
    tx.update(businesses).set({ storefrontConfig: sc }).where(eq(businesses.id, biz.id)),
  );
const setGateway = async (creds: Record<string, string>) => {
  for (const acct of await listGatewayAccounts(orgId, biz.id)) {
    if (acct.gatewayKey !== "tmtest") continue;
    await updateGatewayAccount({
      organizationId: orgId,
      businessId: biz.id,
      gwaPublicId: acct.publicId,
      credentials: creds,
    });
  }
};
const signup = async (email: string) => {
  const s = await mint({ price: planPrice.publicId });
  await call("/checkout/v1/customer", s.token, "POST", { email, address });
  return s;
};
const offerOf = async (token: string) =>
  body(await call("/checkout/v1/session", token)).pay_once_offer as { brands: string[] } | null;

// ── Not offered without the capability ──────────────────────────────────────────
{
  const s = await signup("none@example.com");
  ok(
    "view: no offer on a gateway that charges every card automatically",
    (await offerOf(s.token)) == null,
  );
  const r = await call("/checkout/v1/complete", s.token, "POST", { pay_once: "amex" });
  ok("complete: pay_once is refused where it is not offered", r.statusCode === 400);
}

await setGateway({ cards_without_autopay: "amex" });

// ── The offer ──────────────────────────────────────────────────────────────────
{
  const s = await signup("offer@example.com");
  const offer = await offerOf(s.token);
  ok("view: a signup offers amex", JSON.stringify(offer?.brands) === '["amex"]');
  const p = await mint({ price: packPrice.publicId, mode: "purchase" });
  ok("view: a one-time purchase does not offer it", (await offerOf(p.token)) == null);
  const visa = await call("/checkout/v1/complete", s.token, "POST", { pay_once: "visa" });
  ok("complete: a brand that is not offered is refused", visa.statusCode === 400);
  await setConfig({ cards_without_autopay: "refuse" });
  ok("view: no offer when the business refuses such cards", (await offerOf(s.token)) == null);
  const refused = await call("/checkout/v1/complete", s.token, "POST", { pay_once: "amex" });
  ok(
    "complete: pay_once is refused when the business refuses such cards",
    refused.statusCode === 400,
  );
  await setConfig({});
}

// ── The two legs, with the recurring consent on ────────────────────────────────
await setConfig({ recurring_consent: true });
const s = await signup("amex@example.com");
const plain = await call("/checkout/v1/complete", s.token, "POST", {});
ok(
  "consent: a normal signup still needs the recurring box",
  plain.statusCode === 400 && /recurring charge/.test(body(plain).error?.message ?? ""),
);
const leg1 = await call("/checkout/v1/complete", s.token, "POST", { pay_once: "amex" });
const l1 = body(leg1);
ok(
  "leg 1: answers 402 with a payment intent, and asks no recurring consent",
  leg1.statusCode === 402 && !!l1.payment_intent?.id,
);
ok(
  "leg 1: the intent is a one-time payment of the first invoice",
  l1.payment_intent?.amount_minor === 5000,
);
const custId = (
  await withTenant(orgId, (tx) =>
    tx.select().from(subscriptions).where(eq(subscriptions.businessId, biz.id)),
  )
).length;
ok("leg 1: no subscription exists yet", custId === 0);
const leg2 = await call("/checkout/v1/complete", s.token, "POST", {
  pay_once: "amex",
  payment_intent: l1.payment_intent?.id,
  client_result: { nonce: "tmtest_ok" },
});
const l2 = body(leg2);
ok("leg 2: completes with 201 and a subscription", leg2.statusCode === 201 && !!l2.subscription_id);
const [sub] = await withTenant(orgId, (tx) =>
  tx
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.publicId, String(l2.subscription_id))),
);
ok(
  "subscription: active, auto collection off, brand amex, no default method",
  sub?.status === "active" &&
    sub.autoCollection === "off" &&
    sub.autopayUnavailableBrand === "amex" &&
    sub.defaultPaymentMethodId === null,
);
const [first] = sub
  ? await withTenant(orgId, (tx) =>
      tx.select().from(invoices).where(eq(invoices.subscriptionId, sub.id)),
    )
  : [];
ok("invoice: the first invoice is paid", first?.status === "paid");
const pms = sub
  ? await withTenant(orgId, (tx) =>
      tx.select().from(paymentMethods).where(eq(paymentMethods.customerId, sub.customerId)),
    )
  : [];
ok("payment methods: nothing was saved", pms.length === 0);
const api = body(
  await app.inject({
    method: "GET",
    url: `/v1/businesses/${biz.publicId}/subscriptions/${l2.subscription_id}`,
    headers: { authorization: `Bearer ${org.secret}` },
  }),
);
ok(
  "api: the subscription says why auto collection is off",
  api.autopay_unavailable_brand === "amex",
);

// ── A saved method turns automatic collection back on ──────────────────────────
if (sub) {
  const customer = (await getCustomerById(orgId, sub.customerId))!;
  await vaultPaymentMethod({
    organizationId: orgId,
    businessId: biz.id,
    customer,
    token: "tok_4242",
  });
  const [after] = await withTenant(orgId, (tx) =>
    tx.select().from(subscriptions).where(eq(subscriptions.id, sub.id)),
  );
  ok(
    "restore: a saved method clears the brand and inherits auto collection again",
    after?.autoCollection === null && after.autopayUnavailableBrand === null,
  );
}

// ── Two gateways: the offer follows the one the buyer picks ─────────────────────
{
  const [first] = (await listGatewayAccounts(orgId, biz.id)).filter(
    (a) => a.gatewayKey === "tmtest",
  );
  await setGateway({});
  const second = await createGatewayAccount({
    organizationId: orgId,
    businessId: biz.id,
    gatewayKey: "tmtest",
    label: "Second",
    credentials: { cards_without_autopay: "amex" },
  });
  await withTenant(orgId, (tx) =>
    tx
      .update(businesses)
      .set({ defaultGatewayAccountId: first!.id })
      .where(eq(businesses.id, biz.id)),
  );
  const t = await signup("two@example.com");
  const offer = (await call("/checkout/v1/session", t.token).then(body)).pay_once_offer as {
    brands: string[];
    gateway_accounts: Record<string, string[]>;
  } | null;
  ok(
    "two gateways: offered only on the account that cannot charge amex automatically",
    JSON.stringify(offer?.gateway_accounts) === JSON.stringify({ [second.publicId]: ["amex"] }) &&
      offer?.brands.length === 0,
  );
  const viaDefault = await call("/checkout/v1/complete", t.token, "POST", { pay_once: "amex" });
  ok("two gateways: refused on the default account", viaDefault.statusCode === 400);
  const viaSecond = await call("/checkout/v1/complete", t.token, "POST", {
    pay_once: "amex",
    gateway_account: second.publicId,
  });
  const intent = body(viaSecond).payment_intent?.id as string | undefined;
  ok("two gateways: the picked account takes it (402)", viaSecond.statusCode === 402 && !!intent);
  const [row] = intent
    ? await withTenant(orgId, (tx) =>
        tx.select().from(paymentIntents).where(eq(paymentIntents.publicId, intent)),
      )
    : [];
  ok(
    "two gateways: the charge is pinned to the picked account",
    row?.gatewayAccountId === second.id,
  );
}

// ── Outside checkout: an invoice paid once with such a card (the portal) ─────────
{
  const ctx = { organizationId: orgId, businessId: biz.id };
  for (const acct of await listGatewayAccounts(orgId, biz.id)) {
    if (acct.gatewayKey !== "tmtest") continue;
    await updateGatewayAccount({
      ...ctx,
      gwaPublicId: acct.publicId,
      credentials: { cards_without_autopay: "amex", one_time_card_brand: "amex" },
    });
  }
  const payOnce = async (email: string) => {
    const customer = await createCustomer({ ...ctx, email });
    const { subscription } = await createSubscription({
      ...ctx,
      customerId: customer.id,
      now: new Date(),
      items: [{ price: planPrice, quantity: 1 }],
    });
    const { invoice: inv } = await billSubscriptionPeriod({
      ...ctx,
      subscription,
      periodStart: subscription.currentPeriodStart!,
      periodEnd: subscription.currentPeriodEnd!,
    });
    const { intent } = await createPaymentIntent({
      ...ctx,
      purpose: "payment",
      customerPublicId: customer.publicId,
      invoicePublicId: inv!.publicId,
      currency: "USD",
      amountMinor: Number(inv!.amountDueMinor),
      letBuyerChooseMethod: true,
      methodTypes: ["card"],
      session: "on_session",
    });
    await consumePaymentIntent(orgId, biz.id, intent.publicId, inv!.publicId, {
      clientResult: { nonce: "tmtest_ok" },
    });
    const [after] = await withTenant(orgId, (tx) =>
      tx.select().from(subscriptions).where(eq(subscriptions.id, subscription.id)),
    );
    const [paid] = await withTenant(orgId, (tx) =>
      tx.select().from(invoices).where(eq(invoices.id, inv!.id)),
    );
    return { after, paid };
  };
  const one = await payOnce("portal-amex@example.com");
  ok("portal: the invoice is paid", one.paid?.status === "paid");
  ok(
    "portal: no card on file, so the subscription pays each invoice (off, amex)",
    one.after?.autoCollection === "off" && one.after.autopayUnavailableBrand === "amex",
  );
  {
    const customer = await createCustomer({ ...ctx, email: "portal-keeps@example.com" });
    await vaultPaymentMethod({ ...ctx, customer, token: "tok_4242" });
    const { subscription } = await createSubscription({
      ...ctx,
      customerId: customer.id,
      now: new Date(),
      items: [{ price: planPrice, quantity: 1 }],
    });
    const [acct] = (await listGatewayAccounts(orgId, biz.id)).filter(
      (a) => a.gatewayKey === "tmtest",
    );
    const moved = await payEachInvoiceAfterOneTimeCard({
      ...ctx,
      subscriptionId: subscription.id,
      customer,
      account: acct!,
      providerChargeId: "pay_XXXXXXXXXXXX01",
      intentAtGateway: null,
    });
    ok("portal: a customer with a working card keeps automatic collection", moved === null);
  }
  // Add a payment method: the portal names the brands and what the business does with them.
  const buyer = await createCustomer({ ...ctx, email: "portal-list@example.com" });
  const minted = body(
    await app.inject({
      method: "POST",
      url: `/v1/businesses/${biz.publicId}/customers/${buyer.publicId}/portal_sessions`,
      headers: { authorization: `Bearer ${org.secret}`, "idempotency-key": crypto.randomUUID() },
      payload: {},
    }),
  ) as { token?: string };
  const entered = body(
    await app.inject({
      method: "POST",
      url: "/portal/v1/session",
      headers: { authorization: `Bearer ${minted.token ?? ""}` },
    }),
  ) as { token?: string };
  const listed = body(await call("/portal/v1/payment_methods/gateways", entered.token ?? "")) as {
    data?: { cards_without_autopay?: string[] }[];
    cards_without_autopay?: string;
  };
  ok(
    "portal gateways: lists amex on the account and the business setting",
    (listed.data ?? []).some((g) => g.cards_without_autopay?.includes("amex")) &&
      listed.cards_without_autopay === "pay_each_invoice",
  );
}

console.log(`\n${pass} passed, ${fail} failed`);
await app.close();
await closeDb();
process.exit(fail ? 1 : 0);
