/**
 * graphile-worker job priorities. The LOWEST number runs first, and only the pick order changes:
 * a running job is never preempted.
 *
 *   0   cron jobs, egress nudges, sign-in codes, gateway webhooks (the default)
 *   5   invoice numbering (`invoicing/number-queue.ts`)
 *   10  fanned-out renewals (`subscriptions/renewal.ts`), and operator-started imports,
 *       exports and transfers, which take turns with renewals in queue order
 *   20  backlog: receipt numbering, metric recomputes, CRM syncs, report and archive cron jobs
 *
 * A backlog job waits while renewal work is queued and runs as soon as a slot is free of it.
 * Operator work is not backlog: at 20 an import started during a month-start peak waited for the
 * whole peak (round 4 load test). The import, export and transfer wrappers (0590) write 10 in SQL.
 */
export const BACKLOG_JOB_PRIORITY = 20;
/** Operator-started bulk work: the renewals' priority, so neither starves the other. */
export const OPERATOR_JOB_PRIORITY = 10;

/** Tasks queued at `OPERATOR_JOB_PRIORITY`. */
export const OPERATOR_TASKS: ReadonlySet<string> = new Set([
  "import_check",
  "import_run",
  "import_undo",
  "export_run",
  "transfer_run",
]);

/** Tasks queued at `BACKLOG_JOB_PRIORITY`, enqueued or from the crontab. */
export const BACKLOG_TASKS: ReadonlySet<string> = new Set([
  "number_receipts",
  "metric_daily_recompute",
  "hubspot_sync_connection",
  "hubspot_sync_tick",
  "hubspot_autosync",
  "metrics_daily_snapshot",
  "metric_daily_current",
  "metric_daily_restate",
  "metric_windows_refresh",
  "metric_daily_drift_scan",
  "retention_sweep",
  "notification_retention",
  "usage_partitions",
  "fx_refresh_rates",
  "geo_upstream_check",
  "model_prices_sync",
  "model_price_notices",
]);

/** The priority a task is queued at when its caller names none. */
export function defaultPriorityFor(task: string): number | undefined {
  if (OPERATOR_TASKS.has(task)) return OPERATOR_JOB_PRIORITY;
  return BACKLOG_TASKS.has(task) ? BACKLOG_JOB_PRIORITY : undefined;
}

/** A crontab line with `priority=` added when its task is backlog and it names none. */
export function withBacklogPriority(line: string): string {
  const parts = line.trim().split(/\s+/);
  const task = parts[5];
  if (!task || !BACKLOG_TASKS.has(task) || /[?&]priority=/.test(line)) return line;
  const opts = parts[6];
  if (!opts) return `${line} ?priority=${BACKLOG_JOB_PRIORITY}`;
  return line.replace(opts, `${opts}&priority=${BACKLOG_JOB_PRIORITY}`);
}
