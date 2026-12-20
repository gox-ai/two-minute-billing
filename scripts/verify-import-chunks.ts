/**
 * Proves chunked import (IMPORT_CHUNK_ROWS > 1) equals the per-row path when rows in a chunk
 * are bad: a unique-id collision, the test-business limit hit mid-chunk, a row that throws
 * while it is prepared. Same input runs at chunk 1 and 200; outcomes, messages, counts and
 * import records must match, and a re-run creates nothing.
 *
 *   pnpm verify:import-chunks
 */
import { eq } from "drizzle-orm";
import { withTenant, closeDb } from "@/platform/db";
import { config } from "@/platform/config";
import { createOrganization, createBusiness } from "@/modules/tenancy/service";
import { JsonFileSource } from "@/modules/migration/json-file";
import { importFromSource, type ImportRecordOutcome } from "@/modules/migration/import";
import { createCustomer } from "@/modules/customers/service";
import { businesses, customers, subscriptions, importRecords } from "@db/schema";

const fails: string[] = [];
const check = (n: string, c: boolean) => {
  console.log(`  ${c ? "✓" : "✗"} ${n}`);
  if (!c) fails.push(n);
};

const future = new Date(Date.now() + 30 * 24 * 3600_000).toISOString();
const N = 12;
const file = {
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
  customers: Array.from({ length: N }, (_, i) => ({
    id: `c${i}`,
    email: `c${i}@example.com`,
    name: `C ${i}`,
  })),
  subscriptions: [
    ...Array.from({ length: N }, (_, i) => ({
      id: `s${i}`,
      customerId: `c${i}`,
      planId: "pro",
      quantity: 1,
      status: "active",
      currency: "usd",
      currentTermEnd: future,
    })),
    // Throws while prepared: its customer is not in the file.
    {
      id: "s_orphan",
      customerId: "c_missing",
      planId: "pro",
      quantity: 1,
      status: "active",
      currency: "usd",
      currentTermEnd: future,
    },
  ],
};

async function scenario(chunk: number, mode: "collision" | "limit" | "prepare") {
  (config as { IMPORT_CHUNK_ROWS: number }).IMPORT_CHUNK_ROWS = chunk;
  const org = await createOrganization({ name: `Chunks ${chunk} ${mode}` });
  const orgId = org.organization.id;
  const biz = await createBusiness({
    organizationId: orgId,
    name: "Biz",
    defaultCurrency: "USD",
    livemode: "test",
  });
  if (mode === "collision") {
    // Same public id as c5, no import record: the insert collides, the per-row path says why.
    await createCustomer({
      organizationId: orgId,
      businessId: biz.id,
      publicId: "c5",
      email: "other@example.com",
      fillFromPostal: false,
    });
  }
  if (mode === "limit") {
    await withTenant(orgId, (tx) =>
      tx
        .update(businesses)
        .set({ testCustomerLimit: 7, testSubscriptionLimit: 9 })
        .where(eq(businesses.id, biz.id)),
    );
  }
  const run = async () => {
    const outcomes: Record<string, string> = {};
    const r = await importFromSource({
      organizationId: orgId,
      businessId: biz.id,
      source: new JsonFileSource(file, "json"),
      options: {
        suppressEmittedEvents: true,
        includeEvents: false,
        skipGatewayAccounts: true,
        onRecord: (o: ImportRecordOutcome) => {
          outcomes[`${o.sourceType}:${o.sourceId}`] = `${o.outcome}${o.error ? ` ${o.error}` : ""}`;
        },
      },
    });
    return { r, outcomes };
  };
  const first = await run();
  const state = await withTenant(orgId, async (tx) => ({
    records: (
      await tx
        .select({ t: importRecords.sourceType, i: importRecords.sourceId })
        .from(importRecords)
        .where(eq(importRecords.businessId, biz.id))
    )
      .map((x) => `${x.t}:${x.i}`)
      .sort(),
    customers: (
      await tx
        .select({ p: customers.publicId })
        .from(customers)
        .where(eq(customers.businessId, biz.id))
    )
      .map((x) => x.p)
      .sort(),
    subs: (
      await tx
        .select({ p: subscriptions.publicId })
        .from(subscriptions)
        .where(eq(subscriptions.businessId, biz.id))
    )
      .map((x) => x.p)
      .sort(),
  }));
  const second = await run();
  const state2 = await withTenant(
    orgId,
    async (tx) =>
      (
        await tx
          .select({ p: subscriptions.publicId })
          .from(subscriptions)
          .where(eq(subscriptions.businessId, biz.id))
      ).length,
  );
  return { first, state, second, subCount2: state2 };
}

for (const mode of ["collision", "limit", "prepare"] as const) {
  const a = await scenario(1, mode);
  const b = await scenario(200, mode);
  // Key order differs (chunked rows report first); a DB error echoes the row's parameters, which hold this run's org and business uuids.
  const uuid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
  const canon = (x: unknown) =>
    JSON.stringify(x, (_, v) =>
      v && typeof v === "object" && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v).sort(([p], [q]) => p.localeCompare(q)))
        : v,
    ).replace(uuid, "U");
  const same = (x: unknown, y: unknown) => canon(x) === canon(y);
  const failedMsgs = Object.entries(b.first.outcomes).filter(([, v]) => v.startsWith("failed"));
  console.log(
    `  [${mode}] chunk=200 failed: ${failedMsgs.map(([k, v]) => `${k} → ${v.slice(0, 80)}`).join(" | ")}`,
  );
  check(
    `${mode}: some rows fail and some import`,
    failedMsgs.length > 0 && b.state.subs.length > 0,
  );
  check(`${mode}: outcomes and messages match chunk=1`, same(a.first.outcomes, b.first.outcomes));
  check(`${mode}: counts match chunk=1`, same(a.first.r.counts, b.first.r.counts));
  check(`${mode}: import records and rows match chunk=1`, same(a.state, b.state));
  check(`${mode}: no duplicate records`, new Set(b.state.records).size === b.state.records.length);
  check(
    `${mode}: re-run creates nothing`,
    (b.second.r.counts.customers?.created ?? 0) === 0 &&
      (b.second.r.counts.subscriptions?.created ?? 0) === 0 &&
      b.subCount2 === b.state.subs.length,
  );
}

await closeDb();
if (fails.length) {
  console.error(`\n❌ IMPORT CHUNKS: ${fails.length} failed`);
  process.exit(1);
}
console.log("\n✅ IMPORT CHUNKS: PASS");
