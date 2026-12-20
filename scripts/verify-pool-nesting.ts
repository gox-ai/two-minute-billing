/**
 * Estimates never ask for a second pool connection while holding one.
 *
 * Run on a pool of 2 with the nested-use detector armed (package.json sets
 * DB_POOL_MAX=2 NESTED_TX_CHECK=warn). Fixtures build in `warn`; the burst runs in
 * `throw`, so a nested `withTenant` / `systemDb` call inside an estimate fails with its
 * stack, and one the detector misses still deadlocks the pool and times out.
 *
 *   pnpm verify:pool-nesting
 */
import { closeDb, setNestedTxCheck } from "@/platform/db";
import { createOrganization, createBusiness } from "@/modules/tenancy/service";
import { createCustomer } from "@/modules/customers/service";
import { vaultPaymentMethod } from "@/modules/payment-methods/service";
import { createProduct, createPrice } from "@/modules/catalog/service";
import { createSubscription, cancelSubscriptionWithOptions } from "@/modules/subscriptions/service";
import {
  estimateCancel,
  estimateChange,
  estimateNewSubscription,
  estimateReactivate,
  estimateRenewal,
} from "@/modules/subscriptions/estimate";
import { createFlatTaxRate } from "@/modules/tax/service";
import { createCoupon } from "@/modules/coupons/service";
import { addPromotionalCredits } from "@/modules/customers/balances";

const BURST = 6;
const TIMEOUT_MS = 30_000;

const org = await createOrganization({ name: "Pool Nesting Org" });
const orgId = org.organization.id;
const biz = await createBusiness({
  organizationId: orgId,
  name: "Biz",
  defaultCurrency: "USD",
  livemode: "test",
});
const ctx = { organizationId: orgId, businessId: biz.id };

// Tax, a coupon and a credit balance: each estimate reads all three inside its transaction.
await createFlatTaxRate({ ...ctx, name: "Sales tax", country: "US", rateBps: 800 });
await createCoupon({
  ...ctx,
  code: "POOL10",
  kind: "percentage",
  percentOffBps: 1000,
  durationType: "forever",
});
const product = await createProduct({ ...ctx, name: "Pro", kind: "plan" });
const price = await createPrice({
  ...ctx,
  productId: product.id,
  type: "recurring",
  model: "per_unit",
  currency: "USD",
  amountMinor: 1000,
  interval: "month",
});

async function payer(tag: string) {
  const customer = await createCustomer({
    ...ctx,
    email: `pool-${tag}@example.com`,
    address: { line1: "1 A St", city: "SF", state: "CA", postalCode: "94105", country: "US" },
  } as never);
  await vaultPaymentMethod({ ...ctx, customer, token: "tok_4242" });
  return customer;
}

const buyer = await payer("buyer");
await addPromotionalCredits({
  ...ctx,
  customer: buyer,
  currency: "USD",
  amountMinor: 300,
  description: "pool fixture",
});
const { subscription: live, items } = await createSubscription({
  ...ctx,
  customerId: buyer.id,
  now: new Date(),
  items: [{ price, quantity: 1 }],
});
const ended = await payer("ended");
const { subscription: cancelled } = await createSubscription({
  ...ctx,
  customerId: ended.id,
  now: new Date(),
  items: [{ price, quantity: 1 }],
});
await cancelSubscriptionWithOptions({
  ...ctx,
  subscriptionId: cancelled.id,
  now: new Date(),
  cancelOption: "immediately",
  creditOptionForCurrentTermCharges: "none",
});

setNestedTxCheck("throw");
const now = new Date();
const calls: Array<[string, () => Promise<unknown>]> = [];
for (let i = 0; i < BURST; i++) {
  calls.push(
    [
      "estimateNewSubscription",
      () =>
        estimateNewSubscription({
          ...ctx,
          customerId: buyer.id,
          items: [{ price, quantity: 2 }],
          couponCodes: ["POOL10"],
          now,
        }),
    ],
    [
      "estimateChange",
      () =>
        estimateChange({
          ...ctx,
          subscriptionId: live.id,
          now,
          changes: [{ itemId: items[0]!.publicId, newQuantity: 3 }],
          couponCodes: ["POOL10"],
        }),
    ],
    ["estimateRenewal", () => estimateRenewal({ ...ctx, subscriptionId: live.id })],
    [
      "estimateReactivate",
      () =>
        estimateReactivate({
          ...ctx,
          subscriptionId: cancelled.id,
          items: [{ price: price.publicId, quantity: 1 }],
          now,
        }),
    ],
    [
      "estimateCancel",
      () => estimateCancel({ ...ctx, subscriptionId: live.id, now, cancelOption: "end_of_term" }),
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
  console.log(
    `burst of ${calls.length} estimates did not finish in ${TIMEOUT_MS} ms on a pool of 2`,
  );
  checks.push(["burst finishes (no pool deadlock)", false]);
} else {
  const failed = settled
    .map((r, i) => ({ r, name: calls[i]![0] }))
    .filter((x) => x.r.status === "rejected");
  const seen = new Set<string>();
  for (const { r, name } of failed) {
    const msg = String((r as PromiseRejectedResult).reason?.message ?? r);
    const key = `${name}: ${msg.split("\n").slice(0, 2).join(" | ")}`;
    if (!seen.has(key)) console.log(`  ✗ ${key}`);
    seen.add(key);
  }
  console.log(`burst: ${calls.length - failed.length}/${calls.length} estimates completed`);
  checks.push(["burst finishes (no pool deadlock)", true]);
  for (const name of new Set(calls.map(([n]) => n))) {
    checks.push([`${name}: no nested pool use, no error`, !failed.some((f) => f.name === name)]);
  }
}

for (const [name, ok] of checks) console.log(`${ok ? "  ✓" : "  ✗"} ${name}`);
const pass = checks.every(([, ok]) => ok);
console.log(pass ? "✅ POOL-NESTING: PASS" : "❌ POOL-NESTING: FAIL");
if (settled === "timeout") process.exit(1);
await closeDb();
process.exit(pass ? 0 : 1);
