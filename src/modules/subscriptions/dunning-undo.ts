import { and, eq, isNotNull, ne, sql } from "drizzle-orm";
import { afterCommit, withTenant, type Tx } from "@/platform/db";
import { invoices, subscriptions } from "@db/schema";
import { loadEffectiveDunningConfig } from "@/modules/dunning-policies/effective";
import { emitEvent } from "@/modules/events/emit";
import { buildEventData } from "@/modules/events/registry";
import { businessNow } from "@/platform/clock";
import { createLogger } from "@/platform/logger";
import { apiSubscriptionStatus } from "./serialize";
import { auditSubscription, subscriptionSnapshot } from "./audit";

const log = createLogger("dunning-undo");

/**
 * Called from the paying transaction of every pay path. When dunning marked a subscription
 * for this invoice, the undo runs after commit, so a failure never rolls the payment back.
 */
export async function onDunningInvoicePaid(
  tx: Tx,
  organizationId: string,
  invoiceId: string,
): Promise<void> {
  // The marker may point at another invoice of the subscription, so look it up by subscription.
  const [marked] = await tx
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .innerJoin(invoices, eq(invoices.subscriptionId, subscriptions.id))
    .where(and(eq(invoices.id, invoiceId), isNotNull(subscriptions.dunningEndAction)))
    .limit(1);
  if (!marked) return;
  afterCommit(async () => {
    try {
      await undoDunningEndAction(organizationId, invoiceId);
    } catch (e) {
      log.error("dunning end action undo failed", {
        event: "dunning_end_action_undo_failed",
        invoiceId,
        error: (e as Error)?.message,
      });
    }
  });
}

/**
 * Undo the end action dunning applied for `invoiceId`, once that invoice is paid late.
 * Acts only when the business setting is `restore`, no other invoice of the subscription is
 * still exhausted, and the subscription still shows the state dunning left. Idempotent.
 */
export async function undoDunningEndAction(
  organizationId: string,
  invoiceId: string,
): Promise<"undone" | "skipped"> {
  const ctx = await withTenant(organizationId, async (tx) => {
    const [paid] = await tx
      .select({ subscriptionId: invoices.subscriptionId })
      .from(invoices)
      .where(eq(invoices.id, invoiceId))
      .limit(1);
    if (!paid?.subscriptionId) return null;
    const [sub] = await tx
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, paid.subscriptionId))
      .limit(1);
    const marker = sub?.dunningEndAction;
    if (!sub || !marker) return null;
    // The invoice dunning gave up on must now be settled (paid, not written off).
    const [own] = await tx
      .select({ status: invoices.status, writtenOff: invoices.writtenOff })
      .from(invoices)
      .where(eq(invoices.id, marker.invoice_id))
      .limit(1);
    if (own?.status !== "paid" || own.writtenOff) return null;
    const cfg = await loadEffectiveDunningConfig(tx, {
      businessId: sub.businessId,
      customerId: sub.customerId,
      subscriptionId: sub.id,
    });
    const [other] = await tx
      .select({ id: invoices.id })
      .from(invoices)
      .where(
        and(
          eq(invoices.subscriptionId, sub.id),
          ne(invoices.id, marker.invoice_id),
          eq(invoices.status, "not_paid"),
          eq(invoices.dunningStatus, "exhausted"),
        ),
      )
      .limit(1);
    return { sub, marker, restore: cfg.finalAction.onLatePayment === "restore", blocked: !!other };
  });
  if (!ctx || !ctx.restore || ctx.blocked) return "skipped";
  const { sub, marker } = ctx;
  const base = { organizationId, businessId: sub.businessId, subscriptionId: sub.id };
  const now = businessNow(sub.businessId);

  if (marker.action === "cancel_at_term_end") {
    if (sub.status !== "active" || !sub.cancelAtPeriodEnd) return "skipped";
    const { removeScheduledCancellation } = await import("./service");
    await removeScheduledCancellation(base);
  } else if (marker.action === "pause") {
    if (sub.status !== "paused") return "skipped";
    // The paid term is still running: resume bills nothing. A term that ended while the
    // invoice was open would start and bill a new one, so that case is left to an operator.
    if (!sub.currentPeriodEnd || sub.currentPeriodEnd.getTime() <= now.getTime()) {
      log.warn("late payment after the paid term ended; the subscription stays paused", {
        event: "dunning_end_action_undo_skipped",
        subscription: sub.id,
      });
      return "skipped";
    }
    const { resumeSubscriptionWithOptions } = await import("./service");
    await resumeSubscriptionWithOptions({ ...base, now, unpaidInvoicesHandling: "no_action" });
  } else {
    if (sub.autoCollection !== "off") return "skipped";
    await withTenant(organizationId, async (tx) => {
      const before = await subscriptionSnapshot(tx, sub);
      const [s] = await tx
        .update(subscriptions)
        .set({ autoCollection: marker.prev_auto_collection ?? null, dunningEndAction: null })
        .where(
          and(
            eq(subscriptions.id, sub.id),
            eq(subscriptions.autoCollection, "off"),
            sql`${subscriptions.dunningEndAction} ->> 'invoice_id' = ${marker.invoice_id}`,
          ),
        )
        .returning();
      if (!s) return;
      await emitEvent(tx, {
        organizationId,
        businessId: sub.businessId,
        type: "subscription_changed",
        data: buildEventData(
          "subscription_changed",
          { id: s.publicId, status: apiSubscriptionStatus(s), auto_collection: s.autoCollection },
          s.resourceVersion,
        ),
      });
      await auditSubscription(tx, {
        organizationId,
        businessId: sub.businessId,
        action: "subscription.dunning_end_action_undone",
        before,
        after: s,
      });
    });
  }
  log.info("dunning end action undone after a late payment", {
    event: "dunning_end_action_undone",
    subscription: sub.id,
    action: marker.action,
    invoiceId,
  });
  return "undone";
}
