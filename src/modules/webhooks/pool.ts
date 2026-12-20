import { eq, inArray, sql } from "drizzle-orm";
import { systemDb } from "@/platform/db";
import { config } from "@/platform/config";
import { createLogger } from "@/platform/logger";
import { isShuttingDown } from "@/platform/shutdown";
import { loadOpenDependencies, type OpenDependencies } from "@/platform/circuit-breaker";
import { events, webhookDeliveries, webhookEndpoints } from "@db/schema";
import { attemptDelivery, registerPoolWaker, settleBreakers, type BreakerTally } from "./outbox";

/**
 * Continuous webhook delivery (`WEBHOOK_DELIVERY_POOL`). A pass waits for its slowest request;
 * this keeps N requests in flight and refills as each finishes, so a hung endpoint holds one
 * lane, not a pass (scale test: 10% hanging cut passes from 99 to 27.5 deliveries/s).
 *
 * Per-row semantics are `attemptDelivery`'s. The claim is the pass's lease (`skip locked`, 60 s),
 * so pools in several processes and the legacy pass can run together without double delivery.
 */

const log = createLogger("webhooks.pool");

/** Same lease as the pass: a crashed process's rows come due again after it. */
const LEASE_MS = 60_000;
/** Same per-request ceiling as the pass. */
const REQUEST_TIMEOUT_MS = 10_000;
/**
 * Breaker verdicts are tallied by the window a request STARTED in and settled once all of that
 * window's requests finished: timeouts land together and late, so a completion window would
 * read a 10%-flaky endpoint as dead.
 */
const BREAKER_WINDOW_MS = 2_000;
const OPEN_DEPS_REFRESH_MS = 2_000;
/** Near-full, wait this long for more lanes to free so a refill is one claim, not one per row. */
const REFILL_WAIT_MS = 20;
const STATS_EVERY_MS = 60_000;
/** Key for org-level rows (no business): one fairness group, as in the pass. */
const NO_BUSINESS = "";

type Delivery = typeof webhookDeliveries.$inferSelect;

export interface WebhookPool {
  done: Promise<void>;
  /** Stop claiming; `done` resolves once in-flight requests settle. */
  stop(): void;
  wake(): void;
}

/** Lease up to `n` due rows, round-robin across businesses, none past its `room`. */
async function claim(
  n: number,
  cap: number,
  busy: ReadonlyMap<string, number>,
): Promise<Delivery[]> {
  const now = new Date();
  const nowIso = now.toISOString();
  const share = Math.min(n, cap);
  const ids: string[] = [];
  const room: number[] = [];
  for (const [biz, held] of busy) {
    if (biz === NO_BUSINESS) continue;
    ids.push(biz);
    room.push(Math.max(0, cap - held));
  }
  const nullRoom = Math.min(share, Math.max(0, cap - (busy.get(NO_BUSINESS) ?? 0)));
  const due = sql`w.status = 'pending' and w.next_attempt_at <= ${nowIso}::timestamptz`;
  // Businesses by a loose index scan (0587), each giving its oldest due rows ranked; ordering by
  // rank takes every business's first row before anyone's second. Time-travelled businesses are
  // driven by their travel, not the real clock; org-level rows stay on the real clock.
  return systemDb
    .update(webhookDeliveries)
    .set({ nextAttemptAt: new Date(now.getTime() + LEASE_MS) })
    .where(
      sql`${webhookDeliveries.id} in (
        with recursive biz as (
          (select w.business_id from webhook_deliveries w
            where w.status = 'pending' and w.business_id is not null
            order by w.business_id limit 1)
          union all
          select (select w.business_id from webhook_deliveries w
                   where w.status = 'pending' and w.business_id > biz.business_id
                   order by w.business_id limit 1)
            from biz where biz.business_id is not null
        ),
        room as (
          select * from unnest(${"{" + ids.join(",") + "}"}::uuid[], ${"{" + room.join(",") + "}"}::int[])
            as r(business_id, n)
        ),
        picked as (
          select p.id, p.rn, p.next_attempt_at
            from biz
            left join room on room.business_id = biz.business_id
            cross join lateral (
              select s.id, s.next_attempt_at,
                     row_number() over (order by s.next_attempt_at, s.id) rn
                from (select w.id, w.next_attempt_at from webhook_deliveries w
                       where w.business_id = biz.business_id and ${due}
                       order by w.next_attempt_at, w.id limit ${share}) s
            ) p
           where biz.business_id is not null
             and p.rn <= coalesce(room.n, ${cap})
             and not exists (select 1 from time_travels t
                              where t.business_id = biz.business_id and t.simulated_now is not null)
          union all
          select s.id, row_number() over (order by s.next_attempt_at, s.id), s.next_attempt_at
            from (select w.id, w.next_attempt_at from webhook_deliveries w
                   where w.business_id is null and ${due}
                   order by w.next_attempt_at, w.id limit ${nullRoom}) s
        )
        select w.id from webhook_deliveries w
         where w.id in (select id from picked order by rn, next_attempt_at limit ${n})
           and ${due}
         for update skip locked)`,
    )
    .returning();
}

/** Is any row due at all? One probe on `webhook_deliveries_status_idx`: the idle loop's cost. */
async function anyDue(): Promise<boolean> {
  const rows = (await systemDb.execute(sql`
    select 1 from webhook_deliveries
     where status = 'pending' and next_attempt_at <= ${new Date().toISOString()}::timestamptz
     limit 1`)) as unknown as unknown[];
  return rows.length > 0;
}

/** Leased but never started: due now rather than at the lease's end. */
async function release(rows: Delivery[]): Promise<void> {
  if (rows.length === 0) return;
  await systemDb.execute(sql`
    update webhook_deliveries set next_attempt_at = ${new Date().toISOString()}::timestamptz
     where id = any(${"{" + rows.map((r) => r.id).join(",") + "}"}::uuid[]) and status = 'pending'`);
}

export function startWebhookDeliveryPool(
  opts: {
    lanes?: number;
    perBusiness?: number;
    idleMs?: number;
    /** Tests shorten it; production keeps the pass's ceiling. */
    requestTimeoutMs?: number;
  } = {},
): WebhookPool {
  const lanes = Math.max(1, opts.lanes ?? config.WEBHOOK_POOL_IN_FLIGHT);
  const cap = Math.max(
    1,
    Math.min(
      lanes,
      opts.perBusiness ?? config.WEBHOOK_POOL_PER_BUSINESS ?? Math.ceil((lanes * 3) / 4),
    ),
  );
  const idleMs = opts.idleMs ?? config.WEBHOOK_POOL_IDLE_MS;
  const timeoutMs = opts.requestTimeoutMs ?? REQUEST_TIMEOUT_MS;

  let stopped = false;
  const running = () => !stopped && !isShuttingDown();
  const active = new Set<Promise<void>>();
  const busy = new Map<string, number>();
  const settling = new Set<Promise<void>>();
  const buckets = new Map<number, { open: number; tally: BreakerTally }>();
  let openDeps: OpenDependencies = new Set();
  let openDepsAt = 0;
  const stats = { delivered: 0, retrying: 0, failed: 0, circuitOpen: 0, errors: 0 };
  let statsAt = Date.now();

  const settle = (id: number) => {
    const b = buckets.get(id);
    if (!b || b.open > 0) return;
    buckets.delete(id);
    if (b.tally.size === 0) return;
    const p: Promise<void> = settleBreakers(b.tally, openDeps, new Date())
      .catch((e) => log.error(e, { event: "webhook_pool_breaker_failed" }))
      .finally(() => settling.delete(p));
    settling.add(p);
  };
  const sweep = (all = false) => {
    const current = Math.floor(Date.now() / BREAKER_WINDOW_MS);
    for (const id of [...buckets.keys()]) if (all || id < current) settle(id);
  };

  async function deliver(
    d: Delivery,
    event: typeof events.$inferSelect | undefined,
    endpoint: typeof webhookEndpoints.$inferSelect | undefined,
  ): Promise<void> {
    if (!event || !endpoint) {
      await systemDb
        .update(webhookDeliveries)
        .set({ status: "failed" })
        .where(eq(webhookDeliveries.id, d.id));
      stats.failed++;
      return;
    }
    const windowId = Math.floor(Date.now() / BREAKER_WINDOW_MS);
    const bucket = buckets.get(windowId) ?? { open: 0, tally: new Map() };
    buckets.set(windowId, bucket);
    bucket.open++;
    try {
      const t = await attemptDelivery({
        delivery: d,
        event,
        endpoint,
        now: new Date(),
        timeoutMs,
        openDeps,
        skipOpenCircuit: true,
        tally: bucket.tally,
      });
      if (t.outcome === "delivered") stats.delivered++;
      else if (t.outcome === "retrying") stats.retrying++;
      else if (t.outcome === "failed") stats.failed++;
      else if (t.outcome === "not_attempted") stats.circuitOpen++;
    } finally {
      bucket.open--;
      if (windowId < Math.floor(Date.now() / BREAKER_WINDOW_MS)) settle(windowId);
    }
  }

  function launch(
    d: Delivery,
    event?: typeof events.$inferSelect,
    endpoint?: typeof webhookEndpoints.$inferSelect,
  ) {
    const key = d.businessId ?? NO_BUSINESS;
    busy.set(key, (busy.get(key) ?? 0) + 1);
    const p: Promise<void> = deliver(d, event, endpoint)
      .catch((e) => {
        // The row keeps its lease and comes due again when it ends, as in the pass.
        stats.errors++;
        log.error(e, { event: "webhook_pool_delivery_failed", delivery: d.id });
      })
      .finally(() => {
        active.delete(p);
        const left = (busy.get(key) ?? 1) - 1;
        if (left > 0) busy.set(key, left);
        else busy.delete(key);
        poke(true);
      });
    active.add(p);
  }

  // The loop is the only waiter. A wake that lands while it is busy is kept for its next wait.
  let waiter: { done: () => void; onFinish: boolean } | null = null;
  let wakePending = false;
  function poke(isFinish: boolean): void {
    if (waiter && (!isFinish || waiter.onFinish)) waiter.done();
    else if (!waiter && !isFinish) wakePending = true;
  }
  function wait(ms: number, onFinish: boolean): Promise<void> {
    if (wakePending) {
      wakePending = false;
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        waiter = null;
        resolve();
      };
      const timer = setTimeout(done, ms);
      waiter = { done, onFinish };
    });
  }

  const unregister = registerPoolWaker(() => poke(false));

  const done = (async () => {
    let idle = true;
    while (running()) {
      sweep();
      if (Date.now() - statsAt >= STATS_EVERY_MS) {
        if (Object.values(stats).some((v) => v > 0))
          log.info("webhook pool", {
            event: "webhook_pool_stats",
            lanes,
            inFlight: active.size,
            ...stats,
          });
        for (const k of Object.keys(stats) as Array<keyof typeof stats>) stats[k] = 0;
        statsAt = Date.now();
      }
      let free = lanes - active.size;
      if (free <= 0) {
        await wait(STATS_EVERY_MS, true);
        continue;
      }
      if (active.size > 0 && free < Math.max(1, Math.floor(lanes / 8))) {
        await wait(REFILL_WAIT_MS, true);
        if (!running()) break;
        free = lanes - active.size;
      }
      let rows: Delivery[];
      try {
        if (Date.now() - openDepsAt >= OPEN_DEPS_REFRESH_MS) {
          openDeps = await loadOpenDependencies(new Date());
          openDepsAt = Date.now();
        }
        if (idle && !(await anyDue())) {
          await wait(idleMs, false);
          continue;
        }
        rows = await claim(free, cap, busy);
      } catch (e) {
        log.warn("webhook pool claim failed", {
          event: "webhook_pool_claim_failed",
          error: String(e),
        });
        await wait(1_000, false);
        continue;
      }
      idle = rows.length === 0;
      if (idle) {
        // Nothing claimable: none due, or only businesses at their cap (a finish frees one).
        await wait(idleMs, true);
        continue;
      }
      let evs: Array<typeof events.$inferSelect> = [];
      let eps: Array<typeof webhookEndpoints.$inferSelect> = [];
      try {
        [evs, eps] = await Promise.all([
          systemDb
            .select()
            .from(events)
            .where(inArray(events.id, [...new Set(rows.map((r) => r.eventId))])),
          systemDb
            .select()
            .from(webhookEndpoints)
            .where(inArray(webhookEndpoints.id, [...new Set(rows.map((r) => r.endpointId))])),
        ]);
      } catch (e) {
        log.warn("webhook pool load failed", {
          event: "webhook_pool_load_failed",
          error: String(e),
        });
        await release(rows).catch(() => {});
        await wait(1_000, false);
        continue;
      }
      if (!running()) {
        await release(rows).catch((e) => log.error(e, { event: "webhook_pool_release_failed" }));
        break;
      }
      const evById = new Map(evs.map((e) => [e.id, e]));
      const epById = new Map(eps.map((e) => [e.id, e]));
      for (const d of rows) launch(d, evById.get(d.eventId), epById.get(d.endpointId));
    }
    unregister();
    await Promise.all(active);
    sweep(true);
    await Promise.all(settling);
  })();

  return {
    done,
    stop: () => {
      stopped = true;
      poke(false);
    },
    wake: () => poke(false),
  };
}
