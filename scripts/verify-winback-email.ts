/**
 * verify:winback-email — the win-back email sequence and the unsubscribe from offers.
 *
 * Off until the business switches the email on. Then one email on each of the offer's email
 * days, counted from the cancel (and up to 7 days late), never twice for a day, never before
 * it, never for an old cancellation or an offer with no email days. A plan still in term
 * gets "keep" wording; one that ends mid-sequence keeps its offer; missed days send once. The email carries the offer, a
 * portal link for it and an unsubscribe link; the grant is marked emailed. Unsubscribe: the
 * GET only reads, the POST (one click) records, a forged token is refused, the operator can
 * list it, and the outbox skips the next offer to that address.
 */
import { and, eq } from "drizzle-orm";
import { buildApp } from "@/index";
import { withTenant, closeDb } from "@/platform/db";
import { createOrganization, createBusiness } from "@/modules/tenancy/service";
import { createProduct, createPrice } from "@/modules/catalog/service";
import { createCoupon } from "@/modules/coupons/service";
import { publicId } from "@/platform/ids";
import { signToken } from "@/modules/emails/tracking";
import { unsubscribeHeaders, isUnsubscribed } from "@/modules/emails/unsubscribe";
import { deliverPendingEmails } from "@/modules/emails/outbox";
import { sendWinbackEmails } from "@/modules/retention/winback-email";
import { clearPublicRateLimits } from "./lib/rate-limit-reset";
import {
  businesses,
  customers,
  emailMessages,
  subscriptions,
  winbackEmailChecks,
  winbackGrants,
} from "@db/schema";

let pass = 0;
let fail = 0;
function ok(label: string, cond: boolean, detail?: unknown) {
  if (cond) {
    pass++;
    console.log("✓", label);
  } else {
    fail++;
    console.log("✗", label, detail === undefined ? "" : JSON.stringify(detail));
  }
}

const DAY = 86_400_000;
const app = await buildApp({ logger: false });
await clearPublicRateLimits();
const body = (r: { body: string }) => (r.body ? JSON.parse(r.body) : null);

const org = await createOrganization({ name: "Winback Mail Co" });
const orgId = org.organization.id;
const biz = await createBusiness({
  organizationId: orgId,
  name: "Winback Mail Biz",
  defaultCurrency: "USD",
  livemode: "test",
  timezone: "UTC",
});
const plan = await createProduct({
  organizationId: orgId,
  businessId: biz.id,
  name: "Team",
  kind: "plan",
});
const team = await createPrice({
  organizationId: orgId,
  businessId: biz.id,
  productId: plan.id,
  type: "recurring",
  model: "flat",
  currency: "USD",
  amountMinor: 4900,
  interval: "month",
});
await createCoupon({
  organizationId: orgId,
  businessId: biz.id,
  code: "BACK30",
  kind: "percentage",
  percentOffBps: 3000,
  durationType: "repeating",
  durationInPeriods: 3,
});

const op = (method: "GET" | "POST" | "PATCH", path: string, payload?: object) =>
  app.inject({
    method,
    url: `/v1/businesses/${biz.publicId}${path}`,
    headers: {
      authorization: `Bearer ${org.secret}`,
      ...(method !== "GET" ? { "idempotency-key": crypto.randomUUID() } : {}),
    },
    ...(payload ? { payload } : {}),
  });

const address = {
  line1: "1 Market St",
  city: "San Francisco",
  state: "California",
  state_code: "CA",
  postal_code: "94105",
  country: "US",
  first_name: "Sam",
  last_name: "Rivera",
};

/** A paid subscription, then ended `daysAgo` days ago. */
const ended = async (email: string, daysAgo: number) => {
  const mint = body(
    await app.inject({
      method: "POST",
      url: `/v1/businesses/${biz.publicId}/checkout_sessions`,
      headers: { authorization: `Bearer ${org.secret}`, "idempotency-key": crypto.randomUUID() },
      payload: { price: team.publicId },
    }),
  ) as { token: string };
  const as = (path: string, payload: object) =>
    app.inject({
      method: "POST",
      url: path,
      headers: { authorization: `Bearer ${mint.token}`, "idempotency-key": crypto.randomUUID() },
      payload,
    });
  await as("/checkout/v1/customer", { email, address });
  const done = body(await as("/checkout/v1/complete", { token: "tok_4242" })) as {
    subscription_id: string;
    customer_id: string;
  };
  const at = new Date(Date.now() - daysAgo * DAY);
  const [sub] = await withTenant(orgId, (tx) =>
    tx
      .update(subscriptions)
      .set({ status: "cancelled", canceledAt: at, cancelAtPeriodEnd: false })
      .where(eq(subscriptions.publicId, done.subscription_id))
      .returning(),
  );
  const [cus] = await withTenant(orgId, (tx) =>
    tx.select().from(customers).where(eq(customers.publicId, done.customer_id)),
  );
  return { subId: sub!.id, customerId: cus!.id };
};

const mails = (customerId: string) =>
  withTenant(orgId, (tx) =>
    tx
      .select()
      .from(emailMessages)
      .where(
        and(eq(emailMessages.customerId, customerId), eq(emailMessages.type, "winback_offer")),
      ),
  );
const setEmail = (on: boolean) =>
  withTenant(orgId, (tx) =>
    tx
      .update(businesses)
      .set({ emailConfig: { enabled: true, types: { winback_offer: on } } })
      .where(eq(businesses.id, biz.id)),
  );

// ── The offer and its email day ─────────────────────────────────────────────
const bad = await op("POST", "/winback_offers", {
  name: "Ended",
  coupon: "BACK30",
  conditions: { states: ["ended"] },
  email_after_days: 0,
});
ok("an email day of 0 → 400", bad.statusCode === 400, body(bad));
const created = await op("POST", "/winback_offers", {
  name: "Ended",
  coupon: "BACK30",
  conditions: { states: ["ended"] },
  email_after_days: 14,
});
const offer = body(created);
ok("create with an email day", created.statusCode === 201 && offer.email_after_days === 14, offer);

const due = await ended("due@example.com", 15);
const early = await ended("early@example.com", 5);
const old = await ended("old@example.com", 40);

// ── Off until switched on ───────────────────────────────────────────────────
await setEmail(false);
let r = await sendWinbackEmails(new Date());
ok(
  "email type off → nothing sent",
  r.emailed === 0 && (await mails(due.customerId)).length === 0,
  r,
);

// ── On: once, on the day ────────────────────────────────────────────────────
await setEmail(true);
r = await sendWinbackEmails(new Date());
const [mail] = await mails(due.customerId);
ok("on → one email for the plan that ended 15 days ago", r.emailed === 1 && !!mail, r);
ok(
  "subject names the plan and the offer",
  mail?.subject === "Come back to Team: 30% off",
  mail?.subject,
);
ok(
  "the email has the price, the end date and the button",
  !!mail &&
    mail.bodyHtml.includes("$34.30 a month instead of $49.00, for 3 payments") &&
    mail.bodyHtml.includes("Offer ends") &&
    mail.bodyHtml.includes("Restart Team for $34.30") &&
    mail.bodyHtml.includes("https://portal.test/portal/s/pstk_"),
  mail?.bodyText,
);
ok(
  "the email has an unsubscribe link, in both parts",
  !!mail &&
    mail.bodyHtml.includes(`https://portal.test/unsubscribe/${signToken("u", mail.id)}`) &&
    mail.bodyHtml.includes("Unsubscribe from offers") &&
    mail.bodyText.includes("To get no more offers from Winback Mail Biz"),
);
const [g] = await withTenant(orgId, (tx) =>
  tx.select().from(winbackGrants).where(eq(winbackGrants.subscriptionId, due.subId)),
);
ok("the grant is marked emailed", !!g?.emailedAt, g);
r = await sendWinbackEmails(new Date());
ok("a second run sends nothing", r.emailed === 0 && (await mails(due.customerId)).length === 1, r);
ok("not before the email day", (await mails(early.customerId)).length === 0);
ok("not for a plan that ended long ago", (await mails(old.customerId)).length === 0);
const checks = await withTenant(orgId, (tx) =>
  tx.select().from(winbackEmailChecks).where(eq(winbackEmailChecks.subscriptionId, due.subId)),
);
ok("a one-day sequence is recorded as done", checks[0]?.outcome === "done", checks);

// An offer with no email day sends nothing.
await op("PATCH", `/winback_offers/${offer.id}`, { email_after_days: null });
const noDay = await ended("noday@example.com", 15);
r = await sendWinbackEmails(new Date());
ok("an offer with no email day → no email", (await mails(noDay.customerId)).length === 0, r);

// ── email_days on the API ──────────────────────────────────────────────────
const six = await op("POST", "/winback_offers", {
  name: "Too many",
  coupon: "BACK30",
  email_days: [1, 2, 3, 4, 5, 6],
});
ok("six email days → 400", six.statusCode === 400, body(six));
const deflt = body(await op("POST", "/winback_offers", { name: "Default", coupon: "BACK30" }));
ok("a new offer emails on days 1, 3 and 5", JSON.stringify(deflt.email_days) === "[1,3,5]", deflt);
const sorted = body(await op("PATCH", `/winback_offers/${deflt.id}`, { email_days: [5, 1, 3, 3] }));
ok(
  "days are sorted, duplicates removed; the old field reads the first",
  JSON.stringify(sorted.email_days) === "[1,3,5]" && sorted.email_after_days === 1,
  sorted,
);

// ── The sequence, from the cancel, while the plan is still in term ─────────
/** A paid subscription, cancelled at term end `daysAgo` days ago; it ends in 20 days. */
const inTerm = async (email: string, daysAgo: number) => {
  const e = await ended(email, 0);
  await withTenant(orgId, (tx) =>
    tx
      .update(subscriptions)
      .set({
        status: "active",
        canceledAt: null,
        cancelAtPeriodEnd: true,
        cancelBookedAt: new Date(Date.now() - daysAgo * DAY),
        currentPeriodEnd: new Date(Date.now() + 20 * DAY),
      })
      .where(eq(subscriptions.id, e.subId)),
  );
  return e;
};
/** Time passes for one subscription: its cancel and the sweep's last look move back. */
const age = async (subId: string, days: number) => {
  await withTenant(orgId, async (tx) => {
    const [s] = await tx.select().from(subscriptions).where(eq(subscriptions.id, subId));
    await tx
      .update(subscriptions)
      .set({
        cancelBookedAt: s!.cancelBookedAt && new Date(s!.cancelBookedAt.getTime() - days * DAY),
        canceledAt: s!.canceledAt && new Date(s!.canceledAt.getTime() - days * DAY),
      })
      .where(eq(subscriptions.id, subId));
    await tx
      .update(winbackEmailChecks)
      .set({ checkedAt: new Date(Date.now() - (days + 1) * DAY) })
      .where(eq(winbackEmailChecks.subscriptionId, subId));
  });
};
const grantOf = async (subId: string) =>
  (
    await withTenant(orgId, (tx) =>
      tx.select().from(winbackGrants).where(eq(winbackGrants.subscriptionId, subId)),
    )
  )[0];
const checkOf = async (subId: string) =>
  (
    await withTenant(orgId, (tx) =>
      tx.select().from(winbackEmailChecks).where(eq(winbackEmailChecks.subscriptionId, subId)),
    )
  )[0];

const seq = await inTerm("seq@example.com", 1.05);
await sendWinbackEmails(new Date());
let seqMails = await mails(seq.customerId);
ok("day 1, in term → the first email", seqMails.length === 1, seqMails.length);
ok(
  "in term: keep wording, the end date and a keep button",
  seqMails[0]?.subject === "Keep Team: 30% off" &&
    !!seqMails[0]?.bodyText.includes("It stays active until") &&
    !!seqMails[0]?.bodyHtml.includes("Keep Team for $34.30"),
  { subject: seqMails[0]?.subject, text: seqMails[0]?.bodyText },
);
ok(
  "one of three sent; looked at again later",
  (await grantOf(seq.subId))?.emailsSent === 1 && (await checkOf(seq.subId))?.outcome === "sent",
);
await sendWinbackEmails(new Date());
ok("the same day → nothing more", (await mails(seq.customerId)).length === 1);
await age(seq.subId, 1);
await sendWinbackEmails(new Date());
ok("day 2 → nothing (next is day 3)", (await mails(seq.customerId)).length === 1);
await age(seq.subId, 1);
await sendWinbackEmails(new Date());
seqMails = await mails(seq.customerId);
ok(
  "day 3 → the second email, marked as a reminder",
  seqMails.length === 2 && seqMails.some((m) => m.subject === "Reminder: Keep Team: 30% off"),
  seqMails.map((m) => m.subject),
);
// The plan ends before day 5: the same offer goes on, now as "come back".
await withTenant(orgId, (tx) =>
  tx
    .update(subscriptions)
    .set({
      status: "cancelled",
      canceledAt: new Date(Date.now() - 3_600_000),
      cancelAtPeriodEnd: false,
    })
    .where(eq(subscriptions.id, seq.subId)),
);
await age(seq.subId, 2);
await sendWinbackEmails(new Date());
seqMails = await mails(seq.customerId);
const g3 = await grantOf(seq.subId);
ok(
  "day 5, ended meanwhile → the third email, come-back wording, same grant",
  seqMails.length === 3 &&
    seqMails.some((m) => m.subject === "Reminder: Come back to Team: 30% off") &&
    g3?.state === "ended" &&
    g3.emailsSent === 3,
  { subjects: seqMails.map((m) => m.subject), grant: g3 },
);
ok("the sequence is done", (await checkOf(seq.subId))?.outcome === "done");
await age(seq.subId, 1);
await sendWinbackEmails(new Date());
ok("after the last day → nothing more", (await mails(seq.customerId)).length === 3);

const late = await inTerm("late@example.com", 6);
await sendWinbackEmails(new Date());
ok(
  "three missed days → one email, never a burst",
  (await mails(late.customerId)).length === 1 && (await grantOf(late.subId))?.emailsSent === 3,
);

// ── Unsubscribe ─────────────────────────────────────────────────────────────
const token = signToken("u", mail!.id);
const h = unsubscribeHeaders(mail!.id);
ok(
  "one-click headers",
  !h["List-Unsubscribe"] || h["List-Unsubscribe-Post"] === "List-Unsubscribe=One-Click",
  h,
);
let info = await app.inject({ method: "GET", url: `/e/u/${token}` });
ok(
  "GET shows the business and a masked address",
  info.statusCode === 200 &&
    body(info).business_name === "Winback Mail Biz" &&
    body(info).address === "d•••@example.com" &&
    body(info).unsubscribed === false,
  body(info),
);
ok("GET records nothing", !(await isUnsubscribed(biz.id, "due@example.com")));
const forged = token.slice(0, -2) + (token.endsWith("AA") ? "BB" : "AA");
ok(
  "a forged token → 404",
  (await app.inject({ method: "POST", url: `/e/u/${forged}` })).statusCode === 404,
);
const one = await app.inject({
  method: "POST",
  url: `/e/u/${token}`,
  headers: { "content-type": "application/x-www-form-urlencoded" },
  payload: "List-Unsubscribe=One-Click",
});
ok("one-click POST → 200", one.statusCode === 200, one.body);
info = await app.inject({ method: "GET", url: `/e/u/${token}` });
ok(
  "now unsubscribed",
  body(info).unsubscribed === true && (await isUnsubscribed(biz.id, "DUE@example.com")),
);
const again = await app.inject({ method: "POST", url: `/e/u/${token}` });
ok("a second POST is fine", again.statusCode === 200);
const list = body(await op("GET", "/emails/unsubscribes"));
ok(
  "the operator sees it",
  list?.data?.length === 1 && list.data[0].address === "due@example.com",
  list,
);

// A billing email's token cannot unsubscribe anyone.
const [billing] = await withTenant(orgId, (tx) =>
  tx
    .insert(emailMessages)
    .values({
      publicId: publicId("em"),
      organizationId: orgId,
      businessId: biz.id,
      customerId: early.customerId,
      type: "payment_receipt",
      toAddress: "early@example.com",
      ccAddresses: [],
      subject: "Receipt",
      bodyHtml: "<p>Receipt</p>",
      bodyText: "Receipt",
      status: "skipped",
      attempts: 0,
    })
    .returning(),
);
ok(
  "a billing email's token → 404",
  (await app.inject({ method: "POST", url: `/e/u/${signToken("u", billing!.id)}` })).statusCode ===
    404,
);

// The outbox skips the next offer to an unsubscribed address.
const [next] = await withTenant(orgId, (tx) =>
  tx
    .insert(emailMessages)
    .values({
      publicId: publicId("em"),
      organizationId: orgId,
      businessId: biz.id,
      customerId: due.customerId,
      type: "winback_offer",
      toAddress: "due@example.com",
      ccAddresses: [],
      subject: "Another offer",
      bodyHtml: "<p>Offer</p>",
      bodyText: "Offer",
      status: "pending",
      attempts: 0,
      nextAttemptAt: new Date(),
    })
    .returning(),
);
await deliverPendingEmails(new Date());
const [after] = await withTenant(orgId, (tx) =>
  tx.select().from(emailMessages).where(eq(emailMessages.id, next!.id)),
);
ok(
  "the outbox skips an offer to an unsubscribed address",
  after?.status === "skipped" && after.lastError === "The customer unsubscribed from offers.",
  { status: after?.status, error: after?.lastError },
);

console.log(`\n${pass} passed, ${fail} failed`);
await app.close();
await closeDb();
process.exit(fail ? 1 : 0);
