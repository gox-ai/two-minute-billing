import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { sql } from "drizzle-orm";
import { config } from "@/platform/config";
import { systemDb } from "@/platform/db";
import { createLogger } from "@/platform/logger";
import { isShuttingDown } from "@/platform/shutdown";
import { onGatewayRateLimited } from "@/providers/http";

/**
 * One gateway ACCOUNT's limit, shared by every process (`GATEWAY_ACCOUNT_LIMIT`): requests per
 * second and requests in flight. Gateways cap per account, while `charge-pace.ts` counts per
 * process, so N workers x M lanes could exceed it at a month-start peak.
 *
 * Two statements per charge, both in Postgres (migration 0589):
 *  - acquire: lease a free in-flight slot (a slot whose lease expired is free, so a crashed
 *    holder frees itself after `GATEWAY_ACCOUNT_LEASE_MS`) and, in the same statement, take the
 *    account's next start time (GCRA: `next_at` steps 1/rps per charge). The caller sleeps until
 *    its start time.
 *  - release: expire the lease.
 * No free slot: poll with backoff. A billing-clock charge gives up after
 * `GATEWAY_ACCOUNT_DEFER_AFTER_MS` and is deferred by its caller (nothing booked); any other
 * charge (a person waiting) waits up to `GATEWAY_ACCOUNT_MAX_WAIT_MS`, then goes ahead. A limiter
 * error, or a shutdown for a caller that cannot defer, also goes ahead (logged): the limiter must
 * never strand a charge.
 * A gateway 429 pushes `next_at` out, so every process backs off that account.
 */
const log = createLogger("gateway");

export interface AccountLimit {
  rps: number;
  inFlight: number;
}

/**
 * In flight per request/s when none is set: in flight must be ≥ rps × the p95 charge latency, or
 * it, not the rate, becomes the limit. 6 s covers a slow card gateway's p95 (a 2.7 s median,
 * 8 s p99 log-normal has its p95 near 5.8 s).
 */
export const IN_FLIGHT_PER_RPS = 6;

export interface LimitTarget {
  /** The gateway account id; the gateway key for an env-configured adapter. */
  key: string;
  gatewayKey: string;
  /** `gwa_…`, for a per-account override. */
  publicId?: string | null;
}

let parsedFrom: string | null = null;
let overrides = new Map<string, AccountLimit>();

/** `GATEWAY_ACCOUNT_LIMITS`: `stripe=25,gwa_abc=100/600` (gateway key or account id = rps[/in flight]). */
function overrideMap(): Map<string, AccountLimit> {
  const raw = config.GATEWAY_ACCOUNT_LIMITS;
  if (raw === parsedFrom) return overrides;
  const next = new Map<string, AccountLimit>();
  for (const part of raw.split(",")) {
    const m = /^\s*([\w-]+)\s*=\s*(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+)\s*)?$/.exec(part);
    if (!m) {
      if (part.trim()) log.warn("ignored a GATEWAY_ACCOUNT_LIMITS entry", { entry: part });
      continue;
    }
    const rps = Number(m[2]);
    const inFlight = m[3] ? Number(m[3]) : derivedInFlight(rps);
    if (rps > 0 && inFlight > 0) next.set(m[1]!, { rps, inFlight: Math.min(inFlight, 1000) });
  }
  parsedFrom = raw;
  overrides = next;
  return next;
}

function derivedInFlight(rps: number): number {
  return Math.min(1000, Math.max(1, Math.ceil(rps * IN_FLIGHT_PER_RPS)));
}

export function accountLimitFor(t: LimitTarget): AccountLimit {
  const o = overrideMap();
  const rps = config.GATEWAY_ACCOUNT_RPS_DEFAULT;
  return (
    (t.publicId ? o.get(t.publicId) : undefined) ??
    o.get(t.gatewayKey) ?? {
      rps,
      inFlight: config.GATEWAY_ACCOUNT_IN_FLIGHT_DEFAULT ?? derivedInFlight(rps),
    }
  );
}

export interface GatewaySlot {
  /** Idempotent; never throws. */
  release(): Promise<void>;
}

const NO_SLOT: GatewaySlot = { release: async () => {} };
const HOLDER_PREFIX = randomUUID().slice(0, 8);
let holderSeq = 0;

async function tryAcquire(
  key: string,
  limit: AccountLimit,
  holder: string,
): Promise<{ slot: number; waitMs: number } | null> {
  const stepUs = Math.max(1, Math.round(1_000_000 / limit.rps));
  const rows = (await systemDb.execute(sql`
    with free as (
      -- A random free slot, so concurrent callers rarely race for the same one.
      select s from (
        select s from generate_series(0, ${limit.inFlight - 1}::int) s
        except
        select slot from gateway_account_slots
         where account_key = ${key} and expires_at > clock_timestamp()
      ) f order by random() limit 1
    ), lease as (
      insert into gateway_account_slots as l (account_key, slot, holder, expires_at)
      select ${key}, s, ${holder},
             clock_timestamp() + ${config.GATEWAY_ACCOUNT_LEASE_MS}::int * interval '1 millisecond'
        from free
      on conflict (account_key, slot) do update
        set holder = excluded.holder, expires_at = excluded.expires_at
        where l.expires_at <= clock_timestamp()
      returning slot
    ), pace as (
      insert into gateway_account_limits as p (account_key, next_at)
      select ${key}, clock_timestamp() + ${stepUs}::int * interval '1 microsecond' from lease
      on conflict (account_key) do update
        set next_at = greatest(p.next_at, clock_timestamp()) + ${stepUs}::int * interval '1 microsecond'
      returning next_at - ${stepUs}::int * interval '1 microsecond' as start_at
    )
    select lease.slot,
           greatest(0, extract(epoch from (pace.start_at - clock_timestamp())) * 1000)::float8 wait_ms
      from lease, pace`)) as unknown as Array<{ slot: number; wait_ms: number }>;
  const r = rows[0];
  return r ? { slot: Number(r.slot), waitMs: Number(r.wait_ms) } : null;
}

/**
 * Wait for a slot on this gateway account and for its next start time. Returns at once with a
 * no-op slot when `GATEWAY_ACCOUNT_LIMIT` is off. `defer`: null when no slot came within
 * `GATEWAY_ACCOUNT_DEFER_AFTER_MS`, for the caller to try later; otherwise it waits up to
 * `GATEWAY_ACCOUNT_MAX_WAIT_MS` and goes ahead without one.
 */
export async function acquireGatewaySlot(t: LimitTarget): Promise<GatewaySlot>;
export async function acquireGatewaySlot(
  t: LimitTarget,
  opts: { defer: true },
): Promise<GatewaySlot | null>;
export async function acquireGatewaySlot(
  t: LimitTarget,
  opts?: { defer: true },
): Promise<GatewaySlot | null> {
  if (config.GATEWAY_ACCOUNT_LIMIT !== "TRUE") return NO_SLOT;
  const limit = accountLimitFor(t);
  const holder = `${HOLDER_PREFIX}:${process.pid}:${++holderSeq}`;
  const defer = opts?.defer === true;
  const deadline =
    Date.now() +
    (defer ? config.GATEWAY_ACCOUNT_DEFER_AFTER_MS : config.GATEWAY_ACCOUNT_MAX_WAIT_MS);
  let pollMs = 20;
  try {
    for (;;) {
      const got = await tryAcquire(t.key, limit, holder);
      if (got) {
        if (got.waitMs > 0) await sleep(got.waitMs);
        let released = false;
        return {
          release: async () => {
            if (released) return;
            released = true;
            await systemDb
              .execute(
                sql`update gateway_account_slots set expires_at = '-infinity', holder = null
                     where account_key = ${t.key} and slot = ${got.slot} and holder = ${holder}`,
              )
              .catch((e: unknown) =>
                log.warn("gateway slot release failed; the lease expires", {
                  event: "gateway_slot_release_failed",
                  error: String(e),
                }),
              );
          },
        };
      }
      // A deferrable charge gives way at shutdown too: every deploy stops workers, and letting each
      // waiting charge through sent a burst past the limit (load test: 156 in 0.4 s).
      if (isShuttingDown() && defer) return null;
      if (isShuttingDown()) {
        log.warn("shutting down without a gateway slot; charging without one", {
          event: "gateway_slot_shutdown",
          gateway: t.gatewayKey,
          account: t.publicId ?? t.key,
        });
        return NO_SLOT;
      }
      if (Date.now() >= deadline && defer) return null;
      if (Date.now() >= deadline) {
        log.warn("no gateway slot within the wait; charging without one", {
          event: "gateway_slot_wait_exceeded",
          gateway: t.gatewayKey,
          account: t.publicId ?? t.key,
          in_flight: limit.inFlight,
        });
        return NO_SLOT;
      }
      await sleep(Math.min(pollMs + Math.random() * pollMs, Math.max(1, deadline - Date.now())));
      pollMs = Math.min(pollMs * 2, 250);
    }
  } catch (e) {
    log.warn("gateway limiter failed; charging without a slot", {
      event: "gateway_slot_failed",
      gateway: t.gatewayKey,
      error: String(e),
    });
    return NO_SLOT;
  }
}

/** Push this account's next start out by the gateway's wait (Retry-After) or the default. */
export async function backOffGatewayAccount(key: string, retryAfterMs: number | null) {
  if (config.GATEWAY_ACCOUNT_LIMIT !== "TRUE") return;
  const ms = Math.min(Math.max(retryAfterMs ?? config.GATEWAY_ACCOUNT_429_BACKOFF_MS, 0), 60_000);
  if (ms <= 0) return;
  await systemDb
    .execute(
      sql`insert into gateway_account_limits as p (account_key, next_at)
          values (${key}, clock_timestamp() + ${ms}::int * interval '1 millisecond')
          on conflict (account_key) do update
            set next_at = greatest(p.next_at, excluded.next_at)`,
    )
    .catch((e: unknown) =>
      log.warn("gateway backoff write failed", {
        event: "gateway_backoff_failed",
        error: String(e),
      }),
    );
}

onGatewayRateLimited((key, retryAfterMs) => {
  void backOffGatewayAccount(key, retryAfterMs);
});
