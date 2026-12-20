import { AsyncLocalStorage } from "node:async_hooks";
import type { FastifyReply, FastifyRequest } from "fastify";
import { drizzle } from "drizzle-orm/postgres-js";
import { PostgresJsSession, PostgresJsTransaction } from "drizzle-orm/postgres-js/session";
import type { PgDialect } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import postgres from "postgres";
import { config } from "./config";
import { createLogger } from "./logger";
import { activeClockPin } from "./clock";
import { inRequestScope } from "./request-memo";

const log = createLogger("db");

// Single pooled client for the service. `snake_case` casing matches the schema
// definitions (camelCase in TS ↔ snake_case in Postgres).
const queryClient = postgres(config.DATABASE_URL, {
  // `DB_POOL_MAX`, not a literal: this is the fourth constraint that binds when the clock's
  // passes run concurrently (after TICK_SCAN_LIMIT, the pass budget and the gateway's own
  // rate limit), and it was the only one that could not be seen or changed from config.
  max: config.DB_POOL_MAX,
  ...(config.DB_IDLE_TIMEOUT_S ? { idle_timeout: config.DB_IDLE_TIMEOUT_S } : {}),
  ...(config.DB_MAX_LIFETIME_S ? { max_lifetime: config.DB_MAX_LIFETIME_S } : {}),
  onnotice: () => {},
  // Opt-in per process (see config.PG_STATEMENT_TIMEOUT_MS). The worker sets it so a
  // query that never returns cannot become a tick that never ends; the API, importer
  // and verify suites leave it unset because they run legitimately long queries.
  ...(config.PG_STATEMENT_TIMEOUT_MS
    ? { connection: { statement_timeout: config.PG_STATEMENT_TIMEOUT_MS } }
    : {}),
});

// ── Prepared statements ───────────────────────────────────────────────────────
// drizzle sends every statement through `unsafe`, which postgres.js never prepares: each call
// is parsed and planned again, and a parameterized one costs a Describe round trip first.
// With DB_PREPARE_STATEMENTS each connection prepares a statement once and reuses it.
// Parameterless strings stay on the simple protocol (multi-statement scripts need it).
type PgSql = Record<"unsafe" | "begin" | "savepoint", (...a: unknown[]) => unknown>;

const maxParams = config.DB_PREPARE_MAX_PARAMS || Infinity;
function preparing(sql: PgSql): PgSql {
  const unsafe = sql.unsafe.bind(sql);
  sql.unsafe = (q, args, opts) =>
    Array.isArray(args) &&
    args.length > 0 &&
    args.length <= maxParams &&
    !(opts && typeof opts === "object" && "prepare" in opts)
      ? unsafe(q, args, { ...(opts as object | undefined), prepare: true })
      : unsafe(q, args, opts);
  for (const k of ["begin", "savepoint"] as const) {
    const open = sql[k]?.bind(sql);
    if (!open) continue;
    sql[k] = (...a) => {
      const i = a.findIndex((x) => typeof x === "function");
      if (i >= 0) {
        const fn = a[i] as (tx: PgSql) => unknown;
        a[i] = (tx: PgSql) => fn(preparing(tx));
      }
      return open(...a);
    };
  }
  return sql;
}
if (config.DB_PREPARE_STATEMENTS === "TRUE") preparing(queryClient as unknown as PgSql);

// ── Nested pool use (deadlock detector) ───────────────────────────────────────
// A query or transaction on the pool from code already inside a pool transaction waits for a
// SECOND connection while holding the first. With DB_POOL_MAX requests doing that at once the
// pool deadlocks: postgres.js has no acquire timeout. Inherit the caller's tx (`withTenantTx`).
// Hooked at the driver, so `withTenant`, `withTenantSnapshot`, `systemDb.transaction`, plain
// `systemDb` queries and `withTenantRead` without a replica are all covered. Off by default:
// nothing is patched and production pays nothing.
// Tests default to warn: three known sites remain (portal retention lock, send-confirmation,
// bulk-export runner). `verify:pool-nesting` switches to throw for the paths it guards.
const nestedCheckAtBoot = config.NESTED_TX_CHECK ?? (config.NODE_ENV === "test" ? "warn" : "off");
let nestedMode = nestedCheckAtBoot;

/** Switch between `warn` and `throw` at runtime (a gate's fixtures warn, its subject throws). */
export function setNestedTxCheck(mode: "warn" | "throw"): void {
  if (nestedCheckAtBoot === "off")
    throw new Error("NESTED_TX_CHECK is off: the detector is not installed.");
  nestedMode = mode;
}

/** `opened` is where the outer transaction began: a lazy query's own stack often has no app frame. */
const openPoolTx = new AsyncLocalStorage<{ open: boolean; opened: Error }>();
const warnedSites = new Set<string>();

function appFrames(error: Error): string[] {
  return (error.stack ?? "")
    .split("\n")
    .slice(1)
    .map((l) => l.trim().replace(/^at /, ""))
    .filter((l) => !/node_modules|platform\/db\.ts|node:/.test(l))
    .slice(0, 8);
}

function deepError(): Error {
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 50;
  const error = new Error();
  Error.stackTraceLimit = limit;
  return error;
}

function reportNested(kind: "transaction" | "query", outer: Error, query?: unknown): void {
  const stack = appFrames(deepError());
  const outerStack = appFrames(outer);
  const sqlHead =
    query === undefined ? undefined : String(query).replace(/\s+/g, " ").slice(0, 160);
  const message =
    `nested pool ${kind}: opened while this async context holds a pool transaction, so it ` +
    `waits for a second connection (pool deadlock under load). Pass the caller's tx instead.`;
  if (nestedMode === "throw")
    throw new Error(
      `${message}${sqlHead ? `\n  sql: ${sqlHead}` : ""}\n  at ${stack.join("\n  at ")}` +
        `\n  outer transaction opened at ${outerStack.join("\n  at ")}`,
    );
  const site = [...stack.slice(0, 3), sqlHead ?? "", ...outerStack.slice(0, 3)].join(" <- ");
  if (warnedSites.has(site)) return;
  warnedSites.add(site);
  log.warn(message, {
    event: "nested_pool_transaction",
    kind,
    sql: sqlHead,
    stack,
    outer: outerStack,
  });
}

if (nestedCheckAtBoot !== "off") {
  const client = queryClient as unknown as Record<"begin" | "unsafe", (...a: unknown[]) => unknown>;
  const rawBegin = client.begin.bind(queryClient);
  const rawUnsafe = client.unsafe.bind(queryClient);
  client.begin = (...args) => {
    const outer = openPoolTx.getStore();
    if (outer?.open) reportNested("transaction", outer.opened);
    const mark = { open: true, opened: deepError() };
    return openPoolTx.run(mark, async () => {
      try {
        return await rawBegin(...args);
      } finally {
        mark.open = false;
      }
    });
  };
  // `begin` sends its own BEGIN through the root `unsafe`; that one is not a nested query.
  client.unsafe = (...args) => {
    const outer = openPoolTx.getStore();
    if (outer?.open && !/^begin\b/i.test(String(args[0])))
      reportNested("query", outer.opened, args[0]);
    return rawUnsafe(...args);
  };
}

// No `schema` at runtime: with it, drizzle builds a relational query helper for every table on
// each transaction and savepoint (~86 µs, 7% of worker CPU). We do not use `tx.query`.
const pool = drizzle(queryClient, { casing: "snake_case" });

// Reports and analytics read here (`withTenantRead`). Unset = the primary pool, so nothing
// changes until a replica exists. Same pool size and idle timeout as the primary.
const replicaClient = config.DATABASE_REPLICA_URL
  ? postgres(config.DATABASE_REPLICA_URL, {
      max: config.DB_POOL_MAX,
      ...(config.DB_IDLE_TIMEOUT_S ? { idle_timeout: config.DB_IDLE_TIMEOUT_S } : {}),
      ...(config.DB_MAX_LIFETIME_S ? { max_lifetime: config.DB_MAX_LIFETIME_S } : {}),
      onnotice: () => {},
    })
  : null;
if (replicaClient && config.DB_PREPARE_STATEMENTS === "TRUE")
  preparing(replicaClient as unknown as PgSql);
const readPool = replicaClient ? drizzle(replicaClient, { casing: "snake_case" }) : pool;

/**
 * The connection with NO tenant: row-level security does not filter it. Only for work that spans
 * organizations or runs before one is known (sign-in, API-key and token lookups, the clock's
 * scans, the back-office). Org-scoped work goes through `withTenant`. Importers in `src/` and
 * `backoffice/` are an allowlist that `verify:rls` checks.
 */
export const systemDb = pool;
export type DB = typeof pool;

/** The transaction handle passed to `withTenant` callbacks. */
export type Tx = Parameters<Parameters<typeof pool.transaction>[0]>[0];

// ── "side effects began" tracking (idempotency, 2026-08-03) ───────────────────
//
// `idempotencyOnSend` has to answer one question a status code cannot answer:
// **did this request already make a durable change?** A 404 from `resolveBusiness`
// and a 500 raised right after a gateway charge are both "non-2xx", but the first
// must free the Idempotency-Key (a stored record would poison it) and the second
// must NOT — a retry that re-executes can charge the card twice.
//
// We do not guess from the status code, and we do not ask services to report it
// (one forgotten call site = a silent double-charge). We ask **Postgres**:
// `pg_current_xact_id_if_assigned()` is null until a transaction actually writes,
// and non-null the moment it does. `set local role` / `set_config` / plain SELECTs
// do not assign an xid (verified on PG 17), so a read-only tenant transaction —
// which is all a pre-write early return runs — reads as "clean".
//
// The stamp is issued INSIDE the writing transaction, so it is atomic with the
// write it describes: the write commits ⇒ the mark commits; the write rolls back
// ⇒ the mark rolls back. There is no window where money moved and the key looks
// untouched.
//
// Known limits (deliberate, documented rather than papered over):
//  - Writes made through `systemDb` (cross-org admin paths) are outside
//    any tenant transaction and are NOT tracked.
//  - A gateway call whose db write never lands (process death between the two) is
//    invisible here; provider-side idempotency keys are the defence there.
//  - `SELECT … FOR UPDATE` over existing rows assigns an xid, so a read path that
//    used it would read as "wrote". Only one call site uses it and it is already a
//    write path (`webhooks/endpoints.ts` redeliver).
//  - Conservative in the safe direction: a write rolled back by an inner SAVEPOINT
//    leaves the xid assigned, so a request that wrote-then-undid reads as dirty.
//    That refuses a silent re-execution — it never permits one.

/** Per-request tracking slot: which idempotency record this request's writes belong to. */
export interface WriteScope {
  organizationId: string;
  key: string;
  /** True once a stamp has COMMITTED — after that there is nothing left to detect. */
  marked: boolean;
}

/**
 * The slot is created at `onRequest` (before the key is known) and filled in by the
 * `idempotency` preHandler — the same mutable-store pattern as
 * `event-context.ts`, and for the same reason: `AsyncLocalStorage.enterWith` from a
 * preHandler does not reliably reach the route handler, while a store established
 * with `run(store, done)` at onRequest reaches the whole lifecycle.
 */
const writeScopeStore = new AsyncLocalStorage<{ scope: WriteScope | null }>();

/** Fastify onRequest hook: give this request a (initially empty) write-tracking slot. */
export function writeTrackingHook(_req: unknown, _reply: unknown, done: () => void): void {
  writeScopeStore.run({ scope: null }, done);
}

/**
 * Fastify onResponse hook: clear the slot unconditionally, whatever route the reply took.
 *
 * `stopTrackingWrites()` was called in exactly ONE place — inside `idempotencyOnSend` — so
 * any path that skipped onSend left write-tracking switched on for the rest of the request.
 * onSend covers the ordinary replies, but not an aborted connection or a failure in an
 * earlier hook, and "the tracking is off because one specific hook always runs" is a claim
 * about Fastify's lifecycle that nothing here was asserting.
 *
 * onResponse always runs. Making this the guarantee costs nothing and removes the asymmetry:
 * `idempotencyOnSend` still clears early (it wants tracking off before its own finalize
 * write), and this is the backstop for every path that never reaches it.
 *
 * Found while investigating the L6 hang. It was NOT the cause — that was a swallowed throw
 * in the test harness — but it is a real asymmetry and worth closing on its own.
 */
export function writeTrackingCleanupHook(_req: unknown, _reply: unknown, done: () => void): void {
  stopTrackingWrites();
  done();
}

/** Start attributing this request's durable writes to the (org, key) idempotency record. */
export function trackWritesFor(organizationId: string, key: string): void {
  const slot = writeScopeStore.getStore();
  if (slot) slot.scope = { organizationId, key, marked: false };
}

/**
 * Stop tracking (called before `idempotencyOnSend` finalizes). The finalize is
 * itself a write, and while it could never mis-stamp — the stamp only matches rows
 * still `in_progress`/`side_effects`, and the finalize has already moved the row
 * past both — not tracking it at all is one less thing to reason about.
 */
export function stopTrackingWrites(): void {
  const slot = writeScopeStore.getStore();
  if (slot) slot.scope = null;
}

/** The active write-tracking scope, or null when nothing is being tracked. */
export function currentWriteScope(): WriteScope | null {
  return writeScopeStore.getStore()?.scope ?? null;
}

/**
 * If this transaction has written anything, mark the tracked idempotency record
 * `side_effects` in the SAME transaction. Returns true when the record was found
 * (and is therefore stamped once this transaction commits).
 *
 * Two statements on purpose: an `UPDATE … WHERE pg_current_xact_id_if_assigned()
 * IS NOT NULL` would be asking Postgres whether the very statement doing the
 * writing has written yet. Probe first, then write — no evaluation-order subtlety.
 */
async function stampSideEffects(tx: Tx, organizationId: string, key: string): Promise<boolean> {
  const probe = await tx.execute(sql`select pg_current_xact_id_if_assigned() is not null as wrote`);
  const wrote = (probe as unknown as Array<{ wrote: boolean }>)[0]?.wrote === true;
  if (!wrote) return false;
  const res = await tx.execute(sql`
    update idempotency_keys
       set status = 'side_effects'
     where organization_id = ${organizationId}::uuid
       and key = ${key}
       and status in ('in_progress', 'side_effects')
    returning id
  `);
  return (res as unknown as unknown[]).length > 0;
}

const commitHooks = new AsyncLocalStorage<Array<() => Promise<void>>>();

/**
 * Run `fn` once the enclosing `withTenant` transaction commits (never on rollback). For work
 * that must not hold the transaction's locks — a wake-up nudge on a row every transaction
 * shares. False outside `withTenant`: the caller then decides whether to run it in place.
 */
export function afterCommit(fn: () => Promise<void>): boolean {
  const hooks = commitHooks.getStore();
  if (!hooks) return false;
  hooks.push(fn);
  return true;
}

/** RLS role + org (+ Time Travel pin), all transaction-local, so a transaction pooler is safe. */
async function scopeToTenant(tx: Tx, organizationId: string): Promise<void> {
  // Time Travel: `app_now()` column defaults read this. Unset outside a pin, so they
  // fall back to now(). ISO string — a Date in a raw sql fragment throws at runtime.
  const pin = activeClockPin();
  // One statement: `set_config('role', …, true)` is `set local role`.
  await tx.execute(sql`select set_config('role', 'tmbilling_app', true),
    set_config('app.org_id', ${organizationId}, true)
    ${pin ? sql`, set_config('app.business_now', ${pin.now.toISOString()}, true)` : sql``}`);
}

/**
 * Run a function inside a transaction scoped to one organization, with RLS
 * ENFORCED. We switch to the non-privileged `tmbilling_app` role and set
 * `app.org_id` (both transaction-local), so every query the callback runs is
 * filtered to that organization by Postgres itself — not by app code.
 *
 * Use this for ALL org-scoped reads/writes. Admin-only operations that span
 * organizations (creating an org, resolving an API key) use `systemDb`.
 */
export async function withTenant<T>(
  organizationId: string,
  fn: (tx: Tx) => Promise<T>,
  /** e.g. one read-only snapshot: `{ isolationLevel: "repeatable read", accessMode: "read only" }`. */
  config?: {
    isolationLevel?: "read committed" | "repeatable read" | "serializable";
    accessMode?: "read only" | "read write";
  },
): Promise<T> {
  if (replicaScope.getStore()) return withTenantRead(organizationId, fn, config?.isolationLevel);
  const shared = sharedRead.getStore();
  if (shared && !config && shared.organizationId === organizationId && shared.pin === pinStamp())
    return shared.tx.transaction(fn);
  // Only probe while a request is tracking writes for THIS org and has not been
  // marked yet: every other caller (the worker, seeds, verify scripts, and every
  // request without an Idempotency-Key) pays nothing. A read-only transaction cannot write.
  const scope = config?.accessMode === "read only" ? null : currentWriteScope();
  const track = scope && !scope.marked && scope.organizationId === organizationId ? scope : null;
  let stamped = false;
  const hooks: Array<() => Promise<void>> = [];
  const result = await commitHooks.run(hooks, () =>
    pool.transaction(async (tx) => {
      await scopeToTenant(tx, organizationId);
      const out = await fn(tx);
      // After the callback, so a write anywhere inside it counts — and before the
      // commit, so the mark is atomic with that write.
      if (track) stamped = await stampSideEffects(tx, organizationId, track.key);
      return out;
    }, config),
  );
  for (const hook of hooks) {
    try {
      await hook();
    } catch (e) {
      log.error(e, { event: "after_commit_hook_failed" });
    }
  }
  // Latch only once the transaction has COMMITTED. Latching inside would let a
  // stamp lost to a savepoint rollback silently disable tracking for the rest of
  // the request (the next write would then look clean).
  if (track && stamped) track.marked = true;
  return result;
}

const sharedRead = new AsyncLocalStorage<{ organizationId: string; pin: number | null; tx: Tx }>();
const pinStamp = () => activeClockPin()?.now.getTime() ?? null;

/**
 * Run `fn`'s reads for one organization in ONE read-only transaction: each `withTenant` inside
 * opens a savepoint (one statement) instead of its own transaction (begin, scope, commit). The
 * savepoint keeps each call's failure its own, as its transaction did; read only, so a write
 * inside fails instead of committing late. Only on the request memo's routes (the hosted
 * checkout): a pool query inside waits for a second connection while it holds this one, and
 * those paths make none. Elsewhere `fn` runs as before.
 */
export async function withTenantReads<T>(organizationId: string, fn: () => Promise<T>): Promise<T> {
  if (sharedRead.getStore() || replicaScope.getStore() || !inRequestScope()) return fn();
  return rawTenantTx(
    "read only",
    organizationId,
    (tx) => sharedRead.run({ organizationId, pin: pinStamp(), tx }, fn),
    false,
  );
}

/**
 * Run `fn` inside a CALLER-SUPPLIED transaction when there is one, else open a
 * fresh tenant transaction. The point is atomicity across module boundaries: a
 * service that opens its own `withTenant` can never be made to commit or roll
 * back together with its caller's write, because a nested `db.transaction` is a
 * SAVEPOINT — rolling it back leaves the outer transaction (and its writes)
 * standing. Passing the handle down is the only way to get one atomic unit.
 *
 * `organizationId` is used only on the open-a-new-one branch; an inherited `tx`
 * already has `app.org_id` set, and it is the caller's responsibility that it
 * belongs to the SAME organization (RLS would otherwise silently filter to the
 * outer org's rows).
 */
export async function withTenantTx<T>(
  organizationId: string,
  tx: Tx | null | undefined,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return tx ? fn(tx) : withTenant(organizationId, fn);
}

/**
 * `withTenant` for report reads: a READ ONLY transaction on `DATABASE_REPLICA_URL` (the primary
 * when unset). The replica lags, so never use it for read-your-writes (auth, idempotency, a
 * page that shows what the request just changed) or inside a write.
 */
export async function withTenantRead<T>(
  organizationId: string,
  fn: (tx: Tx) => Promise<T>,
  isolationLevel?: "read committed" | "repeatable read" | "serializable",
): Promise<T> {
  return readPool.transaction(
    async (tx) => {
      await scopeToTenant(tx, organizationId);
      return fn(tx);
    },
    { accessMode: "read only", ...(isolationLevel ? { isolationLevel } : {}) },
  );
}

/**
 * `withTenant` for one read-only, repeatable-read snapshot on the primary (the access check):
 * the transaction opens in one statement and scopes itself in one more, and its statements are
 * prepared, so the ones issued together (`Promise.all`) are pipelined: one round trip, not N.
 * Prepared statements live per connection, and connections are recycled (`max_lifetime`).
 * A write fails (READ ONLY), so there is no side effect to stamp. Inside `onReplica` it is
 * `withTenantRead`, as `withTenant` would be.
 */
export async function withTenantSnapshot<T>(
  organizationId: string,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  if (replicaScope.getStore()) return withTenantRead(organizationId, fn, "repeatable read");
  return rawTenantTx("isolation level repeatable read read only", organizationId, fn, true);
}

/**
 * A tenant transaction opened in one statement (`begin <mode>`) and scoped in one more, sent
 * without waiting, so `fn`'s first statement queues behind it. `prepare` forces prepared
 * statements, so the ones `fn` issues together are pipelined.
 */
async function rawTenantTx<T>(
  mode: string,
  organizationId: string,
  fn: (tx: Tx) => Promise<T>,
  prepare: boolean,
): Promise<T> {
  const hooks: Array<() => Promise<void>> = [];
  const result = await commitHooks.run(hooks, () =>
    queryClient.begin(mode, async (raw) => {
      const pin = activeClockPin();
      // Not awaited: the statements `fn` sends queue behind it on this connection, so the
      // server runs it first; its answer is awaited after `fn`.
      const scoped = raw`select set_config('role', 'tmbilling_app', true),
        set_config('app.org_id', ${organizationId}, true)
        ${pin ? raw`, set_config('app.business_now', ${pin.now.toISOString()}, true)` : raw``}`;
      scoped.catch(() => {});
      if (prepare) {
        const unsafe = raw.unsafe;
        (raw as { unsafe: typeof unsafe }).unsafe = ((q: string, args?: unknown[], o?: object) =>
          unsafe(q, (args ?? []) as never, { ...o, prepare: true })) as typeof unsafe;
      }
      // The pool's own dialect and schema: what `pool.transaction` would hand `fn`.
      const db = pool as unknown as {
        dialect: PgDialect;
        _: { fullSchema: unknown; schema: unknown; tableNamesMap: unknown };
      };
      // No relational schema on the pool (no `tx.query`): pass none, as `pool.transaction` does.
      const rel = db._.schema
        ? { fullSchema: db._.fullSchema, schema: db._.schema, tableNamesMap: db._.tableNamesMap }
        : undefined;
      const session = new PostgresJsSession(raw as never, db.dialect, rel as never, {});
      const out = await fn(
        new PostgresJsTransaction(db.dialect, session, rel as never) as unknown as Tx,
      );
      await scoped;
      return out;
    }),
  );
  for (const hook of hooks) {
    try {
      await hook();
    } catch (e) {
      log.error(e, { event: "after_commit_hook_failed" });
    }
  }
  return result as T;
}

const replicaScope = new AsyncLocalStorage<true>();

/**
 * Wrap a report route's handler: every `withTenant` it reaches runs as `withTenantRead`. Routing
 * by route, not by module, because the same report code also runs inside jobs, which must read
 * the primary. A write inside fails loudly (read-only transaction), never silently.
 */
export function onReplica(
  handler: (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>,
): (req: FastifyRequest, reply: FastifyReply) => Promise<unknown> {
  return (req, reply) => replicaScope.run(true, () => handler(req, reply));
}

/** Leave an `onReplica` scope: for the one write a report route makes (its audit row). */
export function onPrimary<T>(fn: () => T): T {
  return replicaScope.exit(fn);
}

/** Liveness check used by the /health route. */
export async function pingDb(): Promise<boolean> {
  try {
    await queryClient`select 1`;
    return true;
  } catch (e) {
    // /health answers `degraded` on false. Without this line that is the whole
    // story — no host, no driver error, nothing to act on during the outage.
    log.error(e, { event: "db_ping_failed" });
    return false;
  }
}

export async function closeDb(): Promise<void> {
  await Promise.all([queryClient.end({ timeout: 5 }), replicaClient?.end({ timeout: 5 })]);
}
