/**
 * Checkout completion and coupon invoices never ask for a second pool connection while
 * holding one (pentest S-H1). Pool of 2, detector armed: fixtures build in `warn`, the
 * burst runs in `throw`; a nested use fails with its stack, one the detector misses hangs
 * and times out.
 *
 *   DB_POOL_MAX=2 NESTED_TX_CHECK=warn tsx scripts/lib/verify-run.ts scripts/verify-pool-nesting-checkout.ts
 */
import { eq } from "drizzle-orm";
import { buildApp } from "@/index";
import { closeDb, setNestedTxCheck, withTenant } from "@/platform/db";
import { createOrganization, createBusiness } from "@/modules/tenancy/service";
import { createGatewayAccount } from "@/modules/gateway/service";
import { createProduct, createPrice } from "@/modules/catalog/service";
import { createCoupon } from "@/modules/coupons/service";
import { createCustomer } from "@/modules/customers/service";
import { vaultPaymentMethod } from "@/modules/payment-methods/service";
import { businesses } from "@db/schema";
import { clearPublicRateLimits } from "./lib/rate-limit-reset";

const BURST = 6;
const TIMEOUT_MS = 30_000;

const app = await buildApp({ logger: false });
await clearPublicRateLimits();

const org = await createOrganization({ name: "Pool Nesting Checkout Org" });
const orgId = org.organization.id;
const biz = await createBusiness({
  organizationId: orgId,
  name: "Biz",
  defaultCurrency: "USD",
  livemode: "test",
  timezone: "UTC",
});
const ctx = { organizationId: orgId, businessId: biz.id };
await withTenant(orgId, (tx) =>
  tx.update(businesses).set({ allowCustomerCoupons: true }).where(eq(businesses.id, biz.id)),
);
await createGatewayAccount({ ...ctx, gatewayKey: "tmtest", label: "TM Test", credentials: {} });
await createCoupon({
  ...ctx,
  code: "POOL10",
  kind: "percentage",
  percentOffBps: 1000,
  durationType: "forever",
});
const product = await createProduct({ ...ctx, name: "Team" });
const price = await createPrice({
  ...ctx,
  productId: product.id,
  type: "recurring",
  model: "flat",
  currency: "USD",
  amountMinor: 4900,
  interval: "month",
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
const json = (r: { body: string }) => JSON.parse(r.body);
const call = (path: string, token: string, method: "GET" | "POST", payload?: unknown) =>
  app.inject({
    method,
    url: path,
    remoteAddress: "203.0.113.7",
    headers: {
      authorization: `Bearer ${token}`,
      ...(method === "POST" ? { "idempotency-key": crypto.randomUUID() } : {}),
    },
    ...(payload !== undefined ? { payload: payload as object } : {}),
  });

// Sessions with an applied coupon (built in `warn`).
const tokens: string[] = [];
for (let i = 0; i < BURST; i++) {
  const m = await app.inject({
    method: "POST",
    url: `/v1/businesses/${biz.publicId}/checkout_sessions`,
    headers: { authorization: `Bearer ${org.secret}`, "idempotency-key": crypto.randomUUID() },
    payload: { price: price.publicId },
  });
  const { token } = json(m) as { token: string };
  const c = await call("/checkout/v1/customer", token, "POST", {
    email: `pool-co-${i}@example.com`,
    address,
  });
  const cp = await call("/checkout/v1/coupon", token, "POST", { code: "POOL10" });
  if (c.statusCode >= 300 || cp.statusCode >= 300)
    console.log(`fixture ${i}: customer ${c.statusCode} coupon ${cp.statusCode} ${cp.body}`);
  tokens.push(token);
}
// Customers with a saved card for the invoice burst.
const payers: string[] = [];
for (let i = 0; i < BURST; i++) {
  const customer = await createCustomer({
    ...ctx,
    email: `pool-inv-${i}@example.com`,
    address: { line1: "1 A St", city: "SF", state: "CA", postalCode: "94105", country: "US" },
  } as never);
  await vaultPaymentMethod({ ...ctx, customer, token: "tok_4242" });
  payers.push(customer.publicId);
}

setNestedTxCheck("throw");
const calls: Array<[string, () => Promise<{ statusCode: number; body: string }>]> = [];
for (let i = 0; i < BURST; i++) {
  calls.push(
    [
      "POST /checkout/v1/complete",
      () => call("/checkout/v1/complete", tokens[i]!, "POST", { token: "tok_4242" }),
    ],
    [
      "POST /v1/businesses/:biz/invoices (coupons)",
      () =>
        app.inject({
          method: "POST",
          url: `/v1/businesses/${biz.publicId}/invoices`,
          headers: {
            authorization: `Bearer ${org.secret}`,
            "idempotency-key": crypto.randomUUID(),
          },
          payload: {
            customer: payers[i],
            lines: [{ description: "Setup", amount_minor: 2000 }],
            coupons: ["POOL10"],
          },
        }),
    ],
  );
}

let timer: NodeJS.Timeout | undefined;
const timedOut = new Promise<"timeout">((resolve) => {
  timer = setTimeout(() => resolve("timeout"), TIMEOUT_MS);
});
const settled = await Promise.race([Promise.allSettled(calls.map(([, run]) => run())), timedOut]);
clearTimeout(timer);

const checks: Array<[string, boolean]> = [];
if (settled === "timeout") {
  console.log(`burst of ${calls.length} did not finish in ${TIMEOUT_MS} ms on a pool of 2`);
  checks.push(["burst finishes (no pool deadlock)", false]);
} else {
  const seen = new Set<string>();
  const bad = new Set<string>();
  settled.forEach((r, i) => {
    const name = calls[i]![0];
    let msg = "";
    if (r.status === "rejected") msg = String(r.reason?.stack ?? r.reason);
    else if (r.value.statusCode >= 400) msg = `HTTP ${r.value.statusCode} ${r.value.body}`;
    if (!msg) return;
    bad.add(name);
    if (!seen.has(msg)) {
      seen.add(msg);
      console.log(`  ✗ ${name}\n${msg.split("\n").slice(0, 14).join("\n")}`);
    }
  });
  const okN = settled.filter((r) => r.status === "fulfilled" && r.value.statusCode < 400).length;
  console.log(`burst: ${okN}/${calls.length} requests succeeded`);
  checks.push(["burst finishes (no pool deadlock)", true]);
  for (const name of new Set(calls.map(([n]) => n)))
    checks.push([`${name}: no nested pool use, no error`, !bad.has(name)]);
}

for (const [name, ok] of checks) console.log(`${ok ? "  ✓" : "  ✗"} ${name}`);
const pass = checks.every(([, ok]) => ok);
console.log(pass ? "✅ POOL-NESTING-CHECKOUT: PASS" : "❌ POOL-NESTING-CHECKOUT: FAIL");
if (settled === "timeout") process.exit(1);
await closeDb();
process.exit(pass ? 0 : 1);
