/**
 * The continuous webhook delivery pool (`modules/webhooks/pool.ts`):
 *  A. a hanging endpoint holds at most its business's lanes; other businesses keep delivering
 *     while it hangs, and requests in flight at stop are settled, not left leased;
 *  B. two pools and the legacy pass together deliver every row exactly once;
 *  C. a dead endpoint opens the breaker and a 10%-flaky one does not;
 *  D. a pool stopped mid-claim releases the rows it leased (due now, not in 60 s).
 *
 *   pnpm verify:webhook-pool
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { Socket } from "node:net";
import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { systemDb, closeDb } from "@/platform/db";
import { dependencyKey } from "@/platform/circuit-breaker";
import { createOrganization, createBusiness } from "@/modules/tenancy/service";
import { createEndpoint } from "@/modules/webhooks/endpoints";
import { deliverPending } from "@/modules/webhooks/outbox";
import { startWebhookDeliveryPool } from "@/modules/webhooks/pool";
import { dependencyHealth, events, webhookDeliveries } from "@db/schema";

const checks: [string, boolean][] = [];
const ok = (n: string, c: boolean) => checks.push([n, c]);
const RUN = randomUUID().slice(0, 8);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ── Receiver ─────────────────────────────────────────────────────────────────
/** Hits per `<path> <event id>`: more than one on a 200 path is a double delivery. */
const hits = new Map<string, number>();
const openNow = new Map<string, number>();
const openMax = new Map<string, number>();
const hanging = new Set<ServerResponse>();
const sockets = new Set<Socket>();
let flakyCount = 0;

const server = createServer((req: IncomingMessage, res: ServerResponse) => {
  req.resume();
  req.on("end", () => {
    const path = (req.url ?? "/").split("?")[0]!;
    const key = `${path} ${req.headers["tmbilling-event-id"]}`;
    hits.set(key, (hits.get(key) ?? 0) + 1);
    const kind = path.split("/")[1]!;
    openNow.set(path, (openNow.get(path) ?? 0) + 1);
    openMax.set(path, Math.max(openMax.get(path) ?? 0, openNow.get(path)!));
    const close = () => openNow.set(path, openNow.get(path)! - 1);
    res.on("close", close);
    if (kind === "hang") return void hanging.add(res);
    if (kind === "err") return void res.writeHead(500).end("boom");
    if (kind === "flaky" && ++flakyCount % 10 === 5) return void req.socket.destroy();
    setTimeout(() => res.writeHead(200).end("ok"), kind === "slow" ? 300 : 5);
  });
});
server.on("connection", (s) => {
  sockets.add(s);
  s.on("close", () => sockets.delete(s));
});
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
const port = (server.address() as { port: number }).port;
const base = `http://127.0.0.1:${port}`;

// A port nothing listens on: every request is refused at connect (a transport fault).
const deadPort = await new Promise<number>((r) => {
  const s = createServer().listen(0, "127.0.0.1", () => {
    const p = (s.address() as { port: number }).port;
    s.close(() => r(p));
  });
});

// ── Fixtures ─────────────────────────────────────────────────────────────────
const org = await createOrganization({ name: `Webhook Pool ${RUN}` });
const orgId = org.organization.id;

/** A business with one endpoint at `url` and `n` due deliveries. */
async function fixture(name: string, url: string, n: number) {
  const biz = await createBusiness({
    organizationId: orgId,
    name: `${name} ${RUN}`,
    defaultCurrency: "USD",
    livemode: "test",
  });
  const ep = await createEndpoint({ organizationId: orgId, businessId: biz.id, url });
  const ids = await addRows(biz.id, ep.endpoint.id, n);
  return { bizId: biz.id, endpointId: ep.endpoint.id, ids, url };
}

async function addRows(businessId: string | null, endpointId: string, n: number) {
  const evs = await systemDb
    .insert(events)
    .values(
      Array.from({ length: n }, () => ({
        organizationId: orgId,
        businessId,
        publicId: `evt_${randomUUID().replace(/-/g, "")}`,
        type: "invoice.paid",
        data: { probe: RUN },
        source: "system",
      })),
    )
    .returning({ id: events.id });
  const rows = await systemDb
    .insert(webhookDeliveries)
    .values(
      evs.map((e) => ({
        organizationId: orgId,
        eventId: e.id,
        businessId,
        endpointId,
        status: "pending",
        attempts: 0,
        nextAttemptAt: new Date(Date.now() - 1000),
      })),
    )
    .returning({ id: webhookDeliveries.id });
  return rows.map((r) => r.id);
}

const rowsOf = (ids: string[]) =>
  systemDb.select().from(webhookDeliveries).where(inArray(webhookDeliveries.id, ids));

async function until(cond: () => Promise<boolean>, ms: number): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return true;
    await sleep(50);
  }
  return cond();
}

/** Pending, never attempted, and not due: a lease nobody is working. */
const leased = async (ids: string[]) =>
  (await rowsOf(ids)).filter(
    (r) =>
      r.status === "pending" && r.attempts === 0 && (r.nextAttemptAt?.getTime() ?? 0) > Date.now(),
  ).length;

async function main() {
  // ── D. Stopped mid-claim: leased rows are released ──────────────────────────
  {
    const r = await fixture("Release", `${base}/fast/release`, 30);
    const pool = startWebhookDeliveryPool({ lanes: 16, idleMs: 50 });
    pool.stop(); // the loop is already past its first check, so it claims and then sees the stop
    await pool.done;
    const rows = await rowsOf(r.ids);
    const sent = [...hits.keys()].filter((k) => k.startsWith("/fast/release ")).length;
    ok(`D: a pool stopped mid-claim sends nothing (sent ${sent})`, sent === 0);
    ok(
      `D: …and leaves no row leased (${await leased(r.ids)} leased)`,
      (await leased(r.ids)) === 0 && rows.every((x) => x.attempts === 0),
    );
    await systemDb.delete(webhookDeliveries).where(inArray(webhookDeliveries.id, r.ids));
  }

  // ── A. A hanging endpoint does not block the others ─────────────────────────
  {
    const lanes = 24;
    const cap = 12;
    const hang = await fixture("Hang", `${base}/hang/a`, 20);
    const fast1 = await fixture("Fast1", `${base}/fast/a1`, 150);
    const fast2 = await fixture("Fast2", `${base}/fast/a2`, 150);
    const slow = await fixture("Slow", `${base}/slow/a`, 30);
    const others = [...fast1.ids, ...fast2.ids, ...slow.ids];
    const t0 = Date.now();
    const pool = startWebhookDeliveryPool({
      lanes,
      perBusiness: cap,
      idleMs: 50,
      requestTimeoutMs: 8_000,
    });
    const drained = await until(
      async () => (await rowsOf(others)).every((r) => r.status === "delivered"),
      15_000,
    );
    const tookMs = Date.now() - t0;
    const hungNow = openNow.get("/hang/a") ?? 0;
    const hangRows = await rowsOf(hang.ids);
    ok(
      `A: 330 rows of three businesses delivered while one endpoint hangs (${tookMs} ms)`,
      drained,
    );
    ok(
      `A: …before the hung requests time out (${hungNow} still open, none settled)`,
      hungNow > 0 && hangRows.every((r) => r.attempts === 0) && tookMs < 8_000,
    );
    ok(
      `A: the hanging business held at most its ${cap} lanes (max ${openMax.get("/hang/a")})`,
      (openMax.get("/hang/a") ?? 0) <= cap && (openMax.get("/hang/a") ?? 0) > 0,
    );
    ok(
      "A: each fast row was delivered once, on its first attempt",
      (await rowsOf(others)).every((r) => r.attempts === 1),
    );
    pool.stop();
    await pool.done;
    const after = await rowsOf(hang.ids);
    const settled = after.filter((r) => r.attempts === 1).length;
    ok(
      `A: stop settles the hung requests in flight (${settled} retrying) and strands no lease`,
      settled === (openMax.get("/hang/a") ?? -1) &&
        after.every((r) => r.status === "pending") &&
        (await leased(hang.ids)) === 0,
    );
    for (const res of hanging) res.destroy();
    hanging.clear();
    await systemDb
      .delete(webhookDeliveries)
      .where(inArray(webhookDeliveries.id, [...hang.ids, ...others]));
  }

  // ── B. Two pools and the legacy pass: every row exactly once ────────────────
  {
    const groups = await Promise.all(
      [1, 2, 3, 4].map((i) => fixture(`Dup${i}`, `${base}/fast/b${i}`, 250)),
    );
    const slow = await fixture("DupSlow", `${base}/slow/b`, 40);
    // Org-level rows (no business) are their own fairness group.
    const orgEp = await createEndpoint({ organizationId: orgId, url: `${base}/fast/borg` });
    const orgIds = await addRows(null, orgEp.endpoint.id, 30);
    const all = [...groups.flatMap((g) => g.ids), ...slow.ids, ...orgIds];

    const p1 = startWebhookDeliveryPool({ lanes: 24, idleMs: 50 });
    const p2 = startWebhookDeliveryPool({ lanes: 24, idleMs: 50 });
    let legacy = 0;
    let legacyRunning = true;
    const legacyLoop = (async () => {
      while (legacyRunning) {
        legacy += (await deliverPending(new Date())).delivered;
        await sleep(20);
      }
    })();
    const drained = await until(
      async () => (await rowsOf(all)).every((r) => r.status === "delivered"),
      60_000,
    );
    legacyRunning = false;
    await legacyLoop;
    p1.stop();
    p2.stop();
    await Promise.all([p1.done, p2.done]);

    const rows = await rowsOf(all);
    const prefixes = [...groups.map((g) => g.url), slow.url, `${base}/fast/borg`].map(
      (u) => new URL(u).pathname + " ",
    );
    const counts = [...hits.entries()].filter(([k]) => prefixes.some((p) => k.startsWith(p)));
    const dupes = counts.filter(([, n]) => n > 1).length;
    ok(`B: all ${all.length} rows delivered with two pools + the legacy pass`, drained);
    ok(
      `B: no row delivered twice (${counts.length} distinct hits, ${dupes} duplicated)`,
      dupes === 0 && counts.length === all.length && rows.every((r) => r.attempts === 1),
    );
    ok(
      `B: both drainers took part (legacy ${legacy}, pools ${all.length - legacy})`,
      legacy > 0 && all.length - legacy > 0,
    );
    ok(
      "B: org-level rows delivered too",
      rows.filter((r) => r.businessId === null).every((r) => r.status === "delivered"),
    );
    await systemDb.delete(webhookDeliveries).where(inArray(webhookDeliveries.id, all));
  }

  // ── C. Breaker: judged on failure rate ──────────────────────────────────────
  {
    const dead = await fixture("Dead", `http://127.0.0.1:${deadPort}/dead`, 30);
    const flaky = await fixture("Flaky", `${base}/flaky/c`, 100);
    const pool = startWebhookDeliveryPool({ lanes: 16, idleMs: 50 });
    // Every row attempted once (or held back by the open breaker).
    await until(async () => {
      const rows = await rowsOf([...dead.ids, ...flaky.ids]);
      return rows.every(
        (r) => r.attempts > 0 || (r.nextAttemptAt?.getTime() ?? 0) > Date.now() + 30_000,
      );
    }, 20_000);
    pool.stop();
    await pool.done;
    const keyOf = (bizId: string, url: string) =>
      dependencyKey("webhook", bizId, new URL(url).origin);
    const health = await systemDb
      .select()
      .from(dependencyHealth)
      .where(
        inArray(dependencyHealth.key, [keyOf(dead.bizId, dead.url), keyOf(flaky.bizId, flaky.url)]),
      );
    const deadRow = health.find((h) => h.key === keyOf(dead.bizId, dead.url));
    const flakyRow = health.find((h) => h.key === keyOf(flaky.bizId, flaky.url));
    const flakyRows = await rowsOf(flaky.ids);
    const flakyFailed = flakyRows.filter((r) => r.status !== "delivered").length;
    ok(
      `C: a dead endpoint opens the breaker (state ${deadRow?.state ?? "none"})`,
      deadRow?.state === "open",
    );
    ok(
      `C: a 10%-flaky endpoint does not (state ${flakyRow?.state ?? "none"}, ${flakyFailed} of 100 to retry)`,
      (flakyRow?.state ?? "closed") === "closed" && flakyFailed > 0 && flakyFailed <= 15,
    );
    await systemDb
      .delete(webhookDeliveries)
      .where(inArray(webhookDeliveries.id, [...dead.ids, ...flaky.ids]));
    await systemDb
      .delete(dependencyHealth)
      .where(
        inArray(dependencyHealth.key, [keyOf(dead.bizId, dead.url), keyOf(flaky.bizId, flaky.url)]),
      );
  }
}

try {
  await main();
} finally {
  for (const res of hanging) res.destroy();
  for (const s of sockets) s.destroy();
  server.close();
  await closeDb();
}

let failed = 0;
for (const [name, pass] of checks) {
  console.log(`${pass ? "✓" : "✗"} ${name}`);
  if (!pass) failed++;
}
console.log(
  failed === 0
    ? `\n✅ WEBHOOK-POOL: PASS (${checks.length} checks)`
    : `\n❌ WEBHOOK-POOL: FAIL (${failed} of ${checks.length})`,
);
process.exit(failed === 0 ? 0 : 1);
