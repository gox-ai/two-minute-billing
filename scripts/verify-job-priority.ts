/**
 * Renewal work runs ahead of backlog work in the job queue (`platform/job-priority.ts`).
 * graphile-worker picks the lowest priority number first.
 *
 *  - § A the real enqueue paths write the backlog priority: `enqueue()` for a backlog task,
 *        receipt numbering, the import/export/transfer SQL wrappers, the report crontab lines;
 *        invoice numbering, the clock tick and the egress drains keep theirs
 *  - § B ordering: with 30 backlog jobs queued first (on a named queue and not), a renewal
 *        queued after them is picked before every one; numbering before it, cron-priority
 *        work before that
 *  - § C operator work takes turns with renewals: an import queued among a stream of renewals
 *        runs in queue order, never behind all of them (round 4: at the backlog priority an
 *        import started during a peak waited for the whole peak)
 *
 *   pnpm verify:job-priority
 */
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { sql } from "drizzle-orm";
import { makeWorkerUtils, parseCrontab, runOnce, type Task } from "graphile-worker";
import { closeDb, systemDb } from "@/platform/db";
import { enqueue, queueDatabaseUrl, releaseEnqueuePool, WORKER_CRONTAB } from "@/platform/jobs";
import {
  BACKLOG_JOB_PRIORITY,
  BACKLOG_TASKS,
  OPERATOR_JOB_PRIORITY,
} from "@/platform/job-priority";
import { NUMBER_JOB_PRIORITY, requestInvoiceNumbering } from "@/modules/invoicing/number-queue";
import { requestReceiptNumbering } from "@/modules/receipts/number-queue";
import { RENEWAL_JOB_PRIORITY } from "@/modules/subscriptions/renewal";

const checks: Array<[string, boolean]> = [];
const ok = (n: string, c: boolean) => checks.push([n, c]);
const utils = await makeWorkerUtils({ connectionString: queueDatabaseUrl() });

async function jobPriority(key: string): Promise<number | null> {
  const [r] = (await systemDb.execute(sql`
    select priority from graphile_worker.jobs where key = ${key}`)) as unknown as Array<{
    priority: number;
  }>;
  return r ? Number(r.priority) : null;
}

ok(
  `priorities order: numbering ${NUMBER_JOB_PRIORITY} < renewal ${RENEWAL_JOB_PRIORITY} < backlog ${BACKLOG_JOB_PRIORITY}`,
  NUMBER_JOB_PRIORITY < RENEWAL_JOB_PRIORITY && RENEWAL_JOB_PRIORITY < BACKLOG_JOB_PRIORITY,
);

// ── § A · what the real enqueue paths write ─────────────────────────────────────────────
{
  const biz = randomUUID();
  const org = randomUUID();
  const recompute = `metric_daily_recompute:${biz}`;
  await enqueue("metric_daily_recompute", { businessId: biz }, { jobKey: recompute });
  requestReceiptNumbering(org, biz);
  requestInvoiceNumbering(org, biz);
  await sleep(1000); // both requests are coalesced, then written
  ok(
    "§A enqueue() of a backlog task writes the backlog priority",
    (await jobPriority(recompute)) === BACKLOG_JOB_PRIORITY,
  );
  ok(
    "§A receipt numbering queues at the backlog priority",
    (await jobPriority(`number_receipts:${biz}`)) === BACKLOG_JOB_PRIORITY,
  );
  ok(
    "§A invoice numbering keeps its own",
    (await jobPriority(`number_invoices:${biz}`)) === NUMBER_JOB_PRIORITY,
  );
  const nudge = `verify_nudge:${biz}`;
  await enqueue("email_outbox_nudge", {}, { jobKey: nudge, queueName: `verify_${biz}` });
  ok("§A enqueue() of other work keeps the default", (await jobPriority(nudge)) === 0);

  const wrappers = (await systemDb.execute(sql`
    select proname, prosrc from pg_proc
     where proname in ('app_queue_export_job', 'app_queue_import_job', 'app_queue_transfer_run')`)) as unknown as Array<{
    proname: string;
    prosrc: string;
  }>;
  ok(
    `§A the import, export and transfer wrappers queue at ${OPERATOR_JOB_PRIORITY} (${wrappers.length} found)`,
    wrappers.length === 3 &&
      wrappers.every((w) => w.prosrc.includes(`priority => ${OPERATOR_JOB_PRIORITY}`)),
  );
  const exp = `export_run:${biz}`;
  await enqueue("export_run", { run: biz }, { jobKey: exp });
  ok(
    "§A enqueue() of operator work writes the renewal priority",
    (await jobPriority(exp)) === OPERATOR_JOB_PRIORITY,
  );

  const cron = parseCrontab(WORKER_CRONTAB);
  const backlogLines = cron.filter((c) => BACKLOG_TASKS.has(c.task));
  const others = cron.filter((c) => !BACKLOG_TASKS.has(c.task));
  ok(
    `§A every backlog crontab line queues at ${BACKLOG_JOB_PRIORITY} (${backlogLines.length} lines)`,
    backlogLines.length >= 10 &&
      backlogLines.every((c) => c.options.priority === BACKLOG_JOB_PRIORITY),
  );
  ok(
    "§A the clock tick, the drains and every other line keep the default",
    others.some((c) => c.task === "billing_clock_tick") &&
      others.every((c) => c.options.priority === undefined),
  );
  ok(
    "§A …and keep their queue options",
    cron.find((c) => c.task === "metrics_daily_snapshot")?.options.queueName === "metrics_snapshot",
  );

  const ids = (await systemDb.execute(sql`
    select id::text from graphile_worker.jobs
     where key in (${recompute}, ${exp}, ${`number_receipts:${biz}`}, ${`number_invoices:${biz}`}, ${nudge})`)) as unknown as Array<{
    id: string;
  }>;
  await utils.completeJobs(ids.map((r) => r.id));
}

// ── § B · pick order ─────────────────────────────────────────────────────────────────────
{
  const tag = randomUUID().slice(0, 8);
  const order: string[] = [];
  const record =
    (name: string): Task =>
    async (payload) => {
      if ((payload as { tag?: string }).tag === tag) order.push(name);
    };
  // Backlog first, half on a named queue, then the work that must overtake it.
  for (let i = 0; i < 30; i++)
    await utils.addJob(
      i % 2 ? "metric_daily_recompute" : "number_receipts",
      { tag },
      {
        priority: BACKLOG_JOB_PRIORITY,
        ...(i % 3 === 0 ? { queueName: `verify_backlog_${tag}` } : {}),
      },
    );
  await utils.addJob("renew_subscription", { tag }, { priority: RENEWAL_JOB_PRIORITY });
  await utils.addJob("number_invoices", { tag }, { priority: NUMBER_JOB_PRIORITY });
  await utils.addJob("email_outbox_nudge", { tag });
  await runOnce({
    connectionString: queueDatabaseUrl(),
    concurrency: 1,
    noHandleSignals: true,
    taskList: {
      metric_daily_recompute: record("backlog"),
      number_receipts: record("backlog"),
      renew_subscription: record("renewal"),
      number_invoices: record("numbering"),
      email_outbox_nudge: record("cron"),
    },
  });
  ok(`§B all 33 jobs ran (${order.length})`, order.length === 33);
  ok(
    `§B cron-priority work, then numbering, then the renewal, then the backlog (${order.slice(0, 4).join(", ")}, …)`,
    order[0] === "cron" &&
      order[1] === "numbering" &&
      order[2] === "renewal" &&
      order.slice(3).every((n) => n === "backlog"),
  );
}

// ── § C · operator work takes turns with renewals ─────────────────────────────────────────
{
  const tag = randomUUID().slice(0, 8);
  const order: string[] = [];
  const record =
    (name: string): Task =>
    async (payload) => {
      if ((payload as { tag?: string }).tag === tag) order.push(name);
    };
  await utils.addJob("number_receipts", { tag }, { priority: BACKLOG_JOB_PRIORITY });
  for (let i = 0; i < 10; i++)
    await utils.addJob("renew_subscription", { tag }, { priority: RENEWAL_JOB_PRIORITY });
  await sleep(5); // run_at is the tie-break inside a priority
  await utils.addJob("import_run", { tag }, { priority: OPERATOR_JOB_PRIORITY });
  await sleep(5);
  for (let i = 0; i < 10; i++)
    await utils.addJob("renew_subscription", { tag }, { priority: RENEWAL_JOB_PRIORITY });
  await runOnce({
    connectionString: queueDatabaseUrl(),
    concurrency: 1,
    noHandleSignals: true,
    taskList: {
      number_receipts: record("backlog"),
      renew_subscription: record("renewal"),
      import_run: record("import"),
    },
  });
  ok(`§C all 22 jobs ran (${order.length})`, order.length === 22);
  ok(
    `§C the import ran in queue order, after the 10 renewals before it (position ${order.indexOf("import")})`,
    order.indexOf("import") === 10,
  );
  ok("§C backlog still ran last", order[21] === "backlog");
}

await utils.release();
await releaseEnqueuePool();
let pass = true;
for (const [n, c] of checks) {
  console.log(`  ${c ? "✓" : "✗"} ${n}`);
  if (!c) pass = false;
}
console.log("");
console.log(pass ? "✅ JOB PRIORITY: PASS" : "❌ JOB PRIORITY: FAIL");
await closeDb();
process.exit(pass ? 0 : 1);
