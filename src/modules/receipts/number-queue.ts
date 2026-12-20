import { sql } from "drizzle-orm";
import { systemDb } from "@/platform/db";
import { createLogger } from "@/platform/logger";
import { NUMBER_REQUEST_GAP_MS } from "@/modules/invoicing/number-queue";
import { BACKLOG_JOB_PRIORITY } from "@/platform/job-priority";
import { coalesce, enqueueKeyedJob } from "@/platform/coalesce";

const log = createLogger("receipts");

/**
 * Ask for a `number_receipts` run for one business — the `number_invoices` pattern, but queued
 * behind renewals (`BACKLOG_JOB_PRIORITY`): a receipt number can wait, a renewal cannot. One
 * pending job per business (`job_key`, run_at kept), requests coalesced per business per
 * process with a minimum gap. The clock tick re-requests any business still holding
 * unnumbered receipts.
 */
export function requestReceiptNumbering(organizationId: string, businessId: string): void {
  const key = `number_receipts:${businessId}`;
  coalesce(key, NUMBER_REQUEST_GAP_MS, async () => {
    try {
      await enqueueKeyedJob(
        key,
        sql`graphile_worker.add_job(
        'number_receipts',
        json_build_object('organizationId', ${organizationId}::text, 'businessId', ${businessId}::text),
        run_at => now() + interval '200 milliseconds',
        max_attempts => 3,
        job_key => ${key},
        job_key_mode => 'preserve_run_at',
        priority => ${BACKLOG_JOB_PRIORITY})`,
      );
    } catch (e) {
      log.warn("receipt numbering request failed; the clock tick re-requests it", {
        event: "receipt_numbering_request_failed",
        businessId,
        error: (e as Error)?.message,
      });
    }
  });
}

/** Clock-tick sweep: re-request numbering for every business with receipts still unnumbered. */
export async function requestPendingReceiptNumbering(): Promise<number> {
  const rows = (await systemDb.execute(sql`
    select organization_id, business_id from receipts where number is null
    group by organization_id, business_id`)) as unknown as Array<{
    organization_id: string;
    business_id: string;
  }>;
  for (const r of rows) requestReceiptNumbering(r.organization_id, r.business_id);
  return rows.length;
}
