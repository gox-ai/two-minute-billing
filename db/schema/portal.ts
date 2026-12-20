import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  text,
  timestamp,
  uniqueIndex,
  index,
  boolean,
  integer,
  bigint,
  jsonb,
  date,
} from "drizzle-orm/pg-core";
import { organizations, businesses } from "./tenancy";
import { customers } from "./customers";
import { subscriptions } from "./subscriptions";

export type CancelAnswer = {
  key: string;
  label: string;
  kind: "text" | "yes_no";
  answer: string;
};

/**
 * Customer-scoped portal sessions (P14 slice) — short-lived bearer tokens an
 * operator mints so a BUYER can manage their own payment methods at
 * /portal/<token>, without the org API key ever reaching the buyer's browser.
 * Mirrors the operator `sessions` model: only a SHA-256 hash of the token is
 * stored, never the token itself.
 */
export const portalSessions = pgTable(
  "portal_sessions",
  {
    id: uuid("id")
      .default(sql`uuid_v7()`)
      .primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    publicId: text("public_id").notNull(), // psess_…
    /**
     * SHA-256 of the SESSION credential (`psst_…`), minted by the exchange and held only
     * in the buyer's HttpOnly cookie (0193). NULL before the exchange and again after
     * logout — a logged-out session must not be re-authenticated by a kept cookie.
     */
    tokenHash: text("token_hash"),
    /**
     * SHA-256 of the single-use ENTRY credential (`pstk_…`) — the one that appears in the
     * portal link. Consumed by the exchange; `/portal/v1/*` never accepts it.
     */
    accessTokenHash: text("access_token_hash"),
    /**
     * Where this link was destined, which is what picks the entry window (0195):
     * `api` keeps 0193's one hour, `email` gets five days.
     *
     * Billing mail is a different animal from an API-minted link: a link handed to an
     * integration is used at once, while one embedded in a notification has to survive
     * the inbox. A dunning notice read the next morning has to still work.
     */
    accessKind: text("access_kind").notNull().default("api"),
    /** Entry window. Set from `accessKind` at mint; see PORTAL_ACCESS_TTL_MS. */
    accessExpiresAt: timestamp("access_expires_at", { withTimezone: true }),
    /** When the entry credential was spent. Non-null ⇒ the link is dead. */
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    /** created → logged_in → logged_out. */
    status: text("status").notNull().default("created"),
    /** API key public id that minted the link (audit trail). */
    createdBy: text("created_by"),
    /** Absolute ceiling on the SESSION, independent of the entry window above. */
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    /** First use — i.e. when the link was actually opened. */
    loginAt: timestamp("login_at", { withTimezone: true }),
    loginIp: text("login_ip"),
    logoutAt: timestamp("logout_at", { withTimezone: true }),
    logoutIp: text("logout_ip"),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    /** Where logout sends the buyer (0319). Null = the portal's signed-out card. */
    redirectUrl: text("redirect_url"),
    /** Portal path the entry link opens on (0319). Null = `/portal`. */
    forwardUrl: text("forward_url"),
    // 0551: the one website that may frame this session (`embedding` module). Null = hosted only.
    embedOrigin: text("embed_origin"),
    /** Cancel-flow override from the merchant's app: `{skip_offers?, coupon?}` (0571). */
    retention: jsonb("retention"),
    /** A dashboard preview of the cancel flow: changes are refused or simulated (0577). */
    preview: boolean("preview").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("portal_sessions_public_id_uq").on(t.publicId),
    uniqueIndex("portal_sessions_token_hash_uq").on(t.tokenHash),
    uniqueIndex("portal_sessions_access_token_hash_uq").on(t.accessTokenHash),
    index("portal_sessions_org_idx").on(t.organizationId),
    index("portal_sessions_customer_idx").on(t.customerId),
  ],
);

/**
 * The portal's cancel flow (0483): each offer a customer took and each cancellation with its
 * reason. "Show an offer once" reads `offer_accepted`; the saves report reads both kinds.
 */
export const retentionEvents = pgTable(
  "retention_events",
  {
    id: uuid("id")
      .default(sql`uuid_v7()`)
      .primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    subscriptionId: uuid("subscription_id")
      .notNull()
      .references(() => subscriptions.id, { onDelete: "cascade" }),
    /** `flow_started` | `offers_viewed` | `offer_accepted` | `cancelled` */
    kind: text("kind").notNull(),
    /** `pause` | `downgrade` | `discount` | `contact`; null for a cancellation. */
    offer: text("offer"),
    reasonCode: text("reason_code"),
    /** A cancellation that came after the flow showed offers. */
    offersShown: boolean("offers_shown").notNull().default(false),
    /** The retention rule whose offers the flow showed; null = the default offers. */
    ruleId: uuid("rule_id"),
    /** The customer's own words at cancel. */
    comment: text("comment"),
    /** The subscription's MRR when the event was recorded, in its currency. */
    mrrMinor: bigint("mrr_minor", { mode: "number" }),
    /** A discount offer: what it takes off each month while it lasts. */
    discountMrrMinor: bigint("discount_mrr_minor", { mode: "number" }),
    currency: text("currency"),
    /** The rule experiment arm the customer saw: `a`, `b` or `control` (0572). */
    variant: text("variant"),
    /** The product the customer named when they left for a competitor. */
    competitor: text("competitor"),
    /** Who took the offer: `customer` (portal) or `staff` (cancel dialog) (0573). */
    actor: text("actor").notNull().default("customer"),
    /** `offers_viewed`: the offer kinds the flow showed (0573). */
    offers: text("offers").array(),
    /** `cancelled`: the follow-up answers, `[{ key, label, kind, answer }]` (0599). */
    answers: jsonb("answers").$type<CancelAnswer[]>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("retention_events_customer_idx").on(t.customerId, t.kind),
    index("retention_events_business_created_idx").on(t.businessId, t.createdAt),
  ],
);

/** Portal sign-in by email code (0485). Hashes only; single-use, short-lived. */
export const portalLoginCodes = pgTable(
  "portal_login_codes",
  {
    id: uuid("id")
      .default(sql`uuid_v7()`)
      .primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    /** sha256 of the lower-cased email. */
    emailHash: text("email_hash").notNull(),
    /** sha256 of the row id and the code. */
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("portal_login_codes_lookup_idx").on(t.businessId, t.emailHash, t.createdAt)],
);

/**
 * Retention rules: which offers the portal cancel flow shows, by reason and by who is
 * cancelling. Checked in `position` order; the first enabled rule whose conditions all
 * match wins. No match = the business's default offers (`storefront_config.retention_*`).
 */
export const retentionRules = pgTable(
  "retention_rules",
  {
    id: uuid("id")
      .default(sql`uuid_v7()`)
      .primaryKey(),
    publicId: text("public_id").notNull(), // rrl_…
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    position: integer("position").notNull().default(0),
    enabled: boolean("enabled").notNull().default(true),
    /** `RetentionConditions` (src/modules/retention/rules.ts); every set key must match. */
    conditions: jsonb("conditions").notNull().default({}),
    /** `RetentionRuleOffers`: at most one offer of each kind. */
    offers: jsonb("offers").notNull().default({}),
    /** `RetentionExperiment`: a control group and/or a variant B; null = no test (0572). */
    experiment: jsonb("experiment"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    resourceVersion: bigint("resource_version", { mode: "number" }).notNull().default(1),
  },
  (t) => [
    uniqueIndex("retention_rules_public_id_uq").on(t.publicId),
    index("retention_rules_business_idx").on(t.businessId, t.position),
  ],
);

/**
 * Comment themes for a business and date range: an AI run, made only when a member asks for
 * one in the Retention report. The newest row for the range is shown (0573).
 */
export const retentionCommentThemes = pgTable(
  "retention_comment_themes",
  {
    id: uuid("id")
      .default(sql`uuid_v7()`)
      .primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    startDay: date("start_day").notNull(),
    endDay: date("end_day").notNull(),
    commentCount: integer("comment_count").notNull(),
    /** `CommentTheme[]` (src/modules/retention/themes.ts). */
    themes: jsonb("themes").notNull(),
    model: text("model").notNull(),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("retention_comment_themes_lookup_idx").on(
      t.businessId,
      t.startDay,
      t.endDay,
      t.createdAt,
    ),
  ],
);

/**
 * Win-back offers: a coupon for a customer who cancelled or whose subscription ended. Checked
 * in `position` order; the first enabled offer whose conditions all match is shown (0578).
 */
export const winbackOffers = pgTable(
  "winback_offers",
  {
    id: uuid("id")
      .default(sql`uuid_v7()`)
      .primaryKey(),
    publicId: text("public_id").notNull(), // wbo_…
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    position: integer("position").notNull().default(0),
    enabled: boolean("enabled").notNull().default(true),
    /** `WinbackConditions` (src/modules/retention/winback.ts); every set key must match. */
    conditions: jsonb("conditions").notNull().default({}),
    coupon: text("coupon").notNull(),
    /** Days the offer stays open after it is first shown. */
    validDays: integer("valid_days").notNull().default(14),
    /** Months before the same customer can get another win-back offer. */
    waitMonths: integer("wait_months").notNull().default(12),
    showInPortal: boolean("show_in_portal").notNull().default(true),
    /** Not read since 0597 (`email_days` replaced it); dropped by a later migration. */
    emailAfterDays: integer("email_after_days").default(14),
    /** Days after the cancel to email the offer, ascending, at most 5; null = no email (0597). */
    emailDays: integer("email_days")
      .array()
      .default(sql`'{1,3,5}'`),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    resourceVersion: bigint("resource_version", { mode: "number" }).notNull().default(1),
  },
  (t) => [
    uniqueIndex("winback_offers_public_id_uq").on(t.publicId),
    index("winback_offers_business_idx").on(t.businessId, t.position),
  ],
);

/** One win-back offer shown to one customer: open until `expires_at`, or claimed (0578). */
export const winbackGrants = pgTable(
  "winback_grants",
  {
    id: uuid("id")
      .default(sql`uuid_v7()`)
      .primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    subscriptionId: uuid("subscription_id")
      .notNull()
      .references(() => subscriptions.id, { onDelete: "cascade" }),
    offerId: uuid("offer_id").references(() => winbackOffers.id, { onDelete: "set null" }),
    coupon: text("coupon").notNull(),
    /** `in_term`: cancelled, plan still running. `ended`: the subscription ended. */
    state: text("state").notNull(),
    mrrMinor: bigint("mrr_minor", { mode: "number" }),
    currency: text("currency").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    /** `ended`: the restart checkout minted for the claim (cosess_…). */
    checkoutSession: text("checkout_session"),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    /** When the win-back email for this grant was queued (0579). */
    emailedAt: timestamp("emailed_at", { withTimezone: true }),
    /** Emails of the sequence sent for this grant (0597). */
    emailsSent: integer("emails_sent").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("winback_grants_customer_idx").on(t.customerId, t.createdAt),
    index("winback_grants_business_idx").on(t.businessId, t.createdAt),
  ],
);

/** The win-back email sweep's memory, one row per cancelled subscription (0579, 0597). */
export const winbackEmailChecks = pgTable("winback_email_checks", {
  subscriptionId: uuid("subscription_id")
    .primaryKey()
    .references(() => subscriptions.id, { onDelete: "cascade" }),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  businessId: uuid("business_id")
    .notNull()
    .references(() => businesses.id, { onDelete: "cascade" }),
  /** done (final) | sent (look again) | not_due | no_offer. */
  outcome: text("outcome").notNull(),
  checkedAt: timestamp("checked_at", { withTimezone: true }).defaultNow().notNull(),
});
