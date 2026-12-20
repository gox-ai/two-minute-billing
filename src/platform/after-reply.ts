/**
 * Work a route starts after it has answered. For routes whose answer must not show whether an
 * address has an account (pentest S-M4, S-M5, M-M7): the lookup, the token and the email all
 * run here, so the response time is the same for every address.
 *
 * Not durable: a crash before the task runs loses it, as a lost email would. Each task runs
 * on a later turn of the event loop and logs its own failure.
 */
import { createLogger } from "./logger";

const log = createLogger("after-reply");
const pending = new Set<Promise<void>>();

export function afterReply(label: string, task: () => Promise<unknown>): void {
  const p: Promise<void> = new Promise<void>((r) => setImmediate(r))
    .then(task)
    .then(
      () => undefined,
      (err) => log.error(err, { event: "after_reply_failed", label }),
    )
    .finally(() => pending.delete(p));
  pending.add(p);
}

/** Tests: wait until every task started so far (and any they start) has finished. */
export async function settleAfterReply(): Promise<void> {
  while (pending.size) await Promise.all([...pending]);
}
