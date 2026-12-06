/**
 * One-time notice that team alerts stopped (job `notifications_team_alerts_notice`, enqueued
 * once by migration 0534). One email to each owner and admin of an organization where any
 * business had a team alert on with a recipient. A `done` queue row per (organization, user)
 * is the marker, so a re-run sends nothing twice.
 */
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { businesses, memberships, notificationQueue, users } from "@db/schema";
import { systemDb, withTenant } from "@/platform/db";
import { createLogger } from "@/platform/logger";
import { greet, renderOperatorEmail } from "@/modules/emails/templates";
import { sendMail } from "./channels";
import { baseUrl } from "./groups";
import { hadTeamAlertOn, resolveTeamAlertsConfig } from "./legacy-team-alerts";

const log = createLogger("notifications.notice");

export const TEAM_ALERTS_NOTICE_KIND = "team_alerts_notice";
export const teamAlertsNoticeKey = (organizationId: string, userId: string) =>
  `notice:${TEAM_ALERTS_NOTICE_KIND}:${organizationId}:${userId}`;

export interface NoticeResult {
  organizations: number;
  sent: number;
  skipped: number;
  failed: number;
}

/** Organizations with at least one business that had a team alert on. */
export async function organizationsWithTeamAlerts(): Promise<string[]> {
  const rows = await systemDb
    .select({ organizationId: businesses.organizationId, cfg: businesses.teamAlertsConfig })
    .from(businesses)
    .where(isNotNull(businesses.teamAlertsConfig));
  const out = new Set<string>();
  for (const r of rows)
    if (hadTeamAlertOn(resolveTeamAlertsConfig({ teamAlertsConfig: r.cfg })))
      out.add(r.organizationId);
  return [...out];
}

export function teamAlertsNoticeMail(stoppedOn: Date, base: string | null, name?: string | null) {
  const date = new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(stoppedOn);
  const subject = "Team alerts are now notifications";
  const intro =
    `Team alerts stopped on ${date}. Notifications replace them: each member selects the events ` +
    "they want, by push, email or in the app, and owners and admins can add Google Chat spaces " +
    "and outside email addresses.";
  const own = `${base ?? ""}/account/notifications`;
  const team = `${base ?? ""}/settings/notifications`;
  const { html, text } = renderOperatorEmail({
    preheader: intro,
    title: subject,
    greeting: greet(name),
    paragraphs: [intro],
    action: { label: "Set up your notifications", url: own },
    secondary: { label: "Team notifications", url: team },
    reason: "You get this email because you are an owner or admin of this organization.",
  });
  return { subject, html, text };
}

/**
 * Send the notice. A retryable mail failure frees its marker and the run throws at the end,
 * so the job retries only those recipients.
 */
export async function runTeamAlertsNotice(now = new Date()): Promise<NoticeResult> {
  const orgIds = await organizationsWithTeamAlerts();
  const base = baseUrl();
  const out: NoticeResult = { organizations: orgIds.length, sent: 0, skipped: 0, failed: 0 };
  let retry = 0;
  for (const organizationId of orgIds) {
    const people = await withTenant(organizationId, (tx) =>
      tx
        .selectDistinct({ userId: users.id, email: users.email, name: users.name })
        .from(memberships)
        .innerJoin(users, eq(users.id, memberships.userId))
        .where(
          and(
            eq(memberships.organizationId, organizationId),
            inArray(memberships.role, ["owner", "admin"]),
            isNotNull(memberships.acceptedAt),
          ),
        ),
    );
    for (const p of people) {
      const dedupeKey = teamAlertsNoticeKey(organizationId, p.userId);
      const claimed = await withTenant(organizationId, (tx) =>
        tx
          .insert(notificationQueue)
          .values({
            organizationId,
            dedupeKey,
            kinds: [TEAM_ALERTS_NOTICE_KIND],
            status: "done",
          })
          .onConflictDoNothing({ target: notificationQueue.dedupeKey })
          .returning({ id: notificationQueue.id }),
      );
      if (claimed.length === 0) {
        out.skipped++;
        continue;
      }
      const r = await sendMail({
        to: p.email,
        ...teamAlertsNoticeMail(now, base, p.name),
        idempotencyKey: dedupeKey,
      });
      if (r.kind === "sent") {
        out.sent++;
        continue;
      }
      out.failed++;
      log.warn("team alerts notice not sent", {
        event: "notifications_team_alerts_notice_failed",
        organizationId,
        user: p.userId,
        permanent: r.kind === "permanent",
      });
      if (r.kind === "retry") {
        retry++;
        await withTenant(organizationId, (tx) =>
          tx.delete(notificationQueue).where(eq(notificationQueue.dedupeKey, dedupeKey)),
        );
      } else {
        await withTenant(organizationId, (tx) =>
          tx
            .update(notificationQueue)
            .set({ status: "failed", lastError: ("error" in r ? r.error : r.reason).slice(0, 500) })
            .where(eq(notificationQueue.dedupeKey, dedupeKey)),
        );
      }
    }
  }
  if (retry > 0) throw new Error(`team alerts notice: ${retry} mail(s) to retry`);
  return out;
}
