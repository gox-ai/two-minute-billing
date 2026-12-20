import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { withTenant } from "@/platform/db";
import { createOrganization, createBusiness } from "@/modules/tenancy/service";
import { createCustomer } from "@/modules/customers/service";
import { createPrice, createProduct } from "@/modules/catalog/service";
import { insertCreditGrant } from "@/modules/credits/service";
import { PROMOTIONAL_CREDIT } from "@/modules/customers/balances-read";
import {
  creditGrantMovements,
  customers,
  invoiceLineItems,
  invoices,
  ledgerEntries,
  subscriptions,
} from "@db/schema";

const DAY = 86_400_000;

/**
 * A business with `days` days of history ending the day before `end`: orders and subscription
 * invoices in two currencies, unbilled and excluded-customer noise, credit movements and
 * prepaid ledger postings. Deterministic, so two runs seed the same book.
 */
export async function seedLifetimeHistory(opts: { days: number; end: Date; label: string }) {
  const stamp = Date.now();
  const org = await createOrganization({ name: `Lifetime Carry ${opts.label}` });
  const organizationId = org.organization.id;
  const biz = await createBusiness({
    organizationId,
    name: `Lifetime Carry ${opts.label}`,
    defaultCurrency: "USD",
    livemode: "test",
    timezone: "UTC",
  });
  const businessId = biz.id;
  const ids = { organizationId, businessId };
  const custs: Array<{ id: string; publicId: string; customerId?: string }> = [];
  for (let i = 0; i < 6; i++)
    custs.push(await createCustomer({ ...ids, email: `carry-${i}-${stamp}@example.test` }));
  // The last one is out of reporting: it must stay out of every running total.
  await withTenant(organizationId, (tx) =>
    tx.update(customers).set({ excludeFromReporting: true }).where(eq(customers.id, custs[5]!.id)),
  );
  const product = await createProduct({ ...ids, name: "Mug", kind: "charge" });
  const mug = await createPrice({
    ...ids,
    productId: product.id,
    id: `mug-${stamp}`,
    type: "one_time",
    model: "flat",
    currency: "USD",
    amountMinor: 1000,
  });
  const packProduct = await createProduct({ ...ids, name: "Pack", kind: "charge" });
  const pack = await createPrice({
    ...ids,
    productId: packProduct.id,
    id: `pack-${stamp}`,
    type: "one_time",
    model: "flat",
    currency: "USD",
    amountMinor: 4000,
    grantsCredit: { kind: "pack", unit: null, amount: 4000, tax_treatment: "taxed_at_purchase" },
  });
  const [sub] = await withTenant(organizationId, (tx) =>
    tx
      .insert(subscriptions)
      .values({
        ...ids,
        customerId: custs[0]!.id,
        publicId: `sub_carry_${stamp}`,
        status: "active",
        currency: "USD",
      })
      .returning({ id: subscriptions.id }),
  );

  let seq = 0;
  const invs: Array<typeof invoices.$inferInsert> = [];
  const lines: Array<typeof invoiceLineItems.$inferInsert> = [];
  const addInvoice = (
    customerId: string,
    createdAt: Date,
    o: {
      currency?: string;
      status?: string;
      subscriptionId?: string;
      kind?: string;
      priceId?: string | null;
      amount?: number;
      discount?: number;
    } = {},
  ) => {
    const id = randomUUID();
    const amount = o.amount ?? 1000;
    seq += 1;
    invs.push({
      id,
      ...ids,
      customerId,
      publicId: `inv_carry_${seq}_${stamp}`,
      status: o.status ?? "paid",
      currency: o.currency ?? "USD",
      subtotalMinor: BigInt(amount),
      totalMinor: BigInt(amount - (o.discount ?? 0)),
      subscriptionId: o.subscriptionId ?? null,
      createdAt,
    });
    lines.push({
      ...ids,
      invoiceId: id,
      publicId: `il_carry_${seq}_${stamp}`,
      description: "line",
      quantity: 1,
      unitAmountMinor: BigInt(amount),
      amountMinor: BigInt(amount),
      discountMinor: BigInt(o.discount ?? 0),
      priceId: o.priceId === undefined ? mug.id : o.priceId,
      kind: o.kind ?? "one_time",
      createdAt,
    });
  };
  const start = opts.end.getTime() - opts.days * DAY;
  for (let d = 0; d < opts.days; d++) {
    const t = start + d * DAY;
    // Spread over the day, never on midnight, so a boundary bug cannot hide.
    const at = (h: number) => new Date(t + h * 3_600_000 + 17_000);
    const c = (k: number) => custs[(d + k) % custs.length]!.id;
    if (d % 2 === 0) addInvoice(c(0), at(3), { amount: 1000 + (d % 7) * 100 });
    if (d % 3 === 0) addInvoice(c(1), at(9), { currency: "EUR", amount: 2500, discount: 250 });
    if (d % 5 === 0)
      addInvoice(c(2), at(12), {
        subscriptionId: sub!.id,
        kind: "subscription",
        priceId: null,
        amount: 4900,
      });
    if (d % 11 === 0) addInvoice(c(3), at(15), { status: "pending" });
    if (d % 13 === 0) addInvoice(c(4), at(18), { priceId: pack.id, amount: 4000 });
    // Two orders in the same instant, to pin the tie rule on repeat buyers.
    if (d % 17 === 0) {
      addInvoice(c(0), at(20));
      addInvoice(c(0), at(20));
    }
  }
  for (let i = 0; i < invs.length; i += 500)
    await withTenant(organizationId, async (tx) => {
      await tx.insert(invoices).values(invs.slice(i, i + 500));
      await tx.insert(invoiceLineItems).values(lines.slice(i, i + 500));
    });

  // Credit: grants stay pending (no opening movement); movements and postings are written
  // with their own dates.
  const grants = [];
  for (let i = 0; i < 3; i++) {
    grants.push(
      await withTenant(organizationId, (tx) =>
        insertCreditGrant(tx, {
          ...ids,
          customerId: custs[i]!.id,
          currency: i === 2 ? "EUR" : "USD",
          unit: null,
          amount: 100000n,
          faceMinor: 100000n,
          costBasisMinor: i === 1 ? 0n : 80000n,
          category: i === 1 ? "promotional" : "paid",
          source: i === 1 ? "manual" : "purchase",
          status: "pending",
          invoiceId: i === 1 ? null : (invs[0]!.id ?? null),
          ...(i === 1 ? {} : { taxTreatment: "taxed_at_purchase" as const }),
        }),
      ),
    );
  }
  const moves: Array<typeof creditGrantMovements.$inferInsert> = [];
  const ledger: Array<typeof ledgerEntries.$inferInsert> = [];
  for (let d = 0; d < opts.days; d += 2) {
    const createdAt = new Date(start + d * DAY + 11 * 3_600_000 + 5_000);
    const g = grants[d % 3]!;
    const kinds = ["grant", "draw", "draw", "restore", "expire", "activate"] as const;
    const kind = kinds[(d / 2) % kinds.length]!;
    const face = BigInt(kind === "draw" || kind === "expire" ? -(300 + d) : 500 + d);
    moves.push({
      ...ids,
      publicId: `cgm_carry_${d}_${stamp}`,
      customerId: g.customerId,
      grantId: g.id,
      kind,
      units: face,
      faceMinor: face,
      costMinor: (face * 4n) / 5n,
      invoiceId: kind === "draw" ? (invs[0]!.id ?? null) : null,
      createdAt,
    });
    // Two legs, so the posting balances: suites later in a shard assert that of every row.
    const leg = {
      ...ids,
      customerId: d % 4 === 0 ? custs[5]!.id : custs[d % 3]!.id,
      transactionId: randomUUID(),
      amountMinor: BigInt(200 + d),
      currency: d % 6 === 0 ? "EUR" : "USD",
      sourceType: "carry",
      sourceId: `carry-${d}`,
      createdAt,
    } as const;
    const debit = d % 3 === 0;
    ledger.push(
      { ...leg, account: PROMOTIONAL_CREDIT, direction: debit ? "debit" : "credit" },
      { ...leg, account: "promotional_credit", direction: debit ? "credit" : "debit" },
    );
  }
  await withTenant(organizationId, async (tx) => {
    for (let i = 0; i < moves.length; i += 500)
      await tx.insert(creditGrantMovements).values(moves.slice(i, i + 500));
    for (let i = 0; i < ledger.length; i += 500)
      await tx.insert(ledgerEntries).values(ledger.slice(i, i + 500));
  });

  /** A late-arriving fact: an order dated inside the history, written after it. */
  const addLate = async (daysAgo: number) => {
    invs.length = 0;
    lines.length = 0;
    addInvoice(custs[1]!.id, new Date(opts.end.getTime() - daysAgo * DAY + 4 * 3_600_000 + 9_000), {
      amount: 7777,
    });
    await withTenant(organizationId, async (tx) => {
      await tx.insert(invoices).values(invs);
      await tx.insert(invoiceLineItems).values(lines);
    });
  };
  return { organizationId, businessId, start: new Date(start), addLate };
}
