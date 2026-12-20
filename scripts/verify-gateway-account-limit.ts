/**
 * The shared per-gateway-account limit (`GATEWAY_ACCOUNT_LIMIT`, modules/gateway/account-limit.ts).
 * Timestamps are taken at a stub gateway call inside each slot.
 *
 *  - § A setting off: no wait and no rows
 *  - § B four processes x 12 concurrent charges never exceed the in-flight limit
 *  - § C …nor the rate (starts in any 1 s window), and the run takes as long as the rate says
 *  - § D a crashed process's slots free themselves when their lease ends
 *  - § E two accounts do not throttle each other
 *  - § F a gateway 429 (logged with Retry-After) backs the account off for every caller
 *  - § G a real collection goes through the limiter and releases its slot
 *  - § H in flight defaults to rps × 6 (≥ rps × p95 latency), with or without an override rate
 *  - § I oversubscribed deferring callers: in flight and rate hold, the excess gets no slot
 *        (and never reaches the stub gateway)
 *  - § J oversubscribed clock collections: in flight holds at the gateway, the excess defers with
 *        nothing booked and stays collectable, and every invoice is collected exactly once later
 *
 *   pnpm verify:gateway-account-limit
 */
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { config } from "@/platform/config";
import { closeDb, systemDb } from "@/platform/db";
import { beginShutdown } from "@/platform/shutdown";
import {
  accountLimitFor,
  acquireGatewaySlot,
  IN_FLIGHT_PER_RPS,
  type LimitTarget,
} from "@/modules/gateway/account-limit";

type Span = [number, number];
const setConfig = (patch: Record<string, string | number>) => Object.assign(config, patch);

/** One fake charge: take a slot, "call the gateway" for `holdMs`, release. */
async function fakeCharge(t: LimitTarget, holdMs: number): Promise<Span> {
  const slot = await acquireGatewaySlot(t);
  const start = Date.now();
  await sleep(holdMs);
  const end = Date.now();
  await slot.release();
  return [start, end];
}

// ── Child mode ──────────────────────────────────────────────────────────────────────────
if (process.env.TMB_GAL_CHILD) {
  const t: LimitTarget = {
    key: process.env.TMB_GAL_KEY!,
    gatewayKey: "verify",
    publicId: process.env.TMB_GAL_PUBLIC_ID!,
  };
  const n = Number(process.env.TMB_GAL_N);
  if (process.env.TMB_GAL_CRASH) {
    for (let i = 0; i < n; i++) await acquireGatewaySlot(t);
    console.log(`HELD ${Date.now()}`);
    process.exit(1); // no release: the leases must expire on their own
  }
  await sleep(Math.max(0, Number(process.env.TMB_GAL_START_AT) - Date.now()));
  const hold = Number(process.env.TMB_GAL_HOLD_MS);
  const spans = await Promise.all(
    Array.from({ length: n }, () => fakeCharge(t, hold + Math.random() * hold)),
  );
  console.log(`RESULT ${JSON.stringify(spans)}`);
  await closeDb();
  process.exit(0);
}

const SELF = fileURLToPath(import.meta.url);
const checks: Array<[string, boolean]> = [];
const ok = (n: string, c: boolean) => checks.push([n, c]);
const run = randomUUID().slice(0, 8);

function child(env: Record<string, string>): Promise<{ code: number | null; out: string }> {
  return new Promise((resolve) => {
    const c = spawn(process.execPath, ["--import", "tsx", SELF], {
      cwd: process.cwd(),
      env: { ...process.env, TMB_GAL_CHILD: "1", GATEWAY_ACCOUNT_LIMIT: "TRUE", ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    c.stdout.on("data", (d) => (out += String(d)));
    c.stderr.on("data", (d) => (out += String(d)));
    c.on("exit", (code) => resolve({ code, out }));
  });
}

function maxOverlap(spans: Span[]): number {
  // Ends before starts at the same millisecond: a release always precedes the next acquire.
  const ev = spans.flatMap(([s, e]) => [
    [s, 1],
    [e, -1],
  ]) as Array<[number, number]>;
  ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let cur = 0;
  let max = 0;
  for (const [, d] of ev) max = Math.max(max, (cur += d));
  return max;
}

function maxStartsPerSecond(spans: Span[]): number {
  const starts = spans.map((s) => s[0]).sort((a, b) => a - b);
  let max = 0;
  for (let i = 0, j = 0; i < starts.length; i++) {
    while (starts[j]! < starts[i]! - 999) j++;
    max = Math.max(max, i - j + 1);
  }
  return max;
}

async function multiProcess(key: string, limits: string, holdMs: number) {
  const startAt = Date.now() + 8000;
  const results = await Promise.all(
    Array.from({ length: 4 }, () =>
      child({
        TMB_GAL_KEY: key,
        TMB_GAL_PUBLIC_ID: `gwa_${key}`,
        TMB_GAL_N: "12",
        TMB_GAL_HOLD_MS: String(holdMs),
        TMB_GAL_START_AT: String(startAt),
        GATEWAY_ACCOUNT_LIMITS: limits,
        GATEWAY_ACCOUNT_MAX_WAIT_MS: "60000",
      }),
    ),
  );
  const perProcess = results.map((r) => {
    const line = r.out.split("\n").find((l) => l.startsWith("RESULT "));
    if (!line) console.log(r.out.slice(-2000));
    return line ? (JSON.parse(line.slice(7)) as Span[]) : [];
  });
  return { perProcess, all: perProcess.flat(), startAt };
}

/** Spans from different processes overlapped in time, so the limit was contested across them. */
function interleaved(perProcess: Span[][]): boolean {
  const windows = perProcess
    .filter((p) => p.length)
    .map((p) => [Math.min(...p.map((s) => s[0])), Math.max(...p.map((s) => s[1]))]);
  return (
    windows.length === 4 &&
    Math.max(...windows.map((w) => w[0]!)) < Math.min(...windows.map((w) => w[1]!))
  );
}

// ── § A · off ────────────────────────────────────────────────────────────────────────────
{
  const key = `off_${run}`;
  setConfig({ GATEWAY_ACCOUNT_LIMIT: "FALSE", GATEWAY_ACCOUNT_LIMITS: `gwa_${key}=1/1` });
  const t0 = Date.now();
  await Promise.all(
    Array.from({ length: 20 }, () =>
      fakeCharge({ key, gatewayKey: "verify", publicId: `gwa_${key}` }, 5),
    ),
  );
  const took = Date.now() - t0;
  const [rows] = (await systemDb.execute(sql`
    select (select count(*) from gateway_account_slots where account_key = ${key})::int
         + (select count(*) from gateway_account_limits where account_key = ${key})::int n`)) as unknown as Array<{
    n: number;
  }>;
  ok(`§A off: 20 charges at a 1/1 limit take no wait (${took} ms)`, took < 500);
  ok("§A …and write no rows", Number(rows?.n) === 0);
}

// ── § B · in flight, across four processes ──────────────────────────────────────────────
{
  const key = `inf_${run}`;
  const { perProcess, all } = await multiProcess(key, `gwa_${key}=1000/4`, 60);
  const overlap = maxOverlap(all);
  ok(`§B 48 charges from 4 processes all ran (${all.length})`, all.length === 48);
  ok("§B …interleaved across the processes", interleaved(perProcess));
  ok(`§B in flight never above 4 (max ${overlap})`, overlap <= 4 && overlap >= 2);
}

// ── § C · rate, across four processes ───────────────────────────────────────────────────
{
  const key = `rps_${run}`;
  const { perProcess, all } = await multiProcess(key, `gwa_${key}=20/50`, 20);
  const perSecond = maxStartsPerSecond(all);
  const starts = all.map((s) => s[0]);
  const span = Math.max(...starts) - Math.min(...starts);
  ok(`§C 48 charges from 4 processes all ran (${all.length})`, all.length === 48);
  ok("§C …interleaved across the processes", interleaved(perProcess));
  // 20/s spaces starts 50 ms apart; a late timer can pull one (rarely two) more into a window.
  ok(`§C starts in any 1 s window ≤ 22 at 20/s (max ${perSecond})`, perSecond <= 22);
  ok(`§C 48 starts at 20/s span ≥ 2.3 s (${span} ms)`, span >= 2300);
}

// ── § D · a crashed holder ───────────────────────────────────────────────────────────────
{
  const key = `crash_${run}`;
  const lease = 2000;
  const c = await child({
    TMB_GAL_KEY: key,
    TMB_GAL_PUBLIC_ID: `gwa_${key}`,
    TMB_GAL_N: "3",
    TMB_GAL_CRASH: "1",
    GATEWAY_ACCOUNT_LIMITS: `gwa_${key}=1000/3`,
    GATEWAY_ACCOUNT_LEASE_MS: String(lease),
  });
  const heldAt = Number(/HELD (\d+)/.exec(c.out)?.[1] ?? 0);
  ok("§D the child took all 3 slots and died without releasing", heldAt > 0 && c.code === 1);
  setConfig({
    GATEWAY_ACCOUNT_LIMIT: "TRUE",
    GATEWAY_ACCOUNT_LIMITS: `gwa_${key}=1000/3`,
    GATEWAY_ACCOUNT_MAX_WAIT_MS: 15_000,
  });
  const slot = await acquireGatewaySlot({ key, gatewayKey: "verify", publicId: `gwa_${key}` });
  const gotAt = Date.now();
  const [mine] = (await systemDb.execute(sql`
    select count(*)::int n from gateway_account_slots
     where account_key = ${key} and holder like ${`%:${process.pid}:%`}
       and expires_at > clock_timestamp()`)) as unknown as Array<{ n: number }>;
  await slot.release();
  const waited = gotAt - heldAt;
  ok(
    `§D a new caller got a slot once the dead leases ended (${waited} ms after, lease ${lease})`,
    waited >= lease - 300 && waited < lease + 5000,
  );
  ok("§D …a real slot, not the fail-open path", Number(mine?.n) === 1);
}

// ── § E · two accounts ───────────────────────────────────────────────────────────────────
{
  const a = `slow_${run}`;
  const b = `fast_${run}`;
  setConfig({
    GATEWAY_ACCOUNT_LIMIT: "TRUE",
    GATEWAY_ACCOUNT_LIMITS: `gwa_${a}=5/50,gwa_${b}=1000/50`,
    GATEWAY_ACCOUNT_MAX_WAIT_MS: 60_000,
  });
  const t0 = Date.now();
  const timed = (key: string) =>
    Promise.all(
      Array.from({ length: 15 }, () =>
        fakeCharge({ key, gatewayKey: "verify", publicId: `gwa_${key}` }, 10),
      ),
    ).then(() => Date.now() - t0);
  const [slow, fast] = await Promise.all([timed(a), timed(b)]);
  ok(`§E the 5/s account took its time (${slow} ms for 15)`, slow >= 2500);
  ok(`§E …while the other account ran unthrottled beside it (${fast} ms)`, fast < 1000);
}

// ── § F · a 429 backs the account off ────────────────────────────────────────────────────
{
  const { logGatewayRequest, flushGatewayRequestLogs } = await import("@/providers/http");
  const { runWithGatewayLogContext } = await import("@/providers/log-context");
  const key = randomUUID(); // a gateway_request_logs.gateway_account_id is a uuid
  setConfig({ GATEWAY_ACCOUNT_LIMIT: "TRUE", GATEWAY_ACCOUNT_LIMITS: "" });
  runWithGatewayLogContext({ businessId: null, gatewayAccountId: key }, () =>
    logGatewayRequest({
      gatewayKey: "verify",
      operation: "charge",
      method: "POST",
      url: "https://gateway.invalid/charges",
      status: 429,
      durationMs: 5,
      responseHeaders: { "Retry-After": "2" },
    }),
  );
  await flushGatewayRequestLogs();
  await sleep(100); // the backoff write is fire-and-forget
  const t0 = Date.now();
  const slot = await acquireGatewaySlot({ key, gatewayKey: "verify" });
  const waited = Date.now() - t0;
  await slot.release();
  ok(
    `§F a charge after a 429 with Retry-After: 2 waits it out (${waited} ms)`,
    waited >= 1500 && waited < 3000,
  );
}

// ── § G · a real collection ──────────────────────────────────────────────────────────────
{
  const { createOrganization, createBusiness } = await import("@/modules/tenancy/service");
  const { createCustomer } = await import("@/modules/customers/service");
  const { vaultPaymentMethod } = await import("@/modules/payment-methods/service");
  const { createProduct, createPrice } = await import("@/modules/catalog/service");
  const { createSubscription } = await import("@/modules/subscriptions/service");
  const { billSubscriptionPeriod, collectInvoice } = await import("@/modules/invoicing/service");
  setConfig({ GATEWAY_ACCOUNT_LIMIT: "TRUE", GATEWAY_ACCOUNT_LIMITS: "" });
  const org = await createOrganization({ name: "Gateway Limit Org" });
  const orgId = org.organization.id;
  const biz = await createBusiness({
    organizationId: orgId,
    name: "Biz",
    defaultCurrency: "USD",
    livemode: "test",
  });
  const customer = await createCustomer({
    organizationId: orgId,
    businessId: biz.id,
    email: "limit@example.com",
    // Off while the subscription is created, so its first invoice is left open to collect here.
    autoCollection: "off",
  });
  await vaultPaymentMethod({
    organizationId: orgId,
    businessId: biz.id,
    customer,
    token: "tok_4242",
  });
  const product = await createProduct({ organizationId: orgId, businessId: biz.id, name: "Pro" });
  const price = await createPrice({
    organizationId: orgId,
    businessId: biz.id,
    productId: product.id,
    type: "recurring",
    model: "flat",
    currency: "USD",
    amountMinor: 1500,
    interval: "month",
  });
  const sub = await createSubscription({
    organizationId: orgId,
    businessId: biz.id,
    customerId: customer.id,
    now: new Date(),
    items: [{ price, quantity: 1 }],
  });
  const { invoice } = await billSubscriptionPeriod({
    organizationId: orgId,
    businessId: biz.id,
    subscription: sub.subscription,
    periodStart: sub.subscription.currentPeriodStart!,
    periodEnd: sub.subscription.currentPeriodEnd!,
  });
  ok(`§G the invoice starts open (${invoice.status})`, invoice.status !== "paid");
  await systemDb.execute(
    sql`update customers set auto_collection = 'on' where id = ${customer.id}`,
  );
  await collectInvoice({
    organizationId: orgId,
    businessId: biz.id,
    invoice,
    subscription: sub.subscription,
  });
  const [acct] = (await systemDb.execute(sql`
    select id::text from gateway_accounts where business_id = ${biz.id} limit 1`)) as unknown as Array<{
    id: string;
  }>;
  const keys = [acct?.id, "tmtest"].filter(Boolean) as string[];
  const [paid] = (await systemDb.execute(sql`
    select status from invoices where id = ${invoice.id}`)) as unknown as Array<{ status: string }>;
  const [slots] = (await systemDb.execute(sql`
    select count(*)::int n, count(*) filter (where expires_at > clock_timestamp())::int held
      from gateway_account_slots
     where account_key in (${sql.join(
       keys.map((k) => sql`${k}`),
       sql`, `,
     )})`)) as unknown as Array<{ n: number; held: number }>;
  ok(`§G the invoice collected (${paid?.status})`, paid?.status === "paid");
  ok(`§G …through a slot on its gateway account (${slots?.n} row)`, Number(slots?.n) >= 1);
  ok("§G …released after the charge", Number(slots?.held) === 0);
}

// ── § H · the in-flight default follows the rate ────────────────────────────────────────
{
  setConfig({ GATEWAY_ACCOUNT_RPS_DEFAULT: 20, GATEWAY_ACCOUNT_LIMITS: "gwa_h_only_rps=25" });
  (config as { GATEWAY_ACCOUNT_IN_FLIGHT_DEFAULT?: number }).GATEWAY_ACCOUNT_IN_FLIGHT_DEFAULT =
    undefined;
  const d = accountLimitFor({ key: "h", gatewayKey: "verify" });
  const o = accountLimitFor({ key: "h", gatewayKey: "verify", publicId: "gwa_h_only_rps" });
  ok(
    `§H default: 20/s with ${d.inFlight} in flight (= rps × ${IN_FLIGHT_PER_RPS})`,
    d.rps === 20 && d.inFlight === 120,
  );
  ok(
    `§H an override with a rate only derives in flight too (${o.rps}/${o.inFlight})`,
    o.rps === 25 && o.inFlight === 150,
  );
}

// ── § I · oversubscribed deferring callers ──────────────────────────────────────────────
{
  const key = `over_${run}`;
  setConfig({
    GATEWAY_ACCOUNT_LIMIT: "TRUE",
    GATEWAY_ACCOUNT_LIMITS: `gwa_${key}=10/3`,
    GATEWAY_ACCOUNT_DEFER_AFTER_MS: 300,
  });
  const t: LimitTarget = { key, gatewayKey: "verify", publicId: `gwa_${key}` };
  const spans: Span[] = [];
  let deferred = 0;
  await Promise.all(
    Array.from({ length: 40 }, async () => {
      const slot = await acquireGatewaySlot(t, { defer: true });
      if (!slot) return void deferred++;
      const start = Date.now();
      await sleep(150);
      spans.push([start, Date.now()]);
      await slot.release();
    }),
  );
  const overlap = maxOverlap(spans);
  ok(
    `§I 40 callers at 10/s, 3 in flight: ${spans.length} charged, ${deferred} deferred`,
    spans.length + deferred === 40 && deferred > 0 && spans.length >= 3,
  );
  ok(`§I …in flight never above 3 (max ${overlap})`, overlap <= 3);
  ok(
    `§I …starts in any 1 s window ≤ 11 at 10/s (max ${maxStartsPerSecond(spans)})`,
    maxStartsPerSecond(spans) <= 11,
  );
}

// ── § J · oversubscribed clock collections ──────────────────────────────────────────────
{
  const { createOrganization, createBusiness } = await import("@/modules/tenancy/service");
  const { createCustomer } = await import("@/modules/customers/service");
  const { vaultPaymentMethod } = await import("@/modules/payment-methods/service");
  const { createProduct, createPrice } = await import("@/modules/catalog/service");
  const { createSubscription } = await import("@/modules/subscriptions/service");
  const { billSubscriptionPeriod, collectInvoice, GatewayBusyError } =
    await import("@/modules/invoicing/service");
  const { runWithEventContext } = await import("@/platform/event-context");
  const { TmtestProvider } = await import("@/providers/tmtest");
  const N = 10;
  const org = await createOrganization({ name: "Gateway Busy Org" });
  const orgId = org.organization.id;
  const biz = await createBusiness({
    organizationId: orgId,
    name: "Biz",
    defaultCurrency: "USD",
    livemode: "test",
  });
  const product = await createProduct({ organizationId: orgId, businessId: biz.id, name: "Pro" });
  const price = await createPrice({
    organizationId: orgId,
    businessId: biz.id,
    productId: product.id,
    type: "recurring",
    model: "flat",
    currency: "USD",
    amountMinor: 1500,
    interval: "month",
  });
  type Item = {
    invoice: Awaited<ReturnType<typeof billSubscriptionPeriod>>["invoice"];
    subscription: Awaited<ReturnType<typeof createSubscription>>["subscription"];
  };
  const items: Item[] = [];
  for (let i = 0; i < N; i++) {
    const customer = await createCustomer({
      organizationId: orgId,
      businessId: biz.id,
      email: `busy${i}@example.com`,
      autoCollection: "off",
    });
    await vaultPaymentMethod({
      organizationId: orgId,
      businessId: biz.id,
      customer,
      token: "tok_4242",
    });
    const sub = await createSubscription({
      organizationId: orgId,
      businessId: biz.id,
      customerId: customer.id,
      now: new Date(),
      items: [{ price, quantity: 1 }],
    });
    const { invoice } = await billSubscriptionPeriod({
      organizationId: orgId,
      businessId: biz.id,
      subscription: sub.subscription,
      periodStart: sub.subscription.currentPeriodStart!,
      periodEnd: sub.subscription.currentPeriodEnd!,
    });
    await systemDb.execute(
      sql`update customers set auto_collection = 'on' where id = ${customer.id}`,
    );
    items.push({ invoice, subscription: sub.subscription });
  }
  // Timestamps at the gateway itself: every tmtest charge, start to answer.
  const gatewaySpans: Span[] = [];
  const proto = TmtestProvider.prototype as unknown as {
    charge: (...a: unknown[]) => Promise<unknown>;
  };
  const realCharge = proto.charge;
  proto.charge = async function (this: unknown, ...args: unknown[]) {
    const start = Date.now();
    try {
      return await realCharge.apply(this, args);
    } finally {
      gatewaySpans.push([start, Date.now()]);
    }
  };
  setConfig({
    GATEWAY_ACCOUNT_LIMIT: "TRUE",
    GATEWAY_ACCOUNT_LIMITS: "tmtest=20/2",
    GATEWAY_ACCOUNT_DEFER_AFTER_MS: 200,
    GATEWAY_ACCOUNT_DEFER_MS: 800,
    TMTEST_LOAD_PROFILE: "TRUE",
    TMTEST_LATENCY_P50_MS: 400,
    TMTEST_LATENCY_P99_MS: 500,
    TMTEST_DECLINE_RATE: 0,
    TMTEST_RATE_LIMIT_PER_S: 0,
  });
  const clock = <T>(fn: () => Promise<T>) =>
    runWithEventContext({ source: "scheduled_job", actor: "billing_clock" }, fn);
  const collect = (it: Item) =>
    clock(() =>
      collectInvoice({
        organizationId: orgId,
        businessId: biz.id,
        invoice: it.invoice,
        subscription: it.subscription,
      }),
    ).then(
      () => "paid" as const,
      (e: unknown) => (e instanceof GatewayBusyError ? ("deferred" as const) : Promise.reject(e)),
    );
  const before = (await systemDb.execute(sql`
    select status, count(*)::int n from invoices
     where id in (${sql.join(
       items.map((it) => sql`${it.invoice.id}::uuid`),
       sql`, `,
     )})
     group by status`)) as unknown as Array<{ status: string; n: number }>;
  ok(
    `§J the 10 invoices start open (${before.map((b) => `${b.status} ${b.n}`).join(", ")})`,
    before.every((b) => b.status !== "paid"),
  );
  const first = await Promise.all(items.map(collect));
  const deferredIds = items.filter((_, i) => first[i] === "deferred").map((it) => it.invoice.id);
  ok(
    `§J 10 clock collections at 2 in flight: ${N - deferredIds.length} charged, ${deferredIds.length} deferred`,
    deferredIds.length > 0 && deferredIds.length < N,
  );
  ok(
    `§J …only the charged ones reached the gateway (${gatewaySpans.length})`,
    gatewaySpans.length === N - deferredIds.length,
  );
  const idList = sql.join(
    (deferredIds.length ? deferredIds : [randomUUID()]).map((id) => sql`${id}::uuid`),
    sql`, `,
  );
  const [state] = (await systemDb.execute(sql`
    select count(*) filter (where i.status <> 'paid' and i.attempt_count = 0
                              and i.next_attempt_at > clock_timestamp())::int waiting,
           (select count(*) from payments p where p.invoice_id in (${idList}))::int payments,
           (select count(*) from transactions t where t.invoice_id in (${idList}))::int txns
      from invoices i where i.id in (${idList})`)) as unknown as Array<{
    waiting: number;
    payments: number;
    txns: number;
  }>;
  ok(
    `§J deferred invoices are untouched and due again (${state?.waiting}/${deferredIds.length})`,
    Number(state?.waiting) === deferredIds.length,
  );
  ok(
    `§J …with no payment and no transaction booked (${state?.payments}, ${state?.txns})`,
    Number(state?.payments) === 0 && Number(state?.txns) === 0,
  );
  // Collect what is still open, as the clock would, until every invoice is paid.
  let open = items.filter((_, i) => first[i] === "deferred");
  for (let round = 0; open.length && round < 30; round++) {
    await sleep(900);
    const r = await Promise.all(open.map(collect));
    open = open.filter((_, i) => r[i] === "deferred");
  }
  const all = sql.join(
    items.map((it) => sql`${it.invoice.id}::uuid`),
    sql`, `,
  );
  const [end] = (await systemDb.execute(sql`
    select count(*) filter (where status = 'paid')::int paid,
           (select count(*) from payments p where p.invoice_id in (${all}) and p.status = 'succeeded')::int ok,
           (select count(*) from payments p where p.invoice_id in (${all}))::int payments
      from invoices where id in (${all})`)) as unknown as Array<{
    paid: number;
    ok: number;
    payments: number;
  }>;
  proto.charge = realCharge;
  setConfig({ TMTEST_LOAD_PROFILE: "FALSE" });
  ok(`§J every invoice collected later (${end?.paid}/${N} paid)`, Number(end?.paid) === N);
  ok(
    `§J …exactly once: ${end?.payments} payments, ${gatewaySpans.length} gateway charges`,
    Number(end?.payments) === N && Number(end?.ok) === N && gatewaySpans.length === N,
  );
  ok(
    `§J …and never more than 2 in flight at the gateway (max ${maxOverlap(gatewaySpans)})`,
    maxOverlap(gatewaySpans) <= 2,
  );
}

// ── § K · shutdown: a deferrable charge gives way (last: the drain flag cannot be cleared) ──
{
  const key = `shut_${run}`;
  setConfig({
    GATEWAY_ACCOUNT_LIMIT: "TRUE",
    GATEWAY_ACCOUNT_LIMITS: `gwa_${key}=1000/1`,
    GATEWAY_ACCOUNT_DEFER_AFTER_MS: 5_000,
  });
  const t: LimitTarget = { key, gatewayKey: "verify", publicId: `gwa_${key}` };
  const held = await acquireGatewaySlot(t);
  beginShutdown();
  const t0 = Date.now();
  const deferred = await acquireGatewaySlot(t, { defer: true });
  ok(
    `§K at shutdown a deferring caller gives way at once (null in ${Date.now() - t0} ms)`,
    deferred === null && Date.now() - t0 < 1_000,
  );
  const person = await acquireGatewaySlot(t);
  ok("§K …a caller that cannot defer still goes ahead", person !== null);
  await person.release();
  await held.release();
}

let pass = true;
for (const [n, c] of checks) {
  console.log(`  ${c ? "✓" : "✗"} ${n}`);
  if (!c) pass = false;
}
console.log("");
console.log(pass ? "✅ GATEWAY ACCOUNT LIMIT: PASS" : "❌ GATEWAY ACCOUNT LIMIT: FAIL");
await closeDb();
process.exit(pass ? 0 : 1);
