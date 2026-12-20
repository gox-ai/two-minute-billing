/**
 * Unsubscribe from offers. Promotional mail (today: the win-back email) carries a footer link
 * and a one-click `List-Unsubscribe` header (RFC 8058). Both hold a token signed over the
 * email's own id, so no login is needed and no other address can be unsubscribed with it.
 *
 * Scope is ONE business and the `offers` category only: invoices, receipts and payment
 * notices keep going. Blocking all mail to an address is `email_suppressions`.
 */
import { and, desc, eq, sql } from "drizzle-orm";
import { systemDb, withTenant } from "@/platform/db";
import { config } from "@/platform/config";
import { businesses, emailMessages, emailUnsubscribes } from "@db/schema";
import type { EmailType } from "./config";
import { signToken, trackingBase, verifyToken } from "./tracking";

/** Types that are offers, not billing: they honour an unsubscribe and carry the link. */
export const PROMOTIONAL_EMAIL_TYPES: readonly EmailType[] = ["winback_offer"];
export const isPromotional = (type: string) =>
  (PROMOTIONAL_EMAIL_TYPES as readonly string[]).includes(type);

/** The footer link (a page that asks to confirm) and the one-click URL, for one email row. */
export function unsubscribeUrls(emailId: string): { page: string | null; oneClick: string | null } {
  const token = signToken("u", emailId);
  const site = (config.PORTAL_BASE_URL || config.DASHBOARD_BASE_URL)?.replace(/\/$/, "");
  const api = trackingBase();
  return {
    page: site ? `${site}/unsubscribe/${token}` : null,
    oneClick: api ? `${api}/e/u/${token}` : null,
  };
}

/** The headers a promotional email goes out with; empty when no public API URL is set. */
export function unsubscribeHeaders(emailId: string): Record<string, string> {
  const { oneClick } = unsubscribeUrls(emailId);
  return oneClick
    ? { "List-Unsubscribe": `<${oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
    : {};
}

export async function isUnsubscribed(businessId: string, address: string): Promise<boolean> {
  const [row] = await systemDb
    .select({ id: emailUnsubscribes.id })
    .from(emailUnsubscribes)
    .where(
      and(
        eq(emailUnsubscribes.businessId, businessId),
        eq(emailUnsubscribes.category, "offers"),
        sql`lower(${emailUnsubscribes.address}) = lower(${address})`,
      ),
    )
    .limit(1);
  return !!row;
}

async function emailFor(token: string) {
  const ref = verifyToken("u", token);
  if (!ref) return null;
  const [row] = await systemDb
    .select({
      id: emailMessages.id,
      organizationId: emailMessages.organizationId,
      businessId: emailMessages.businessId,
      toAddress: emailMessages.toAddress,
      type: emailMessages.type,
    })
    .from(emailMessages)
    .where(eq(emailMessages.id, ref.emailId))
    .limit(1);
  return row?.businessId && isPromotional(row.type) ? row : null;
}

/** "m•••@example.com": enough for the person to recognise, not enough to harvest. */
export function maskAddress(address: string): string {
  const [local = "", domain = ""] = address.split("@");
  return `${local.slice(0, 1)}•••@${domain}`;
}

/** What the unsubscribe page shows; null for a token we did not sign. */
export async function unsubscribeInfo(token: string) {
  const row = await emailFor(token);
  if (!row) return null;
  const [biz] = await systemDb
    .select({
      name: businesses.name,
      logoUrl: businesses.logoUrl,
      iconUrl: businesses.iconUrl,
      brandColor: businesses.brandColor,
    })
    .from(businesses)
    .where(eq(businesses.id, row.businessId!))
    .limit(1);
  if (!biz) return null;
  return {
    business_name: biz.name,
    logo_url: biz.logoUrl ?? null,
    icon_url: biz.iconUrl ?? null,
    brand_color: biz.brandColor ?? null,
    address: maskAddress(row.toAddress),
    unsubscribed: await isUnsubscribed(row.businessId!, row.toAddress),
  };
}

/** Record the unsubscribe. Idempotent. False for a token we did not sign. */
export async function unsubscribeByToken(token: string): Promise<boolean> {
  const row = await emailFor(token);
  if (!row) return false;
  await withTenant(row.organizationId, (tx) =>
    tx
      .insert(emailUnsubscribes)
      .values({
        organizationId: row.organizationId,
        businessId: row.businessId!,
        address: row.toAddress.trim().toLowerCase(),
        category: "offers",
        sourceEmailId: row.id,
      })
      .onConflictDoNothing(),
  );
  return true;
}

/** The business's offer unsubscribes, newest first. */
export async function listUnsubscribes(organizationId: string, businessId: string, limit = 200) {
  const rows = await withTenant(organizationId, (tx) =>
    tx
      .select()
      .from(emailUnsubscribes)
      .where(eq(emailUnsubscribes.businessId, businessId))
      .orderBy(desc(emailUnsubscribes.createdAt))
      .limit(limit),
  );
  return rows.map((r) => ({
    object: "email_unsubscribe" as const,
    address: r.address,
    category: r.category,
    created_at: r.createdAt,
  }));
}
