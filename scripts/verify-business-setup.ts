/**
 * GET /v1/businesses/:biz/setup and the billing-model answer (0575).
 *
 * - The answer is stored in canonical order, shared by the live business and its test twin,
 *   and a value outside the set is refused.
 * - The steps follow the answer; with none, the generic list.
 * - Each step completes from stored state (a price, a customer), never from the answer.
 * - The gateway step reads the router's own rule: the twin's test gateway settles it.
 * - Go live reads the LIVE business from either mode; the API and import tracks read the pair.
 *
 *   pnpm verify:business-setup
 */
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { buildApp } from "@/index";
import { closeDb, systemDb } from "@/platform/db";
import { createApiKey, createBusiness, createOrganization } from "@/modules/tenancy/service";
import { createCustomer } from "@/modules/customers/service";
import { createSubscription } from "@/modules/subscriptions/service";
import { createPrice, createProduct } from "@/modules/catalog/service";
import {
  businesses,
  events,
  gatewayAccounts,
  importRuns,
  memberships,
  prices,
  users,
  webhookDeliveries,
  webhookEndpoints,
} from "@db/schema";
import { getSetupReadiness, setSetupHidden } from "@/modules/tenancy/setup-readiness";

let pass = 0;
let fail = 0;
function ok(label: string, cond: boolean, detail?: unknown) {
  if (cond) pass++;
  else fail++;
  console.log(cond ? "✓" : "✗", label, !cond && detail !== undefined ? JSON.stringify(detail) : "");
}

const org = await createOrganization({ name: "Business Setup Org" });
const orgId = org.organization.id;
const live = await createBusiness({
  organizationId: orgId,
  name: "Setup",
  defaultCurrency: "USD",
  billingModels: ["usage", "subscriptions", "usage"],
});
const [test] = await systemDb
  .select()
  .from(businesses)
  .where(eq(businesses.liveBusinessId, live.id))
  .limit(1);
const key = org.secret;
const app = await buildApp();
const get = (path: string) =>
  app.inject({ method: "GET", url: path, headers: { authorization: `Bearer ${key}` } });
const patch = (biz: string, body: Record<string, unknown>) =>
  app.inject({
    method: "PATCH",
    url: `/v1/businesses/${biz}`,
    headers: { authorization: `Bearer ${key}`, "idempotency-key": randomUUID() },
    payload: body,
  });
const setup = async (biz: string) => (await get(`/v1/businesses/${biz}/setup`)).json();
const ids = (s: { steps: Array<{ id: string }> }) => s.steps.map((x) => x.id).join(",");
const done = (s: { steps: Array<{ id: string; done: boolean }> }, id: string) =>
  s.steps.find((x) => x.id === id)?.done;

// ── §A the answer is stored, normalised and shared ─────────────────────────────────────────
ok(
  "create: stored in canonical order, deduped",
  JSON.stringify(live.billingModels) === '["subscriptions","usage"]',
  live.billingModels,
);
ok(
  "create: the test twin copies the answer",
  JSON.stringify(test!.billingModels) === '["subscriptions","usage"]',
  test!.billingModels,
);
const biz = (await get(`/v1/businesses/${live.publicId}`)).json();
ok(
  "GET business returns billing_models and onboarding_tracks",
  JSON.stringify(biz.billing_models) === '["subscriptions","usage"]' &&
    biz.onboarding_tracks === null,
  biz,
);

// ── §B the steps follow the answer ─────────────────────────────────────────────────────────
const t0 = await setup(test!.publicId);
ok(
  "subscriptions + usage: plan, meter, usage price, customer, subscription, usage event",
  ids(t0) === "gateway,plan,meter,usage_price,customer,subscription,usage_event",
  t0,
);
ok("test twin: its test gateway settles the gateway step", done(t0, "gateway") === true, t0);
ok(
  "response shape",
  t0.object === "business_setup" &&
    t0.business === test!.publicId &&
    t0.livemode === "test" &&
    t0.currency === "USD" &&
    t0.total === 7 &&
    t0.completed === 1 &&
    t0.ready === false,
  t0,
);
const l0 = await setup(live.publicId);
ok("live: no gateway account, the gateway step is open", done(l0, "gateway") === false, l0);

// ── §C a change on either row reaches the pair ─────────────────────────────────────────────
const p1 = await patch(test!.publicId, {
  billing_models: ["one_time"],
  onboarding_tracks: ["api"],
});
ok("PATCH on the test business: 200", p1.statusCode === 200, p1.json());
const [liveRow] = await systemDb.select().from(businesses).where(eq(businesses.id, live.id));
ok(
  "the live row follows the test row",
  JSON.stringify(liveRow!.billingModels) === '["one_time"]' &&
    JSON.stringify(liveRow!.onboardingTracks) === '["api"]',
  liveRow,
);
const t1 = await setup(test!.publicId);
ok("one-time only: no customer step, a sale", ids(t1) === "gateway,one_time_price,sale", t1);
const v1 = Number(liveRow!.resourceVersion);
await patch(test!.publicId, { billing_models: ["one_time"] });
const [liveAgain] = await systemDb.select().from(businesses).where(eq(businesses.id, live.id));
ok(
  "re-saving the same answer leaves the twin's version alone",
  Number(liveAgain!.resourceVersion) === v1,
  { before: v1, after: liveAgain!.resourceVersion },
);

const bad = await patch(live.publicId, { billing_models: ["seats"] });
ok("a value outside the set: 400", bad.statusCode === 400, bad.json());
const tooMany = await patch(live.publicId, {
  billing_models: ["usage", "usage", "usage", "usage", "usage"],
});
ok("more than four values: 400", tooMany.statusCode === 400, tooMany.json());

await patch(live.publicId, { billing_models: null });
const t2 = await setup(test!.publicId);
ok(
  "null clears the answer on both rows: the generic steps",
  ids(t2) === "gateway,price,customer,first_bill" && t2.billing_models === null,
  t2,
);

// ── §D steps complete from stored state ────────────────────────────────────────────────────
await patch(live.publicId, { billing_models: ["subscriptions", "one_time"] });
const ctx = { organizationId: orgId, businessId: test!.id };
const product = await createProduct({ ...ctx, name: "Pro", kind: "plan" });
await createPrice({
  ...ctx,
  productId: product.id,
  type: "recurring",
  model: "flat",
  currency: "USD",
  amountMinor: 1000,
  interval: "month",
});
const t3 = await setup(test!.publicId);
ok("a recurring price completes the plan step", done(t3, "plan") === true, t3);
ok("…and not the one-time step", done(t3, "one_time_price") === false, t3);
await createCustomer({ ...ctx, email: "setup-check@example.com" });
const t4 = await setup(test!.publicId);
ok("a customer completes the customer step", done(t4, "customer") === true, t4);
ok("the live business is not affected", done(await setup(live.publicId), "plan") === false);

// ── §E scope ───────────────────────────────────────────────────────────────────────────────
const missing = await get(`/v1/businesses/biz_doesnotexist/setup`);
ok("an unknown business: 404", missing.statusCode === 404, missing.json());
const other = await createOrganization({ name: "Business Setup Other Org" });
const cross = await app.inject({
  method: "GET",
  url: `/v1/businesses/${test!.publicId}/setup`,
  headers: { authorization: `Bearer ${other.secret}` },
});
ok("another organization's key: 404", cross.statusCode === 404, cross.json());

// ── §F hide, per member, for the pair ──────────────────────────────────────────────────────
ok("an API key reads hidden: null", t4.hidden === null, t4);
const keyHide = await app.inject({
  method: "PUT",
  url: `/v1/businesses/${test!.publicId}/setup/hidden`,
  headers: { authorization: `Bearer ${key}`, "idempotency-key": randomUUID() },
  payload: { hidden: true },
});
ok("an API key cannot hide: 400", keyHide.statusCode === 400, keyHide.json());
const member = randomUUID();
const other2 = randomUUID();
await setSetupHidden(orgId, test!.id, member, true);
ok(
  "hidden on the test business reads hidden on the live one",
  (await getSetupReadiness(orgId, live.id, member))?.hidden === true,
);
ok(
  "another member still sees it",
  (await getSetupReadiness(orgId, test!.id, other2))?.hidden === false,
);
await setSetupHidden(orgId, test!.id, member, true);
ok("hiding twice is harmless", (await getSetupReadiness(orgId, test!.id, member))?.hidden === true);
await setSetupHidden(orgId, live.id, member, false);
ok(
  "show again from live mode",
  (await getSetupReadiness(orgId, test!.id, member))?.hidden === false,
);

// ── §G See it work: the test checkout and the sample catalog ──────────────────────────────
ok("live: no test_checkout key", !("test_checkout" in (await setup(live.publicId))), null);
ok(
  "test, before any checkout: test_checkout null",
  (await setup(test!.publicId)).test_checkout === null,
);
const inr = await createBusiness({
  organizationId: orgId,
  name: "Setup INR",
  defaultCurrency: "INR",
});
const [inrTest] = await systemDb
  .select()
  .from(businesses)
  .where(eq(businesses.liveBusinessId, inr.id))
  .limit(1);
const seeded = await app.inject({
  method: "POST",
  url: `/v1/businesses/${inrTest!.publicId}/sample_data`,
  headers: { authorization: `Bearer ${key}`, "idempotency-key": randomUUID() },
  payload: {},
});
ok("sample data on a test business: 201", seeded.statusCode === 201, seeded.json());
const samplePrice = (
  await app.inject({
    method: "GET",
    url: `/v1/businesses/${inrTest!.publicId}/prices/sample-plan-monthly`,
    headers: { authorization: `Bearer ${key}` },
  })
).json();
ok("sample prices are in the business's currency", samplePrice.currency === "INR", samplePrice);
const inrCtx = { organizationId: orgId, businessId: inrTest!.id };
const buyer = await createCustomer({ ...inrCtx, email: "sample-buyer@example.com" });
const planPrice = (
  await systemDb.select().from(prices).where(eq(prices.businessId, inrTest!.id))
).find((p) => p.publicId === "sample-plan-monthly")!;
await createSubscription({
  ...inrCtx,
  customerId: buyer.id,
  now: new Date(),
  items: [{ price: planPrice, quantity: 1 }],
});
const del = await app.inject({
  method: "DELETE",
  url: `/v1/businesses/${inrTest!.publicId}/sample_data`,
  headers: { authorization: `Bearer ${key}`, "idempotency-key": randomUUID() },
});
ok(
  "a subscription on a sample price: delete refused 409 sample_data_in_use",
  del.statusCode === 409 && del.json().error?.code === "sample_data_in_use",
  del.json(),
);

// ── §H Go live, API and import tracks ─────────────────────────────────────────────────────
const org3 = await createOrganization({ name: "Go Live Org" });
const o3 = org3.organization.id;
const gl = await createBusiness({ organizationId: o3, name: "Go Live", defaultCurrency: "USD" });
const [glTest] = await systemDb
  .select()
  .from(businesses)
  .where(eq(businesses.liveBusinessId, gl.id))
  .limit(1);
const glIds = (r: Awaited<ReturnType<typeof getSetupReadiness>>) =>
  r?.goLive?.steps.map((x) => x.id).join(",");
const glDone = (r: Awaited<ReturnType<typeof getSetupReadiness>>, id: string) =>
  r?.goLive?.steps.find((x) => x.id === id)?.done;
const apiDone = (r: Awaited<ReturnType<typeof getSetupReadiness>>, id: string) =>
  r?.api.find((x) => x.id === id)?.done;

let r = await getSetupReadiness(o3, glTest!.id);
ok("from test mode, go live names the live business", r?.goLive?.business === gl.publicId, r);
ok("no country: no tax step", glIds(r) === "live_gateway,live_price,sender,brand,team", glIds(r));
ok(
  "a new business: every go-live step open",
  r?.goLive?.steps.every((x) => !x.done) === true,
  r?.goLive,
);
ok("the test gateway does not count for live mode", glDone(r, "live_gateway") === false);
ok("no import yet", r?.imported === false);

// Tax ID: listed for India and the EU only; the organization's ID counts when it issues invoices.
await systemDb
  .update(businesses)
  .set({ address: { country: "in" } })
  .where(eq(businesses.id, gl.id));
r = await getSetupReadiness(o3, gl.id);
ok("India: tax step listed, open", glDone(r, "tax_id") === false && r?.goLive?.country === "IN");
await systemDb
  .update(businesses)
  .set({ address: { country: "US" } })
  .where(eq(businesses.id, gl.id));
ok(
  "from live mode: no live_gateway/live_price (Stage 2 reads them)",
  glIds(await getSetupReadiness(o3, gl.id)) === "sender,brand,team",
  glIds(await getSetupReadiness(o3, gl.id)),
);
ok("US: no tax step", !glIds(await getSetupReadiness(o3, gl.id))?.includes("tax_id"));
await systemDb
  .update(businesses)
  .set({ address: { country: "DE" }, taxRegistrationNumber: "DE123456789" })
  .where(eq(businesses.id, gl.id));
ok("Germany with a VAT ID: done", glDone(await getSetupReadiness(o3, gl.id), "tax_id") === true);

// Sender needs both a From name and a reply-to; logo is the brand step.
await systemDb
  .update(businesses)
  .set({ emailConfig: { fromName: "Go Live" }, logoUrl: "https://example.com/logo.png" })
  .where(eq(businesses.id, gl.id));
r = await getSetupReadiness(o3, glTest!.id);
ok("From name only: sender open", glDone(r, "sender") === false);
ok("logo set: brand done", glDone(r, "brand") === true);
await systemDb
  .update(businesses)
  .set({ emailConfig: { fromName: "Go Live", replyTo: "billing@example.com" } })
  .where(eq(businesses.id, gl.id));
ok(
  "From name + reply-to: sender done",
  glDone(await getSetupReadiness(o3, glTest!.id), "sender") === true,
);

// A price in test mode is not a live catalog.
const prodT = await createProduct({ organizationId: o3, businessId: glTest!.id, name: "Plan" });
await createPrice({
  organizationId: o3,
  businessId: glTest!.id,
  productId: prodT.id,
  currency: "USD",
  amountMinor: 1000,
  type: "recurring",
  model: "flat",
  interval: "month",
});
ok(
  "test price only: live_price open",
  glDone(await getSetupReadiness(o3, glTest!.id), "live_price") === false,
);
const prodL = await createProduct({ organizationId: o3, businessId: gl.id, name: "Plan" });
await createPrice({
  organizationId: o3,
  businessId: gl.id,
  productId: prodL.id,
  currency: "USD",
  amountMinor: 1000,
  type: "recurring",
  model: "flat",
  interval: "month",
});
ok("live price: done", glDone(await getSetupReadiness(o3, glTest!.id), "live_price") === true);

// A live account that charges the currency, by the router's rule.
await systemDb.insert(gatewayAccounts).values({
  organizationId: o3,
  businessId: gl.id,
  publicId: `gwa_${randomUUID().slice(0, 12)}`,
  gatewayKey: "stripe",
  label: "Stripe live",
  livemode: true,
  credentialsEnc: "x",
  currencies: ["EUR"],
});
ok(
  "live account in another currency: open",
  glDone(await getSetupReadiness(o3, glTest!.id), "live_gateway") === false,
);
await systemDb.insert(gatewayAccounts).values({
  organizationId: o3,
  businessId: gl.id,
  publicId: `gwa_${randomUUID().slice(0, 12)}`,
  gatewayKey: "stripe",
  label: "Stripe live USD",
  livemode: true,
  credentialsEnc: "x",
  currencies: ["USD"],
});
ok(
  "live account in USD: done",
  glDone(await getSetupReadiness(o3, glTest!.id), "live_gateway") === true,
);

// Team: a second member. Sign-up through this helper makes no member, so add two.
for (let i = 0; i < 2; i++) {
  const [u] = await systemDb
    .insert(users)
    .values({
      publicId: `usr_${randomUUID().slice(0, 12)}`,
      email: `gl-${randomUUID()}@example.com`,
    })
    .returning();
  await systemDb.insert(memberships).values({ organizationId: o3, userId: u!.id, role: "admin" });
  const teamDone = glDone(await getSetupReadiness(o3, gl.id), "team");
  ok(`${i + 1} member(s): team ${i ? "done" : "open"}`, teamDone === (i === 1));
}

// API track: the sign-up key is a dashboard key and does not count; an API key, used once.
r = await getSetupReadiness(o3, glTest!.id);
ok("only the dashboard key: api_key open", apiDone(r, "api_key") === false, r?.api);
const minted = await createApiKey(o3, "test");
r = await getSetupReadiness(o3, glTest!.id);
ok("an API key: api_key done", apiDone(r, "api_key") === true);
ok("an unused key: api_call open", apiDone(r, "api_call") === false);
await app.inject({
  method: "GET",
  url: `/v1/businesses/${glTest!.publicId}/setup`,
  headers: { authorization: `Bearer ${minted.secret}` },
});
let called = false;
for (let i = 0; i < 20 && !called; i++) {
  called = apiDone(await getSetupReadiness(o3, glTest!.id), "api_call") === true;
  if (!called) await new Promise((res) => setTimeout(res, 100));
}
ok("after a request: api_call done", called);
const [ep] = await systemDb
  .insert(webhookEndpoints)
  .values({
    organizationId: o3,
    businessId: glTest!.id,
    publicId: `whe_${randomUUID().slice(0, 12)}`,
    url: "https://example.com/hook",
    signingSecret: "x",
    livemode: "test",
  })
  .returning();
const [ev] = await systemDb
  .insert(events)
  .values({
    organizationId: o3,
    businessId: glTest!.id,
    publicId: `evt_${randomUUID().slice(0, 12)}`,
    type: "invoice.paid",
    data: {},
  })
  .returning();
await systemDb
  .insert(webhookDeliveries)
  .values({ organizationId: o3, eventId: ev!.id, endpointId: ep!.id, status: "failed" });
ok(
  "a failed delivery: webhook open",
  apiDone(await getSetupReadiness(o3, gl.id), "webhook") === false,
);
await systemDb
  .insert(webhookDeliveries)
  .values({ organizationId: o3, eventId: ev!.id, endpointId: ep!.id, status: "delivered" });
ok(
  "a delivered test webhook counts from live mode too",
  apiDone(await getSetupReadiness(o3, gl.id), "webhook") === true,
);

// Import: a finished run on the test business.
await systemDb
  .insert(importRuns)
  .values({ organizationId: o3, businessId: glTest!.id, sourceName: "csv", status: "failed" });
ok("a failed import: not imported", (await getSetupReadiness(o3, gl.id))?.imported === false);
await systemDb
  .insert(importRuns)
  .values({ organizationId: o3, businessId: glTest!.id, sourceName: "csv", status: "succeeded" });
ok("a finished import: imported", (await getSetupReadiness(o3, gl.id))?.imported === true);

const glRoute = await app.inject({
  method: "GET",
  url: `/v1/businesses/${glTest!.publicId}/setup`,
  headers: { authorization: `Bearer ${org3.secret}` },
});
const glBody = glRoute.json();
ok(
  "route: go_live counts, api_steps, imported",
  glBody.go_live?.business === gl.publicId &&
    glBody.go_live.completed === glBody.go_live.total &&
    glBody.api_steps.length === 3 &&
    glBody.imported === true,
  glBody,
);
ok("route: stage 2 counts unchanged by go live", glBody.total === glBody.steps.length, glBody);

await app.close();
await closeDb();
console.log(
  fail === 0
    ? `\n✅ BUSINESS-SETUP: PASS — ${pass} checks`
    : `\n❌ BUSINESS-SETUP: FAIL — ${fail}/${pass + fail} failed`,
);
process.exit(fail ? 1 : 0);
