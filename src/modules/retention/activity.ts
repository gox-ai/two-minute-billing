/**
 * Cancel flow activity: each offer taken and each cancel, with who, why, which rule and what
 * happened after. For the report's table, its CSV and the API.
 */
import { and, desc, eq, gte, ilike, inArray, lt, or } from "drizzle-orm";
import { withTenant } from "@/platform/db";
import { customers, retentionEvents, retentionRules, subscriptions } from "@db/schema";
import { reportableCustomer } from "@/modules/metrics/reportable";
import { SAVE_HOLD_DAYS } from "@/modules/metrics/hosted-page-figures";
import { resolveWindow } from "@/modules/metrics/hosted-page-reports";

export const MAX_ACTIVITY = 1000;

/**
 * `saved`: took an offer and no cancel within the hold. `pending`: took an offer, hold not over.
 * `lost`: took an offer, then cancelled within the hold. `cancelled`: a cancel.
 */
export type ActivityOutcome = "saved" | "pending" | "lost" | "cancelled";

const SEARCH_MAX = 100;
const likeArg = (w: string) => `%${w.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** A search is one phrase, matched in the comment or the competitor; blank = no filter. */
function searchClause(q: string | null | undefined) {
  const v = q?.trim().slice(0, SEARCH_MAX);
  if (!v) return undefined;
  return or(
    ilike(retentionEvents.comment, likeArg(v)),
    ilike(retentionEvents.competitor, likeArg(v)),
  );
}

export async function listRetentionActivity(
  organizationId: string,
  businessId: string,
  input: {
    start: string;
    end: string;
    limit?: number;
    /** Words in the customer's comment or the competitor they named (trigram index, 0573). */
    q?: string | null;
    /** Who took the offer; a `staff` filter leaves out cancels (staff cancels are not here). */
    by?: "customer" | "staff" | null;
    now?: Date;
  },
) {
  const limit = Math.min(Math.max(input.limit ?? 100, 1), MAX_ACTIVITY);
  const now = input.now ?? new Date();
  const hold = SAVE_HOLD_DAYS * 86_400_000;
  return withTenant(organizationId, async (tx) => {
    const w = await resolveWindow(tx, businessId, input.start, input.end);
    const e = retentionEvents;
    const rows = await tx
      .select({
        id: e.id,
        kind: e.kind,
        offer: e.offer,
        reasonCode: e.reasonCode,
        comment: e.comment,
        mrrMinor: e.mrrMinor,
        discountMrrMinor: e.discountMrrMinor,
        currency: e.currency,
        variant: e.variant,
        competitor: e.competitor,
        offersShown: e.offersShown,
        actor: e.actor,
        createdAt: e.createdAt,
        subscriptionId: e.subscriptionId,
        subscription: subscriptions.publicId,
        customer: customers.publicId,
        customerName: customers.name,
        customerEmail: customers.email,
        rule: retentionRules.publicId,
        ruleName: retentionRules.name,
        ruleId: e.ruleId,
      })
      .from(e)
      .innerJoin(subscriptions, eq(subscriptions.id, e.subscriptionId))
      .innerJoin(customers, eq(customers.id, e.customerId))
      .leftJoin(retentionRules, eq(retentionRules.id, e.ruleId))
      .where(
        and(
          eq(e.businessId, businessId),
          inArray(e.kind, ["offer_accepted", "cancelled"]),
          gte(e.createdAt, w.cur.start),
          lt(e.createdAt, w.cur.end),
          reportableCustomer(e.customerId),
          input.by ? eq(e.actor, input.by) : undefined,
          searchClause(input.q),
        ),
      )
      .orderBy(desc(e.createdAt))
      .limit(limit);
    // Cancels that can revoke a taken offer: up to the hold after the window.
    const subIds = [
      ...new Set(rows.filter((r) => r.kind === "offer_accepted").map((r) => r.subscriptionId)),
    ];
    const cancels = subIds.length
      ? await tx
          .select({ subscriptionId: e.subscriptionId, createdAt: e.createdAt })
          .from(e)
          .where(
            and(
              inArray(e.subscriptionId, subIds),
              eq(e.kind, "cancelled"),
              gte(e.createdAt, w.cur.start),
              lt(e.createdAt, new Date(w.cur.end.getTime() + hold)),
            ),
          )
      : [];
    const outcome = (r: (typeof rows)[number]): ActivityOutcome => {
      if (r.kind === "cancelled") return "cancelled";
      const revoked = cancels.some(
        (c) =>
          c.subscriptionId === r.subscriptionId &&
          c.createdAt >= r.createdAt &&
          c.createdAt.getTime() - r.createdAt.getTime() <= hold,
      );
      if (revoked) return "lost";
      return now.getTime() - r.createdAt.getTime() >= hold ? "saved" : "pending";
    };
    return {
      object: "list" as const,
      hold_days: SAVE_HOLD_DAYS,
      data: rows.map((r) => ({
        object: "retention_event" as const,
        kind: r.kind as "offer_accepted" | "cancelled",
        outcome: outcome(r),
        offer: r.offer,
        offers_shown: r.offersShown,
        by: r.actor as "customer" | "staff",
        variant: r.variant,
        competitor: r.competitor,
        reason_code: r.reasonCode,
        comment: r.comment,
        // A rule deleted since keeps its event, with no name.
        rule: r.rule ?? null,
        rule_name: r.ruleName ?? null,
        mrr_minor: r.mrrMinor,
        discount_mrr_minor: r.discountMrrMinor,
        currency: r.currency,
        subscription: r.subscription,
        customer: { id: r.customer, name: r.customerName, email: r.customerEmail },
        created_at: r.createdAt.toISOString(),
      })),
      has_more: rows.length === limit,
    };
  });
}
