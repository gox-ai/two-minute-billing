/**
 * verify:address-field-rules — configurable address requiredness on checkout and the buyer
 * portal (0334), end to end through the HTTP routes.
 *
 * Proves: defaults are unchanged; `show` makes a field optional; a hidden or read-only
 * portal key keeps the stored value; the region is one pair; email-only is allowed without tax; the
 * tax guard refuses a save AND forces the key at runtime; `billing_details_complete`
 * follows the effective config; the 0334 data step rewrites old stored values.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { eq, sql } from "drizzle-orm";
import { buildApp } from "@/index";
import { withTenant, closeDb, systemDb } from "@/platform/db";
import { createOrganization, createBusiness } from "@/modules/tenancy/service";
import { createGatewayAccount } from "@/modules/gateway/service";
import { createProduct, createPrice } from "@/modules/catalog/service";
import { createCheckoutSession } from "@/modules/checkout/service";
import { createCustomer } from "@/modules/customers/service";
import { createPortalSession } from "@/modules/customer-portal/service";
import { createFlatTaxRate, configureIndiaGst } from "@/modules/tax/service";
import { lookupPostal } from "@/platform/postal-lookup";
import { clearPublicRateLimits } from "./lib/rate-limit-reset";
import { businesses, customers } from "@db/schema";

let pass = 0;
let fail = 0;
function ok(name: string, cond: boolean, detail = "") {
  if (cond) pass++;
  else fail++;
  console.log(`${cond ? "✅" : "❌"} ${name}${detail && !cond ? ` — ${detail}` : ""}`);
}

type Res = { statusCode: number; payload: string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const json = (r: Res): any => {
  try {
    return JSON.parse(r.payload);
  } catch {
    return {};
  }
};
const show = (r: Res) => `${r.statusCode} ${r.payload.slice(0, 300)}`;

const app = await buildApp({ logger: false });
await clearPublicRateLimits();

const org = await createOrganization({ name: "Address Rules Co" });
const orgId = org.organization.id;
const secret = org.secret;

async function newBusiness(name: string, currency = "USD") {
  const biz = await createBusiness({
    organizationId: orgId,
    name,
    defaultCurrency: currency,
    livemode: "test",
  });
  await createGatewayAccount({
    organizationId: orgId,
    businessId: biz.id,
    gatewayKey: "tmtest",
    label: "TM Test",
    credentials: {},
  });
  const product = await createProduct({ organizationId: orgId, businessId: biz.id, name: "Plan" });
  const price = await createPrice({
    organizationId: orgId,
    businessId: biz.id,
    productId: product.id,
    type: "recurring",
    model: "flat",
    currency,
    amountMinor: 5000,
    interval: "month",
  });
  return { biz, price };
}

const req = (method: "GET" | "POST" | "PATCH", url: string, token: string, payload?: unknown) =>
  app.inject({
    method,
    url,
    headers: {
      authorization: `Bearer ${token}`,
      ...(method !== "GET" ? { "idempotency-key": crypto.randomUUID() } : {}),
    },
    ...(payload !== undefined ? { payload: payload as object } : {}),
  }) as unknown as Promise<Res>;

const patchBiz = (bizPid: string, body: unknown) =>
  req("PATCH", `/v1/businesses/${bizPid}`, secret, body);
const getBiz = (bizPid: string) => req("GET", `/v1/businesses/${bizPid}`, secret);

async function checkoutToken(businessId: string, pricePid: string) {
  const s = await createCheckoutSession({
    organizationId: orgId,
    businessId,
    priceId: pricePid,
    quantity: 1,
  });
  return s.token;
}
const postCheckoutCustomer = (token: string, address: Record<string, string>) =>
  req("POST", "/checkout/v1/customer", token, { email: "buyer@example.com", address });

async function portalToken(businessId: string, customerId: string) {
  const link = await createPortalSession({ organizationId: orgId, businessId, customerId });
  const ex = (await app.inject({
    method: "POST",
    url: "/portal/v1/session",
    headers: { authorization: `Bearer ${link.accessToken}` },
  })) as unknown as Res;
  return String(json(ex).token ?? "");
}

const setStored = (businessId: string, set: Partial<typeof businesses.$inferInsert>) =>
  withTenant(orgId, (tx) => tx.update(businesses).set(set).where(eq(businesses.id, businessId)));

const US = {
  line1: "1 Main St",
  city: "Austin",
  state_code: "TX",
  postal_code: "78701",
  country: "US",
};

// ── A. Defaults unchanged ────────────────────────────────────────────────────
const plain = await newBusiness("Plain");
{
  const g = json(await getBiz(plain.biz.publicId));
  ok(
    "GET business: resolved portal_field_config with every key, defaults",
    g.portal_field_config?.["billing.line1"] === "show" &&
      g.portal_field_config?.["billing.postal_code"] === "mandatory" &&
      g.portal_field_config?.["customer.first_name"] === "mandatory" &&
      g.portal_field_config?.["customer.phone"] === "show" &&
      g.portal_field_config?.["billing.line2"] === "show" &&
      Object.keys(g.portal_field_config ?? {}).length === 13,
    JSON.stringify(g.portal_field_config),
  );
  ok(
    "GET business: no tax → address_field_locks both false",
    g.address_field_locks?.country === false && g.address_field_locks?.state_code === false,
    JSON.stringify(g.address_field_locks),
  );

  const tok = await checkoutToken(plain.biz.id, plain.price.publicId);
  const noZip = await postCheckoutCustomer(tok, { line1: "1 Main St", country: "US" });
  const det = JSON.stringify(json(noZip).error?.details ?? {});
  ok(
    "checkout defaults: state and ZIP still required for a US address",
    noZip.statusCode === 400 && /required for United States/.test(det),
    show(noZip),
  );
  const noLine1 = await postCheckoutCustomer(tok, { ...US, line1: "", city: "" });
  ok("checkout defaults: line1 and city are optional", noLine1.statusCode === 200, show(noLine1));
  const full = await postCheckoutCustomer(tok, { ...US, first_name: "Pat" });
  ok("checkout defaults: a complete address is accepted", full.statusCode === 200, show(full));
  ok(
    "checkout defaults: billing_details_complete as before",
    json(full).billing_details_complete === true,
    show(full),
  );
}

// ── B. `mandatory` makes city required on checkout ───────────────────────────
{
  const r = await patchBiz(plain.biz.publicId, {
    checkout_field_config: { "billing.city": "mandatory" },
  });
  ok("PATCH: checkout billing.city → mandatory accepted", r.statusCode === 200, show(r));
  const tok = await checkoutToken(plain.biz.id, plain.price.publicId);
  const { city: _c, ...noCity } = US;
  const res = await postCheckoutCustomer(tok, noCity);
  ok(
    "checkout: a mandatory city cannot be blank",
    res.statusCode === 400 && /City is required/.test(JSON.stringify(json(res).error ?? {})),
    show(res),
  );
  await setStored(plain.biz.id, { checkoutFieldConfig: null });
}

// ── C. Email-only: name and country may be hidden when nothing locks them ───
{
  const allHidden = Object.fromEntries(
    [
      "customer.first_name",
      "customer.last_name",
      "customer.phone",
      "customer.company",
      "billing.line1",
      "billing.line2",
      "billing.line3",
      "billing.city",
      "billing.state",
      "billing.state_code",
      "billing.postal_code",
      "billing.country",
    ].map((k) => [k, "hide"]),
  );
  const c = await patchBiz(plain.biz.publicId, {
    checkout_field_config: allHidden,
    portal_field_config: allHidden,
  });
  ok(
    "PATCH: an email-only checkout and portal are accepted without tax",
    c.statusCode === 200,
    show(c),
  );
  const tok = await checkoutToken(plain.biz.id, plain.price.publicId);
  const res = await postCheckoutCustomer(tok, {});
  ok(
    "checkout: email alone completes the details step",
    res.statusCode === 200 && json(res).billing_details_complete === true,
    show(res),
  );
  await setStored(plain.biz.id, { checkoutFieldConfig: null, portalFieldConfig: null });
}

// ── D. Portal: defaults, hidden/read-only keep stored, region pair ───────────
{
  const cus = await createCustomer({
    organizationId: orgId,
    businessId: plain.biz.id,
    email: "portal-rules@example.com",
    address: {
      line1: "1 Old St",
      line2: "Suite 9",
      city: "Austin",
      state: "Texas",
      stateCode: "TX",
      postalCode: "78701",
      country: "US",
      firstName: "Pat",
      lastName: "Stored",
      phone: "+15125550100",
    },
  });
  const tok = await portalToken(plain.biz.id, cus.id);
  const base = {
    ...US,
    line1: "1 Old St",
    line2: "Suite 9",
    first_name: "Pat",
    last_name: "Stored",
    phone: "+15125550100",
  };
  const patchMe = (address: Record<string, string | null>) =>
    req("PATCH", "/portal/v1/me", tok, { address });

  const noPhone = await patchMe({ ...base, phone: null });
  ok("portal defaults: phone optional", noPhone.statusCode === 200, show(noPhone));
  await setStored(plain.biz.id, {
    portalFieldConfig: { "customer.phone": "mandatory", "billing.city": "mandatory" },
  });
  const phoneReq = await patchMe({ ...base, phone: null });
  ok("portal: a mandatory phone is required", phoneReq.statusCode === 400, show(phoneReq));
  const noFirst = await patchMe({ ...base, first_name: null, company: "Acme" });
  ok("portal defaults: first name required", noFirst.statusCode === 400, show(noFirst));
  const noCity = await patchMe({ ...base, city: null });
  ok("portal: a mandatory city is required", noCity.statusCode === 400, show(noCity));
  await setStored(plain.biz.id, { portalFieldConfig: null });

  const me = json(await req("GET", "/portal/v1/me", tok));
  ok(
    "portal payload carries field_config and address_field_locks",
    me.field_config?.["billing.line1"] === "show" && me.address_field_locks?.country === false,
    JSON.stringify({ f: me.field_config, l: me.address_field_locks }),
  );

  let r = await patchBiz(plain.biz.publicId, {
    portal_field_config: {
      "billing.line2": "hide",
      "billing.line1": "read_only",
      "billing.state": "read_only",
    },
  });
  ok("PATCH: portal hide/read_only accepted", r.statusCode === 200, show(r));
  ok(
    "PATCH response: resolved portal_field_config",
    json(r).portal_field_config?.["billing.line1"] === "read_only" &&
      json(r).portal_field_config?.["billing.city"] === "show",
    show(r),
  );

  r = await patchMe({
    ...base,
    line1: "999 Changed Rd",
    line2: "Changed",
    city: "Sacramento",
    state_code: "CA",
    postal_code: "95814",
  });
  ok("portal: save with hidden/read-only keys succeeds", r.statusCode === 200, show(r));
  const [row] = await withTenant(orgId, (tx) =>
    tx.select().from(customers).where(eq(customers.id, cus.id)).limit(1),
  );
  ok(
    "portal: hidden line2 keeps the stored value",
    row?.addressLine2 === "Suite 9",
    String(row?.addressLine2),
  );
  ok(
    "portal: read-only line1 cannot be changed through the API",
    row?.addressLine1 === "1 Old St",
    String(row?.addressLine1),
  );
  ok("portal: editable city changed", row?.city === "Sacramento", String(row?.city));
  ok(
    "portal: editable state_code moves the state name with it (no stored name next to a new code)",
    row?.stateCode === "CA" && row?.state === "California",
    `${row?.state}/${row?.stateCode}`,
  );

  // billing_details_complete follows the effective config.
  await setStored(plain.biz.id, {
    portalFieldConfig: { "billing.line1": "hide" },
  });
  await withTenant(orgId, (tx) =>
    tx.update(customers).set({ addressLine1: null }).where(eq(customers.id, cus.id)),
  );
  const me2 = json(await req("GET", "/portal/v1/me", tok));
  ok(
    "portal: a hidden line1 does not block billing_details_complete",
    me2.customer?.billing_details_complete === true,
    JSON.stringify(me2.customer),
  );
  await setStored(plain.biz.id, { portalFieldConfig: { "billing.line1": "mandatory" } });
  const me3 = json(await req("GET", "/portal/v1/me", tok));
  ok(
    "portal: a required, empty line1 still blocks it",
    me3.customer?.billing_details_complete === false &&
      me3.customer?.billing_details_missing?.includes("line1"),
    JSON.stringify(me3.customer),
  );
  await setStored(plain.biz.id, { portalFieldConfig: null });
  await withTenant(orgId, (tx) =>
    tx.update(customers).set({ postalCode: null }).where(eq(customers.id, cus.id)),
  );
  const me4 = json(await req("GET", "/portal/v1/me", tok));
  ok(
    "portal defaults: a missing postal code blocks and is named",
    me4.customer?.billing_details_complete === false &&
      me4.customer?.billing_details_missing?.join() === "postal_code",
    JSON.stringify(me4.customer),
  );
}

// ── D2. A hidden city and state fill in from the postal code on save ─────────
{
  await systemDb.execute(sql`
    INSERT INTO postal_codes (country, postal_code, place_name, admin1_name, state_code) VALUES
      ('IN', '600001', 'Chennai', 'Tamil Nadu', 'TN'),
      ('IN', '600002', 'Alpha', 'Tamil Nadu', 'TN'),
      ('IN', '600002', 'Beta', 'Tamil Nadu', 'TN')
    ON CONFLICT DO NOTHING`);
  const hid = await newBusiness("Hidden place");
  await setStored(hid.biz.id, {
    portalFieldConfig: {
      "billing.city": "hide",
      "billing.state": "hide",
      "billing.state_code": "hide",
    },
  });
  const cus = await createCustomer({
    organizationId: orgId,
    businessId: hid.biz.id,
    email: "hidden-place@example.com",
    firstName: "Pat",
  });
  const tok = await portalToken(hid.biz.id, cus.id);
  const r = await req("PATCH", "/portal/v1/me", tok, {
    address: { country: "IN", postal_code: "600001", first_name: "Pat" },
  });
  ok("portal: save with hidden city and state succeeds", r.statusCode === 200, show(r));
  const [row] = await withTenant(orgId, (tx) =>
    tx.select().from(customers).where(eq(customers.id, cus.id)).limit(1),
  );
  ok(
    "portal: hidden city and state fill from PIN 600001",
    row?.city === "Chennai" && row?.stateCode === "TN" && row?.state === "Tamil Nadu",
    `${row?.city}/${row?.stateCode}/${row?.state}`,
  );
  const keep = await createCustomer({
    organizationId: orgId,
    businessId: hid.biz.id,
    email: "explicit-city@example.com",
    address: { city: "Elsewhere", postalCode: "600001", country: "IN" },
  });
  ok(
    "an explicit city is never overwritten; the empty state still fills",
    keep.city === "Elsewhere" && keep.stateCode === "TN",
    `${keep.city}/${keep.stateCode}`,
  );
  const many = await createCustomer({
    organizationId: orgId,
    businessId: hid.biz.id,
    email: "two-places@example.com",
    address: { postalCode: "600002", country: "IN" },
  });
  ok(
    "several places for a code: the city stays empty, the state fills",
    many.city === null && many.stateCode === "TN",
    `${many.city}/${many.stateCode}`,
  );
  const typed = await createCustomer({
    organizationId: orgId,
    businessId: hid.biz.id,
    email: "typed-state@example.com",
    address: { postalCode: "600001", country: "IN", stateCode: "KA" },
  });
  ok("an explicit state is never overwritten", typed.stateCode === "KA", String(typed.stateCode));

  // The PIN changes: the hidden city and state belong to the old code, so they follow the new one.
  await systemDb.execute(sql`
    INSERT INTO postal_codes (country, postal_code, place_name, admin1_name, state_code) VALUES
      ('IN', '560001', 'Bengaluru', 'Karnataka', 'KA')
    ON CONFLICT DO NOTHING`);
  const moved = await req("PATCH", "/portal/v1/me", tok, {
    address: { country: "IN", postal_code: "560001", first_name: "Pat", city: "Chennai" },
  });
  ok("portal: new PIN with hidden city and state saves", moved.statusCode === 200, show(moved));
  const [after] = await withTenant(orgId, (tx) =>
    tx.select().from(customers).where(eq(customers.id, cus.id)).limit(1),
  );
  ok(
    "portal: hidden city and state follow a new PIN (560001 → Bengaluru, KA)",
    after?.city === "Bengaluru" && after?.stateCode === "KA",
    `${after?.city}/${after?.stateCode}`,
  );
  const same = await req("PATCH", "/portal/v1/me", tok, {
    address: { country: "IN", postal_code: "560001", first_name: "Pat", line2: "Floor 2" },
  });
  const [kept] = await withTenant(orgId, (tx) =>
    tx.select().from(customers).where(eq(customers.id, cus.id)).limit(1),
  );
  ok(
    "portal: same PIN keeps the hidden city",
    same.statusCode === 200 && kept?.city === "Bengaluru" && kept?.stateCode === "KA",
    `${kept?.city}/${kept?.stateCode}`,
  );
}

// ── E. Tax guard: any region locks country ───────────────────────────────────
const taxed = await newBusiness("Taxed");
await createFlatTaxRate({
  organizationId: orgId,
  businessId: taxed.biz.id,
  name: "Sales tax",
  country: "US",
  state: "TX",
  rateBps: 825,
});
{
  const g = json(await getBiz(taxed.biz.publicId));
  ok(
    "GET business: tax region → address_field_locks.country true",
    g.address_field_locks?.country === true && g.address_field_locks?.state_code === false,
    JSON.stringify(g.address_field_locks),
  );
  const c = await patchBiz(taxed.biz.publicId, {
    checkout_field_config: { "billing.country": "show" },
  });
  ok(
    "PATCH: checkout country → show refused while tax is set up",
    c.statusCode === 400 &&
      json(c).error?.message === "Billing country must stay required while tax is set up.",
    show(c),
  );
  const hiddenUnderTax = await patchBiz(taxed.biz.publicId, {
    checkout_field_config: { "billing.country": "hide" },
  });
  ok(
    "PATCH: checkout country → hide refused while tax is set up",
    hiddenUnderTax.statusCode === 400 &&
      json(hiddenUnderTax).error?.message ===
        "Billing country must stay required while tax is set up.",
    show(hiddenUnderTax),
  );
  const p = await patchBiz(taxed.biz.publicId, {
    portal_field_config: { "billing.country": "read_only" },
  });
  ok(
    "PATCH: portal country → read_only refused while tax is set up",
    p.statusCode === 400,
    show(p),
  );

  // Runtime: a stored "show" (saved before tax existed) is forced back to mandatory.
  await setStored(taxed.biz.id, { checkoutFieldConfig: { "billing.country": "show" } });
  const tok = await checkoutToken(taxed.biz.id, taxed.price.publicId);
  const noCountry = await postCheckoutCustomer(tok, { line1: "1 Main St" });
  ok(
    "runtime: tax forces country on checkout despite a stored show",
    noCountry.statusCode === 400 && /Country is required/.test(noCountry.payload),
    show(noCountry),
  );
  // Control: the same stored config without tax lets it through.
  await setStored(plain.biz.id, { checkoutFieldConfig: { "billing.country": "show" } });
  const tok2 = await checkoutToken(plain.biz.id, plain.price.publicId);
  const ctl = await postCheckoutCustomer(tok2, { line1: "1 Main St" });
  ok(
    "control: without tax a stored show leaves country optional",
    ctl.statusCode === 200,
    show(ctl),
  );
  await setStored(plain.biz.id, { checkoutFieldConfig: null });
  await setStored(taxed.biz.id, { checkoutFieldConfig: null });
}

// ── F. GST locks state_code too ──────────────────────────────────────────────
const gst = await newBusiness("GST", "INR");
await configureIndiaGst({
  organizationId: orgId,
  businessId: gst.biz.id,
  homeStateCode: "TN",
  cgstBps: 900,
  sgstBps: 900,
});
{
  const g = json(await getBiz(gst.biz.publicId));
  ok(
    "GET business: GST region → both locks true",
    g.address_field_locks?.country === true && g.address_field_locks?.state_code === true,
    JSON.stringify(g.address_field_locks),
  );
  const p = await patchBiz(gst.biz.publicId, {
    portal_field_config: { "billing.state_code": "show" },
  });
  ok(
    "PATCH: portal state_code → show refused under GST",
    p.statusCode === 400 &&
      String(json(p).error?.message).startsWith("State must stay required while GST is set up."),
    show(p),
  );
  await setStored(gst.biz.id, {
    checkoutFieldConfig: { "billing.state_code": "hide" },
    portalFieldConfig: { "billing.state_code": "show" },
  });
  // A stored hide under GST, with the postal code required, is filled from the postal code;
  // a code with no postal data still needs the state.
  const tok = await checkoutToken(gst.biz.id, gst.price.publicId);
  const noState = await postCheckoutCustomer(tok, {
    line1: "1 MG Road",
    city: "Chennai",
    postal_code: "999999",
    country: "IN",
  });
  ok(
    "runtime: GST still needs the state when the postal code is not in our data",
    noState.statusCode === 400,
    show(noState),
  );
  const known = await lookupPostal("IN", "600001");
  if (known?.stateCode) {
    const filled = await postCheckoutCustomer(await checkoutToken(gst.biz.id, gst.price.publicId), {
      line1: "1 MG Road",
      postal_code: "600001",
      country: "IN",
    });
    const id = json(filled).id as string | undefined;
    const [row] = id
      ? await systemDb.select().from(customers).where(eq(customers.publicId, id)).limit(1)
      : [];
    ok(
      "runtime: a stored hide under GST is filled from the postal code (postalFilledKeys)",
      filled.statusCode === 200 && row?.stateCode === known.stateCode,
      `${show(filled)} state_code=${row?.stateCode}`,
    );
  }
  const g2 = json(await getBiz(gst.biz.publicId));
  ok(
    "GET business: portal_field_config shows the forced state_code",
    g2.portal_field_config?.["billing.state_code"] === "mandatory",
    JSON.stringify(g2.portal_field_config),
  );
}

// ── G. The 0334 data step ────────────────────────────────────────────────────
{
  const legacy = await newBusiness("Legacy");
  await setStored(legacy.biz.id, {
    checkoutFieldConfig: {
      "billing.city": "show",
      "billing.state_code": "hide",
      "billing.postal_code": "show",
      "billing.line1": "show",
      "customer.phone": "hide",
    },
  });
  const file = readFileSync(
    resolve(process.cwd(), "db/migrations/0334_address_field_rules.sql"),
    "utf8",
  );
  const update = file.split("--> statement-breakpoint")[1]!.trim().replace(/;\s*$/, "");
  await withTenant(orgId, (tx) => tx.execute(sql.raw(`${update} AND id = '${legacy.biz.id}'`)));
  const [row] = await withTenant(orgId, (tx) =>
    tx
      .select({ cfg: businesses.checkoutFieldConfig })
      .from(businesses)
      .where(eq(businesses.id, legacy.biz.id)),
  );
  const cfg = row?.cfg as Record<string, string> | null;
  ok(
    "0334: stored show/hide on line1/city/state_code/postal_code → mandatory",
    cfg?.["billing.city"] === "mandatory" &&
      cfg?.["billing.state_code"] === "mandatory" &&
      cfg?.["billing.postal_code"] === "mandatory" &&
      cfg?.["billing.line1"] === "mandatory",
    JSON.stringify(cfg),
  );
  ok("0334: other keys untouched", cfg?.["customer.phone"] === "hide", JSON.stringify(cfg));
}

// ── H. Per-session field config laid over the business matrix ───────────────
{
  const mint = (bizPid: string, pricePid: string, extra: Record<string, unknown>) =>
    req("POST", `/v1/businesses/${bizPid}/checkout_sessions`, secret, {
      items: [{ price: pricePid }],
      ...extra,
    });
  const view = (tok: string) => req("GET", "/checkout/v1/session", tok);
  const lineOnly = { ...US, line1: "" };

  await setStored(plain.biz.id, { checkoutFieldConfig: { "billing.line1": "hide" } });
  const m = await mint(plain.biz.publicId, plain.price.publicId, {
    field_config: { "billing.line1": "mandatory" },
  });
  const tok = String(json(m).token ?? "");
  ok(
    "session field_config: mint returns it",
    m.statusCode === 201 && json(m).field_config?.["billing.line1"] === "mandatory",
    show(m),
  );
  const v = json(await view(tok));
  ok(
    "session field_config: the view shows line1 mandatory over the business hide",
    v.field_config?.["billing.line1"] === "mandatory",
    JSON.stringify(v.field_config),
  );
  const refused = await postCheckoutCustomer(tok, lineOnly);
  ok(
    "session field_config: a details save without line1 is refused",
    refused.statusCode === 400,
    show(refused),
  );
  const accepted = await postCheckoutCustomer(tok, US);
  ok("session field_config: line1 is accepted", accepted.statusCode === 200, show(accepted));
  const got = await req(
    "GET",
    `/v1/businesses/${plain.biz.publicId}/checkout_sessions/${json(m).id}`,
    secret,
  );
  ok(
    "session field_config: retrieve returns it",
    json(got).field_config?.["billing.line1"] === "mandatory",
    show(got),
  );

  // Without the override the business setting still rules.
  const plainTok = (await mint(plain.biz.publicId, plain.price.publicId, {})) as Res;
  const pv = json(await view(String(json(plainTok).token)));
  ok(
    "session field_config: absent → business setting, response null",
    pv.field_config?.["billing.line1"] === "hide" && json(plainTok).field_config === null,
    show(plainTok),
  );
  const pNoLine = await postCheckoutCustomer(String(json(plainTok).token), lineOnly);
  ok(
    "session field_config: absent → line1 stays optional",
    pNoLine.statusCode === 200,
    show(pNoLine),
  );
  await setStored(plain.biz.id, { checkoutFieldConfig: null });

  // Locks apply to the merged matrix.
  const lock = await mint(gst.biz.publicId, gst.price.publicId, {
    field_config: { "billing.state_code": "hide", "billing.postal_code": "show" },
  });
  ok(
    "session field_config: a GST lock break is refused at mint",
    lock.statusCode === 400 &&
      String(json(lock).error?.message).startsWith("State must stay required while GST is set up."),
    show(lock),
  );
  const unk = await mint(plain.biz.publicId, plain.price.publicId, {
    field_config: { "billing.nope": "show" },
  });
  ok("session field_config: an unknown key is refused", unk.statusCode === 400, show(unk));
  const badState = await mint(plain.biz.publicId, plain.price.publicId, {
    field_config: { "billing.line1": "read_only" },
  });
  ok(
    "session field_config: an unknown state is refused",
    badState.statusCode === 400,
    show(badState),
  );
  const chg = await mint(plain.biz.publicId, plain.price.publicId, {
    mode: "change",
    subscription: "sub_XXXXXXXXXXXX01",
    field_config: { "billing.line1": "mandatory" },
  });
  ok(
    "session field_config: change mode is refused",
    chg.statusCode === 400 && /field_config/.test(show(chg)),
    show(chg),
  );
}

console.log(`\n${pass} passed, ${fail} failed`);
await app.close();
await closeDb();
process.exit(fail ? 1 : 0);
