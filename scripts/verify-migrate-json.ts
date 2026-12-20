/**
 * Proves the JSON-file migration source: validation rejects bad files, and a
 * valid file imports plans/customers/subscriptions (+ linked card) with the same
 * guarantees — no charge on import, payment continuity, idempotent re-run.
 *
 *   pnpm verify:migrate-json
 */
import { and, eq, inArray } from "drizzle-orm";
import { withTenant, closeDb } from "@/platform/db";
import { createOrganization, createBusiness } from "@/modules/tenancy/service";
import { JsonFileSource } from "@/modules/migration/json-file";
import { importFromSource } from "@/modules/migration/import";
import { createCustomer } from "@/modules/customers/service";
import { runBillingClockTick } from "@/modules/subscriptions/renewal";
import { runWithClockScope } from "@/platform/clock";
import {
  subscriptions,
  invoices,
  payments,
  paymentMethods,
  customers,
  importRecords,
} from "@db/schema";

const fails: string[] = [];
const check = (n: string, c: boolean) => {
  console.log(`  ${c ? "✓" : "✗"} ${n}`);
  if (!c) fails.push(n);
};

// 1) Validation rejects malformed files (bad currency, missing fields, bad date).
let threw = false;
try {
  new JsonFileSource({
    plans: [{ id: "p", name: "P", amountMinor: 100, currency: "DOLLARS", interval: "month" }],
    customers: [],
    subscriptions: [],
  });
} catch {
  threw = true;
}
check("rejects invalid file (currency length)", threw);

threw = false;
try {
  new JsonFileSource({
    plans: [],
    customers: [],
    subscriptions: [{ id: "s", customerId: "c", planId: "p", currentTermEnd: "not-a-date" }],
  });
} catch {
  threw = true;
}
check("rejects invalid file (bad date)", threw);

// 2) A valid file (one card-bearing customer with a closed term, one future).
const past = new Date(Date.now() - 60 * 60_000).toISOString();
const future = new Date(Date.now() + 30 * 24 * 3600_000).toISOString();
const fileObj = {
  plans: [
    {
      id: "pro",
      name: "Pro",
      amountMinor: 4900,
      currency: "usd",
      interval: "month",
      intervalCount: 1,
    },
  ],
  customers: [
    {
      id: "c_carol",
      email: "carol@x.com",
      name: "Carol",
      paymentMethod: {
        provider: "tmtest",
        providerCustomerId: "tmcus_c",
        providerPaymentMethodId: "tmpm_c",
        brand: "visa",
        last4: "4242",
      },
    },
    { id: "c_dave", email: "dave@x.com", name: "Dave" },
  ],
  subscriptions: [
    {
      id: "s_carol",
      customerId: "c_carol",
      planId: "pro",
      quantity: 1,
      status: "active",
      currency: "usd",
      currentTermEnd: past,
    },
    {
      id: "s_dave",
      customerId: "c_dave",
      planId: "pro",
      quantity: 1,
      status: "active",
      currency: "usd",
      currentTermEnd: future,
    },
  ],
};
const source = new JsonFileSource(fileObj, "json");
check("currency normalized to upper", (await source.listCatalog()).prices[0]!.currency === "USD");

const org = await createOrganization({ name: "JSON Migrate Org" });
const orgId = org.organization.id;
const biz = await createBusiness({
  organizationId: orgId,
  name: "Biz",
  defaultCurrency: "USD",
  livemode: "test",
});

const r1 = await importFromSource({ organizationId: orgId, businessId: biz.id, source });
console.log(
  `  import: prices=${JSON.stringify(r1.counts.prices)} customers=${JSON.stringify(r1.counts.customers)} pms=${JSON.stringify(r1.counts.payment_methods)} subs=${JSON.stringify(r1.counts.subscriptions)}`,
);
check(
  "imported 1 plan, 2 customers, 1 pm, 2 subs",
  r1.counts.prices?.created === 1 &&
    r1.counts.customers?.created === 2 &&
    r1.counts.payment_methods?.created === 1 &&
    r1.counts.subscriptions?.created === 2,
);

const snap = await withTenant(orgId, async (tx) => ({
  invCount: (await tx.select().from(invoices).where(eq(invoices.businessId, biz.id))).length,
  payCount: (await tx.select().from(payments).where(eq(payments.businessId, biz.id))).length,
  pms: await tx.select().from(paymentMethods).where(eq(paymentMethods.businessId, biz.id)),
  subs: await tx.select().from(subscriptions).where(eq(subscriptions.businessId, biz.id)),
}));
check("no charge on import (0 invoices, 0 payments)", snap.invCount === 0 && snap.payCount === 0);
check("Carol card linked + default", snap.pms.length === 1 && snap.pms[0]!.role === "primary");

// 3) Payment continuity: tick → Carol's closed-term sub charges.
// SCOPED to this script's own business. An unscoped tick scans every org in the
// database, and it is bounded twice over — TICK_SCAN_LIMIT rows, TICK_PASS_BUDGET_MS
// of wall clock — so inside `verify:all`, where ~20 earlier suites have left their
// own due subscriptions behind, Carol sits at the back of a backlog and the pass can
// stop before reaching her. That failed as "Carol renewal charged", which reads like
// a billing bug and is really the harness billing other people's fixtures until it
// runs out of budget. Standalone it always passed, because the backlog was empty.
await runWithClockScope({ onlyBusinessId: biz.id, now: new Date() }, () =>
  runBillingClockTick(new Date()),
);
const carolSub = snap.subs.find((s) => s.currentPeriodEnd! <= new Date())!;
const after = await withTenant(orgId, async (tx) => {
  const invs = await tx.select().from(invoices).where(eq(invoices.subscriptionId, carolSub.id));
  const ids = invs.map((i) => i.id);
  const pays = ids.length
    ? await tx.select().from(payments).where(inArray(payments.invoiceId, ids))
    : [];
  return { invs, pays };
});
check(
  "Carol renewal charged (paid invoice + payment)",
  after.invs.length === 1 && after.invs[0]!.status === "paid" && after.pays.length === 1,
);

// 4) Idempotent re-run.
const r2 = await importFromSource({ organizationId: orgId, businessId: biz.id, source });
check(
  "re-run idempotent (nothing re-created)",
  Object.values(r2.counts).every((c) => c.created === 0),
);

// 5) Create and import record share one transaction: a customer created on the caller's tx
//    rolls back with it, so a failed record write cannot strand a customer with no record.
await withTenant(orgId, async (tx) => {
  await createCustomer(
    { organizationId: orgId, businessId: biz.id, publicId: "c_rollback", email: "rb@example.com" },
    { tx },
  );
  throw new Error("abort");
}).catch(() => {});
const stranded = await withTenant(orgId, (tx) =>
  tx
    .select()
    .from(customers)
    .where(and(eq(customers.businessId, biz.id), eq(customers.publicId, "c_rollback"))),
);
check("customer created on a rolled-back tx is not kept", stranded.length === 0);

// 6) Source timestamps land on the insert (no follow-up UPDATE), and each row has its record.
const biz2 = await createBusiness({
  organizationId: orgId,
  name: "Biz stamps",
  defaultCurrency: "USD",
  livemode: "test",
});
const stampSource = new JsonFileSource(
  {
    plans: fileObj.plans,
    customers: [
      {
        id: "c_erin",
        email: "erin@example.com",
        name: "Erin",
        createdAt: "2024-03-01T10:00:00.000Z",
        updatedAt: "2024-06-01T10:00:00.000Z",
      },
    ],
    subscriptions: [
      {
        id: "s_erin",
        customerId: "c_erin",
        planId: "pro",
        quantity: 1,
        status: "active",
        currency: "usd",
        currentTermEnd: future,
      },
    ],
  },
  "json-stamps",
);
const r3 = await importFromSource({
  organizationId: orgId,
  businessId: biz2.id,
  source: stampSource,
});
const erin = await withTenant(orgId, async (tx) => ({
  cust: (
    await tx
      .select()
      .from(customers)
      .where(and(eq(customers.businessId, biz2.id), eq(customers.publicId, "c_erin")))
  )[0],
  records: await tx.select().from(importRecords).where(eq(importRecords.businessId, biz2.id)),
}));
check(
  "stamped import created customer + subscription",
  r3.counts.customers?.created === 1 && r3.counts.subscriptions?.created === 1,
);
check(
  "customer carries the source created_at / updated_at",
  erin.cust?.createdAt.toISOString() === "2024-03-01T10:00:00.000Z" &&
    erin.cust?.updatedAt.toISOString() === "2024-06-01T10:00:00.000Z",
);
check("customer written once (resource_version 1)", erin.cust?.resourceVersion === 1);
check(
  "customer and subscription import records written",
  ["customer", "subscription"].every((t) => erin.records.some((r) => r.sourceType === t)),
);

console.log("");
console.log(
  fails.length === 0 ? "✅ JSON MIGRATION: PASS" : `❌ JSON MIGRATION: FAIL (${fails.join(", ")})`,
);
await closeDb();
process.exit(fails.length === 0 ? 0 : 1);
