import { setTimeout as sleep } from "node:timers/promises";
import { sql, type SQL } from "drizzle-orm";
import { systemDb } from "./db";

/**
 * Run `send` for `key` at most once at a time and at most once per `minGapMs`; requests made
 * meanwhile fold into one more send after the gap. For sends that all upsert the same job row:
 * back-to-back, they only queue on that row's lock (the scale test measured ~20% of database
 * time at a renewal peak in numbering requests and notification nudges).
 */
const pending = new Map<string, { again: boolean }>();
export function coalesce(key: string, minGapMs: number, send: () => Promise<void>): void {
  const cur = pending.get(key);
  if (cur) {
    cur.again = true;
    return;
  }
  const state = { again: false };
  pending.set(key, state);
  void (async () => {
    try {
      do {
        state.again = false;
        const started = Date.now();
        await send();
        const wait = minGapMs - (Date.now() - started);
        // Unref'd: a pending gap never holds a shutting-down process open.
        if (wait > 0) await sleep(wait, undefined, { ref: false });
      } while (state.again);
    } finally {
      pending.delete(key);
    }
  })();
}

/**
 * Enqueue a keyed job after commit, unless one with that key is already waiting (not locked,
 * attempts left): that job starts after our commit, so it sees our rows. The upsert skips the
 * fsync wait: a lost request is re-made by its backstop (the minute drain or the clock tick).
 * Every upsert writes the same row and holds it through commit; at 14 workers they waited
 * ~700 ms each and kept ~40 connections busy.
 */
export async function enqueueKeyedJob(key: string, enqueue: SQL): Promise<void> {
  const waiting = (await systemDb.execute(sql`
    select 1 from graphile_worker.jobs
     where key = ${key} and locked_at is null and attempts < max_attempts limit 1`)) as unknown as unknown[];
  if (waiting.length > 0) return;
  await systemDb.execute(
    sql`select ${enqueue} from (select set_config('synchronous_commit', 'off', true)) s`,
  );
}
