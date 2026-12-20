/**
 * Cloud: tell Skald (our analytics) about each new sign-up, so it counts as a lead.
 * Self-hosted, or either setting unset, sends nothing.
 */
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import type { FastifyRequest } from "fastify";
import { config } from "./config";
import { isCloud } from "./edition";
import { createLogger } from "./logger";

const log = createLogger("skald");

export interface SkaldLead {
  /** Our own stable id for the lead: a repeat with the same ref is never counted twice. */
  ref: string;
  action: string;
  email?: string;
  ip?: string;
  /** Our own staff or QA: Skald keeps it and never counts it. */
  test?: boolean;
}

/** `X-Skald-Signature`: HMAC-SHA256 of "<t>.<body>", keyed with the secret. */
export function skaldSignature(secret: string, t: number, body: string): string {
  return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;
}

/** Post one lead. Waits at most 3 s and never throws; true when Skald kept it. */
export async function sendSkaldLead(
  lead: SkaldLead,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const url = config.SKALD_LEAD_URL;
  const secret = config.SKALD_LEAD_SECRET;
  if (!isCloud() || !url || !secret) return false;
  try {
    const body = JSON.stringify({
      external_ref: lead.ref,
      action: lead.action,
      at: new Date().toISOString(),
      ...(lead.email ? { email: lead.email } : {}),
      ...(lead.ip && isIP(lead.ip) ? { ip: lead.ip } : {}),
      ...(lead.test ? { test: true } : {}),
    });
    const res = await fetchImpl(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-skald-signature": skaldSignature(secret, Math.floor(Date.now() / 1000), body),
      },
      body,
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok)
      log.warn("skald refused a lead", {
        event: "skald_lead_refused",
        action: lead.action,
        status: res.status,
      });
    return res.ok;
  } catch (e) {
    log.warn("skald lead not sent", {
      event: "skald_lead_failed",
      action: lead.action,
      reason: e instanceof Error ? e.name : "unknown",
    });
    return false;
  }
}

/** True when the email's domain is one of SKALD_TEST_EMAIL_DOMAINS (case ignored). */
export function isTestEmail(email: string, domains: string = config.SKALD_TEST_EMAIL_DOMAINS) {
  const domain = email.split("@").pop()?.trim().toLowerCase();
  if (!domain) return false;
  return domains
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .some((d) => d !== "" && d === domain);
}

/**
 * Report a new account as a `signup` lead in the background: the request never waits for it.
 * Behind Cloudflare the visitor's address is `CF-Connecting-IP`; it only gives the lead a country.
 */
export function reportSignupLead(
  req: FastifyRequest,
  user: { userPublicId: string; email: string },
): void {
  const cf = req.headers["cf-connecting-ip"];
  const ip = typeof cf === "string" && isIP(cf.trim()) ? cf.trim() : req.ip;
  void sendSkaldLead({
    ref: user.userPublicId,
    action: "signup",
    email: user.email,
    ip,
    test: isTestEmail(user.email),
  });
}
