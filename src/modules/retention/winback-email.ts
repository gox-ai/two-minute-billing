/**
 * The win-back email sequence: on each of the matched offer's `email_days`, counted from the
 * cancel, one email about the same offer (the same grant), while the plan runs to its term
 * end or after it ended. Only for businesses that switched the `winback_offer` email on; an
 * address that unsubscribed from offers is skipped by the outbox. A claim, a new
 * subscription or the offer's end stops the sequence.
 *
 * `winback_email_checks` keeps the sweep from looking at the same subscription every
 * minute: `done` is final, anything else is looked at again a day later. A subscription is
 * a candidate only inside a 7-day window after one of an enabled offer's email days, so a
 * missed day (the worker was down) still sends, and an old cancellation never does.
 */
import { randomUUID } from "node:crypto";
import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import { systemDb, withTenant } from "@/platform/db";
import { config } from "@/platform/config";
import { publicId } from "@/platform/ids";
import { formatMoney } from "@/platform/currency";
import { createLogger } from "@/platform/logger";
import {
  businesses,
  customers,
  emailMessages,
  subscriptions,
  winbackEmailChecks,
  winbackGrants,
} from "@db/schema";
import { accountHolderName } from "@/modules/customers/names";
import { applySubjectPrefix, resolveEmailConfig } from "@/modules/emails/config";
import { blocksFor, renderEmail, type RenderVars } from "@/modules/emails/templates";
import { loadTemplateOverride } from "@/modules/emails/template-service";
import { unsubscribeUrls } from "@/modules/emails/unsubscribe";
import { formatDateInTz } from "@/modules/invoicing/document";
import { createPortalSession } from "@/modules/customer-portal/service";
import { notDeleted } from "@/modules/subscriptions/deleted-sql";
import type { TickError } from "@/modules/subscriptions/renewal";
import { winbackOfferForEmail } from "./winback";

const log = createLogger("winback-email");
const BATCH = 100;
/** Days after an offer's email day that a missed send is still made. */
export const SEND_WINDOW_DAYS = 7;

type View = NonNullable<Awaited<ReturnType<typeof winbackOfferForEmail>>>["view"];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function per(interval: string | null, count: number): string {
  if (!interval) return "";
  return count === 1 ? `a ${interval}` : `every ${count} ${interval}s`;
}

/** The words of the offer, from its figures; the same rules as the portal's offer card. */
export function winbackEmailCopy(v: View) {
  const n = v.payments ?? null;
  const money = (m: number) => formatMoney(BigInt(m), v.currency);
  const price = v.price_minor != null ? money(v.price_minor) : null;
  const now = v.discounted_minor != null ? money(v.discounted_minor) : null;
  const every = per(v.interval, v.interval_count ?? 1);
  const unit =
    (v.interval_count ?? 1) === 1 &&
    v.interval &&
    ["day", "week", "month", "year"].includes(v.interval)
      ? v.interval
      : "payment";
  const summary = v.free
    ? n == null
      ? "Free"
      : `${plural(n, unit)} free`
    : v.percent_off != null
      ? `${v.percent_off}% off`
      : v.amount_off_minor != null
        ? `${money(v.amount_off_minor)} off`
        : (v.summary ?? "An offer");
  const offerPrice =
    !v.free && price && now
      ? `${now} ${every} instead of ${price}${n != null ? `, for ${plural(n, "payment")}` : ""}`
      : v.free && price
        ? `Free, then ${price} ${every}`
        : undefined;
  const plan = v.plan ?? "your plan";
  const verb = v.state === "in_term" ? "Keep" : "Restart";
  const button = v.free
    ? `${verb} ${plan} free`
    : now
      ? `${verb} ${plan} for ${now}`
      : `${verb} ${plan} with this offer`;
  const thanksLine =
    v.months_subscribed >= 3 ? `Thanks for ${v.months_subscribed} months with us.` : undefined;
  return { summary, offerPrice, button, thanksLine };
}

export async function sendWinbackEmails(
  now: Date,
): Promise<{ emailed: number; errors: TickError[] }> {
  const base = config.PORTAL_BASE_URL?.replace(/\/$/, "");
  if (!base) return { emailed: 0, errors: [] };
  // A Date inside raw sql breaks the driver: pass the instant as text.
  const nowIso = now.toISOString();
  const candidates = await systemDb
    .select({
      id: subscriptions.id,
      organizationId: subscriptions.organizationId,
      businessId: subscriptions.businessId,
      customerId: subscriptions.customerId,
    })
    .from(subscriptions)
    .innerJoin(customers, eq(customers.id, subscriptions.customerId))
    .innerJoin(businesses, eq(businesses.id, subscriptions.businessId))
    .where(
      and(
        sql`(${subscriptions.status} = 'cancelled'
          or (${subscriptions.status} in ('active', 'in_trial') and ${subscriptions.cancelAtPeriodEnd}))`,
        sql`coalesce(${subscriptions.cancelBookedAt}, ${subscriptions.canceledAt}) is not null`,
        notDeleted(),
        isNotNull(customers.email),
        sql`${businesses.emailConfig}->>'enabled' = 'true'`,
        sql`${businesses.emailConfig}->'types'->>'winback_offer' = 'true'`,
        sql`exists (
          select 1 from winback_offers o, unnest(o.email_days) d
          where o.business_id = ${subscriptions.businessId}
            and o.enabled
            and coalesce(${subscriptions.cancelBookedAt}, ${subscriptions.canceledAt}) <= ${nowIso}::timestamptz - make_interval(days => d)
            and coalesce(${subscriptions.cancelBookedAt}, ${subscriptions.canceledAt}) > ${nowIso}::timestamptz - make_interval(days => d + ${SEND_WINDOW_DAYS}))`,
        sql`not exists (
          select 1 from winback_email_checks c
          where c.subscription_id = ${subscriptions.id}
            and (c.outcome = 'done' or c.checked_at > ${nowIso}::timestamptz - interval '1 day'))`,
      ),
    )
    .orderBy(asc(sql`coalesce(${subscriptions.cancelBookedAt}, ${subscriptions.canceledAt})`))
    .limit(BATCH);

  let emailed = 0;
  const errors: TickError[] = [];
  for (const c of candidates) {
    try {
      const outcome = await emailOne(c, base, now);
      if (outcome === "sent") emailed += 1;
    } catch (e) {
      log.error(e, { event: "winback_email_failed", subscription: c.id });
      errors.push({
        organization: c.organizationId,
        business: c.businessId,
        step: "winback_email",
        message: (e as Error)?.message ?? String(e),
      });
    }
  }
  return { emailed, errors };
}

async function record(
  c: { id: string; organizationId: string; businessId: string },
  outcome: "not_due" | "no_offer",
  now: Date,
) {
  await withTenant(c.organizationId, (tx) =>
    tx
      .insert(winbackEmailChecks)
      .values({
        subscriptionId: c.id,
        organizationId: c.organizationId,
        businessId: c.businessId,
        outcome,
        checkedAt: now,
      })
      .onConflictDoUpdate({
        target: winbackEmailChecks.subscriptionId,
        set: { outcome, checkedAt: now },
        where: sql`${winbackEmailChecks.outcome} <> 'done'`,
      }),
  );
}

async function emailOne(
  c: { id: string; organizationId: string; businessId: string; customerId: string },
  base: string,
  now: Date,
): Promise<"sent" | "not_due" | "no_offer"> {
  const offer = await winbackOfferForEmail({
    organizationId: c.organizationId,
    businessId: c.businessId,
    customerId: c.customerId,
  });
  // The customer's newest ended plan is another one, or no offer applies (yet).
  if (!offer || offer.subscription.id !== c.id) {
    await record(c, offer ? "no_offer" : "not_due", now);
    return offer ? "no_offer" : "not_due";
  }
  const { view, grant, step } = offer;
  const outcome = step.due >= step.total ? "done" : "sent";

  return withTenant(c.organizationId, async (tx) => {
    // Claim this step: the first worker to move the grant's count wins.
    const claimed = await tx
      .update(winbackGrants)
      .set({ emailsSent: step.due, emailedAt: now })
      .where(and(eq(winbackGrants.id, grant.id), eq(winbackGrants.emailsSent, step.index)))
      .returning({ id: winbackGrants.id });
    if (claimed.length === 0) return "no_offer";
    await tx
      .insert(winbackEmailChecks)
      .values({
        subscriptionId: c.id,
        organizationId: c.organizationId,
        businessId: c.businessId,
        outcome,
        checkedAt: now,
      })
      .onConflictDoUpdate({
        target: winbackEmailChecks.subscriptionId,
        set: { outcome, checkedAt: now },
      });

    const [biz] = await tx.select().from(businesses).where(eq(businesses.id, c.businessId));
    const [cust] = await tx.select().from(customers).where(eq(customers.id, c.customerId));
    if (!biz || !cust?.email) return "no_offer";
    const tz = biz.timezone ?? "UTC";

    // The link lives as long as the offer does.
    const ttl = Math.max(3_600_000, grant.expiresAt.getTime() - now.getTime());
    const session = await createPortalSession({
      organizationId: c.organizationId,
      businessId: c.businessId,
      customerId: c.customerId,
      kind: "email",
      tx,
      forwardUrl: "/portal/winback",
      accessTtlMs: ttl,
    });
    const emailId = randomUUID();
    const copy = winbackEmailCopy(view);
    const cfg = resolveEmailConfig(biz);
    const unsub = unsubscribeUrls(emailId).page;
    const vars: RenderVars = {
      businessName: biz.name,
      customerName: accountHolderName(cust) ?? "there",
      planName: view.plan ?? "your plan",
      offerSummary: copy.summary,
      ...(copy.offerPrice ? { offerPrice: copy.offerPrice } : {}),
      offerEnds: formatDateInTz(grant.expiresAt, tz),
      ...(view.ended_at ? { endedDate: formatDateInTz(view.ended_at, tz) } : {}),
      ...(view.period_end ? { endsDate: formatDateInTz(view.period_end, tz) } : {}),
      ...(copy.thanksLine ? { thanksLine: copy.thanksLine } : {}),
      offerUrl: `${base}/portal/s/${session.accessToken}`,
      offerButton: copy.button,
      ...(unsub ? { unsubscribeUrl: unsub } : {}),
      ...(biz.logoUrl ? { logoUrl: biz.logoUrl } : {}),
      ...(biz.iconUrl ? { iconUrl: biz.iconUrl } : {}),
      ...(biz.brandColor ? { brandColor: biz.brandColor } : {}),
      ...(cfg.footerNote ? { footerNote: cfg.footerNote } : {}),
    };
    const override = await loadTemplateOverride(tx, c.businessId, "winback_offer");
    const rendered = renderEmail(
      "winback_offer",
      { ...vars, ...blocksFor("winback_offer", vars) },
      override,
    );
    await tx.insert(emailMessages).values({
      id: emailId,
      publicId: publicId("em"),
      organizationId: c.organizationId,
      businessId: c.businessId,
      customerId: c.customerId,
      type: "winback_offer",
      toAddress: cust.email,
      ccAddresses: [],
      // Later emails of the sequence say so, whatever the template says.
      subject: applySubjectPrefix(
        cfg,
        step.index > 0 ? `Reminder: ${rendered.subject}` : rendered.subject,
      ),
      bodyHtml: rendered.html,
      bodyText: rendered.text,
      status: "pending",
      attempts: 0,
      nextAttemptAt: now,
    });
    return "sent";
  });
}
