/**
 * Tell our team about each completed self-serve sign-up, in the team chat.
 *
 * Queued by `provision` after the account exists and sent by the engine worker, so a slow or
 * failing chat never delays or fails a sign-up. The organization's stored answers are read at
 * send time.
 */
import { asc, eq, sql } from "drizzle-orm";
import { memberships, organizations, users } from "@db/schema";
import { config } from "@/platform/config";
import { systemDb } from "@/platform/db";
import { createLogger } from "@/platform/logger";
import { postTeamChat } from "@/platform/team-chat";
import { stampTracePayload } from "@/platform/trace";

const log = createLogger("auth.signup-notice");

export const SIGNUP_NOTICE_TASK = "signup_notice_send";
const NOTICE_MAX_ATTEMPTS = 10;

export interface SignupNoticeJob {
  /** The new organization's public id (`org_…`). */
  organization: string;
}

export const VOLUME_LABEL: Record<string, string> = {
  none: "not billing yet",
  under_10k: "under $10K / month",
  "10k_100k": "$10K–$100K / month",
  "100k_500k": "$100K–$500K / month",
  over_500k: "over $500K / month",
};

const GATEWAY_LABEL: Record<string, string> = {
  stripe: "Stripe",
  razorpay: "Razorpay",
  paypal: "PayPal",
  other: "another gateway",
  none: "no gateway yet",
};

/** Same chat as access requests. */
const chatUrl = (): string | undefined =>
  config.SUPPORT_CHAT_WEBHOOK_URL ?? config.LEAD_CHAT_WEBHOOK_URL ?? config.OPS_ALERT_WEBHOOK_URL;

/** Queue the notice. Never throws: the account exists either way, and the back-office lists it. */
export async function queueSignupNotice(organizationPublicId: string): Promise<void> {
  const job: SignupNoticeJob = { organization: organizationPublicId };
  try {
    await systemDb.execute(sql`select graphile_worker.add_job(
      ${SIGNUP_NOTICE_TASK},
      ${JSON.stringify(stampTracePayload(job))}::json,
      max_attempts => ${NOTICE_MAX_ATTEMPTS},
      job_key => ${`signup_notice:${organizationPublicId}`})`);
  } catch (e) {
    log.error(e as Error, {
      event: "signup_notice_queue_failed",
      organizationId: organizationPublicId,
    });
  }
}

export function signupChatText(s: {
  name: string | null;
  email: string;
  company: string;
  country: string | null;
  answers: { billing_volume?: string; gateway?: string; gateway_name?: string } | null;
}): string {
  const a = s.answers ?? {};
  const gateway =
    a.gateway === "other" && a.gateway_name
      ? `other gateway: ${a.gateway_name}`
      : a.gateway
        ? (GATEWAY_LABEL[a.gateway] ?? a.gateway)
        : null;
  const facts = [
    s.company,
    s.country,
    a.billing_volume ? (VOLUME_LABEL[a.billing_volume] ?? a.billing_volume) : null,
    gateway,
  ].filter(Boolean);
  return (
    `*New sign-up* · ${s.name ?? s.email} <${s.email}>\n${facts.join(" · ")}` +
    "\nSee it in the back-office: Sandboxes."
  );
}

/**
 * Send the notice. Throws when the chat did not take it, so the queue retries; the last attempt
 * logs an error. Skipped when no chat is set or the organization has no owner.
 */
export async function sendSignupNotice(
  job: SignupNoticeJob,
  attempt: { attempts: number; maxAttempts: number } = { attempts: 1, maxAttempts: 1 },
): Promise<"sent" | "skipped"> {
  const url = chatUrl();
  if (!url) return "skipped";
  const [row] = await systemDb
    .select({
      company: organizations.name,
      country: organizations.country,
      answers: organizations.signupAnswers,
      name: users.name,
      email: users.email,
    })
    .from(organizations)
    .innerJoin(memberships, eq(memberships.organizationId, organizations.id))
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(organizations.publicId, job.organization))
    .orderBy(asc(memberships.createdAt))
    .limit(1);
  if (!row) return "skipped";
  const res = await postTeamChat(
    url,
    signupChatText({
      ...row,
      answers: row.answers as Parameters<typeof signupChatText>[0]["answers"],
    }),
  );
  if (!res.ok) {
    const facts = { organization: job.organization, attempts: attempt.attempts };
    if (attempt.attempts >= attempt.maxAttempts)
      log.error(new Error(`The chat did not take the sign-up notice: ${res.error}`), {
        event: "signup_notice_failed",
        ...facts,
      });
    else
      log.warn("a sign-up notice will be retried", {
        event: "signup_notice_retry",
        reason: res.error,
        ...facts,
      });
    throw new Error(`The chat did not take the sign-up notice: ${res.error}`);
  }
  return "sent";
}
