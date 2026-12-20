/**
 * verify:sandbox-signup — self-serve sign-up and the sandbox lock (0354).
 *
 * What it pins:
 *  - sign-up is refused while SIGNUP_ENABLED is off,
 *  - a password sign-up answers the same 202 for a new and a known address, mails the right
 *    message to each, and creates nothing until the link is spent (single use),
 *  - a Google sign-up needs a valid, unexpired, untampered ticket, and an unknown Google
 *    address reaches sign-up only while sign-up is on,
 *  - a sign-up (SIGNUP_SANDBOX) starts on the Free plan with live mode on (0356): its live
 *    business takes writes with no plan,
 *  - a staff lock refuses writes to its live businesses with `live_access_required`, while
 *    reads, test mode and a test→live transfer still work,
 *  - enabling live access lifts the lock; other orgs are unaffected.
 *
 *   pnpm verify:sandbox-signup
 */
import { eq, sql } from "drizzle-orm";
import { buildApp } from "@/index";
import { closeDb, systemDb } from "@/platform/db";
import { config } from "@/platform/config";
import { setMailer, type OutboundEmail } from "@/providers/mailer";
import { createOrganization, enableLiveAccess } from "@/modules/tenancy/service";
import {
  GoogleSignupRequired,
  acceptInvite,
  inviteUser,
  loginWithGoogle,
} from "@/modules/auth/service";
import { settleAfterReply } from "@/platform/after-reply";
import { createHash } from "node:crypto";
import { and, isNotNull } from "drizzle-orm";
import { signGoogleSignupTicket } from "@/modules/auth/signup";
import { SIGNUP_NOTICE_TASK, sendSignupNotice, signupChatText } from "@/modules/auth/signup-notice";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { authTokens, memberships, organizations, users } from "@db/schema";
import { clearPublicRateLimits } from "./lib/rate-limit-reset";

let pass = 0;
let fail = 0;
function ok(label: string, cond: boolean, detail?: unknown) {
  if (cond) pass++;
  else fail++;
  console.log(cond ? "✓" : "✗", label, !cond && detail !== undefined ? JSON.stringify(detail) : "");
}

const cfg = config as unknown as Record<string, string | undefined>;
const saved = {
  TMBILLING_EDITION: cfg.TMBILLING_EDITION,
  SIGNUP_ENABLED: cfg.SIGNUP_ENABLED,
  SIGNUP_SANDBOX: cfg.SIGNUP_SANDBOX,
  DASHBOARD_BASE_URL: cfg.DASHBOARD_BASE_URL,
  TURNSTILE_SECRET_KEY: cfg.TURNSTILE_SECRET_KEY,
  SUPPORT_CHAT_WEBHOOK_URL: cfg.SUPPORT_CHAT_WEBHOOK_URL,
  LEAD_CHAT_WEBHOOK_URL: cfg.LEAD_CHAT_WEBHOOK_URL,
  OPS_ALERT_WEBHOOK_URL: cfg.OPS_ALERT_WEBHOOK_URL,
};
// Sign-up and the sandbox lock are Cloud only; verify:edition pins the self-hosted side.
cfg.TMBILLING_EDITION = "cloud";
cfg.DASHBOARD_BASE_URL = "https://dash.example.com";
cfg.TURNSTILE_SECRET_KEY = undefined;

const mail: OutboundEmail[] = [];
setMailer({
  kind: "console",
  target: null,
  async send(m: OutboundEmail) {
    mail.push(m);
    return { providerMessageId: `fake_${mail.length}`, status: "sent" as const };
  },
});

const app = await buildApp({ logger: false });
await clearPublicRateLimits();
const j = (r: { body: string }) => JSON.parse(r.body);
const stamp = Date.now();
const profile = {
  name: "Ada Example",
  organization_name: `Sandbox Co ${stamp}`,
  country: "IN",
  billing_volume: "10k_100k",
  gateway: "razorpay",
};
// Sign-up mail goes out after the reply (M-M7): wait for it before reading `mail`.
const post = async (url: string, payload: unknown, headers: Record<string, string> = {}) => {
  const r = await app.inject({ method: "POST", url, payload: payload as object, headers });
  await settleAfterReply();
  return r;
};

// ——— §A closed by default ————————————————————————————————————————————————
cfg.SIGNUP_ENABLED = "FALSE";
{
  const r = await post("/auth/signup", {
    ...profile,
    email: `a${stamp}@example.com`,
    password: "Long-Passphrase-71!",
  });
  ok("§A sign-up is refused while SIGNUP_ENABLED is off", r.statusCode === 403);
  const g = await app.inject({ method: "GET", url: "/auth/signup" });
  ok("§A GET /auth/signup says it is off", j(g).enabled === false);
}
cfg.SIGNUP_ENABLED = "TRUE";
cfg.SIGNUP_SANDBOX = "TRUE";

// ——— §B password sign-up: mail only, nothing created ——————————————————————
const email = `ada+${stamp}@example.com`;
let link = "";
{
  mail.length = 0;
  const r = await post("/auth/signup", { ...profile, email, password: "Long-Passphrase-71!" });
  ok("§B a new address answers 202", r.statusCode === 202, r.body);
  ok("§B one email, to that address", mail.length === 1 && mail[0]!.to === email);
  link = /\/signup\/confirm\/s\/(sgnp_[A-Za-z0-9_-]+)/.exec(mail[0]?.text ?? "")?.[1] ?? "";
  ok("§B the email carries a confirmation link", link.length > 10);
  const [u] = await systemDb.select().from(users).where(eq(users.email, email));
  ok("§B no user exists before the link is used", !u);
  const [o] = await systemDb
    .select()
    .from(organizations)
    .where(eq(organizations.name, profile.organization_name));
  ok("§B no organization exists before the link is used", !o);
}

// ——— §C a known address: same answer, different mail ——————————————————————
const known = await createOrganization({ name: `Known ${stamp}` });
const knownEmail = `known+${stamp}@example.com`;
// An account someone can sign into. One with no password and no Google link is an invitee,
// which may still sign up (M-M2, § J).
await systemDb.insert(users).values({
  publicId: `usr_known${stamp}`,
  email: knownEmail,
  name: "Known",
  googleSub: `known-sub-${stamp}`,
});
{
  mail.length = 0;
  const before = (await systemDb.select().from(authTokens).where(eq(authTokens.purpose, "signup")))
    .length;
  const r = await post("/auth/signup", {
    ...profile,
    email: knownEmail,
    password: "Long-Passphrase-71!",
  });
  ok(
    "§C a known address answers the same 202",
    r.statusCode === 202 &&
      r.body === JSON.stringify({ object: "signup", status: "confirmation_sent" }),
    r.body,
  );
  ok(
    "§C it is emailed 'already have an account'",
    mail.length === 1 && /already have/.test(mail[0]!.subject),
  );
  const after = (await systemDb.select().from(authTokens).where(eq(authTokens.purpose, "signup")))
    .length;
  ok("§C no pending sign-up is stored for it", after === before);
}

// ——— §D a weak password is refused before any lookup ——————————————————————
{
  const r = await post("/auth/signup", {
    ...profile,
    email: `weak${stamp}@example.com`,
    password: "short",
  });
  ok("§D a short password answers 400", r.statusCode === 400);
}

// ——— §E spending the link creates an organization on the Free plan and signs in —————————————
let session = "";
let orgPid = "";
{
  const r = await post("/auth/signup/confirm", { token: link });
  ok(
    "§E the link answers 201 with a session",
    r.statusCode === 201 && typeof j(r).token === "string",
    r.body,
  );
  session = j(r).token;
  const [u] = await systemDb.select().from(users).where(eq(users.email, email));
  ok("§E the user exists, verified", !!u?.emailVerifiedAt);
  const [m] = u
    ? await systemDb.select().from(memberships).where(eq(memberships.userId, u.id))
    : [];
  const [o] = m
    ? await systemDb.select().from(organizations).where(eq(organizations.id, m.organizationId))
    : [];
  orgPid = o?.publicId ?? "";
  ok(
    "§E they own a new organization",
    m?.role === "owner" && o?.name === profile.organization_name,
  );
  ok(
    "§E the organization starts on the Free plan, live mode on",
    o?.liveAccess === "enabled" && o.liveAccessEnabledBy === "plan:free",
    o,
  );
  ok(
    "§E country and answers are stored",
    o?.country === "IN" && (o?.signupAnswers as { gateway?: string })?.gateway === "razorpay",
  );
  const again = await post("/auth/signup/confirm", { token: link });
  ok("§E the link works one time only", again.statusCode === 400);
  const bad = await post("/auth/signup/confirm", { token: "sgnp_nope" });
  ok("§E an unknown token is refused", bad.statusCode === 400);
}

// ——— §F Google sign-up ————————————————————————————————————————————————
{
  const gEmail = `goog+${stamp}@example.com`;
  const ticket = signGoogleSignupTicket({
    sub: `g-${stamp}`,
    email: gEmail,
    name: "G",
    picture: null,
  });
  const tampered = ticket.replace(/\.(.)/, (_m, c: string) => `.${c === "A" ? "B" : "A"}`);
  const t = await post("/auth/signup", {
    ...profile,
    organization_name: `G Co ${stamp}`,
    google_ticket: tampered,
  });
  ok("§F a tampered ticket is refused", t.statusCode === 400);
  const r = await post("/auth/signup", {
    ...profile,
    organization_name: `G Co ${stamp}`,
    google_ticket: ticket,
  });
  ok(
    "§F a valid ticket signs up at once",
    r.statusCode === 201 && typeof j(r).token === "string",
    r.body,
  );
  const [u] = await systemDb.select().from(users).where(eq(users.email, gEmail));
  ok(
    "§F the user is bound to the Google account",
    u?.googleSub === `g-${stamp}` && !u?.passwordHash,
  );
  const dup = await post("/auth/signup", {
    ...profile,
    organization_name: `G2 ${stamp}`,
    google_ticket: ticket,
  });
  ok("§F the same Google account cannot sign up twice", dup.statusCode === 400);

  let routed = false;
  try {
    await loginWithGoogle({
      googleSub: `new-${stamp}`,
      email: `new+${stamp}@example.com`,
      emailVerified: true,
    });
  } catch (e) {
    routed = e instanceof GoogleSignupRequired;
  }
  ok("§F an unknown Google address is sent to sign-up while it is on", routed);
  cfg.SIGNUP_ENABLED = "FALSE";
  let invited = false;
  try {
    await loginWithGoogle({
      googleSub: `new2-${stamp}`,
      email: `new2+${stamp}@example.com`,
      emailVerified: true,
    });
  } catch (e) {
    invited = !(e instanceof GoogleSignupRequired);
  }
  ok("§F …and stays invite-only while it is off", invited);
  cfg.SIGNUP_ENABLED = "TRUE";
}

// ——— §G live mode with no plan; then the staff lock ———————————————————————————————
const S = (extra: Record<string, string> = {}) => ({
  authorization: `Bearer ${session}`,
  "idempotency-key": crypto.randomUUID(),
  ...extra,
});
const biz = await post("/v1/businesses", { name: "Free Biz", default_currency: "INR" }, S());
ok("§G a new sign-up can create a business", biz.statusCode === 201, biz.body);
const liveId = j(biz).livemode === "live" ? j(biz).id : j(biz).live_business_id;
const testId = j(biz).livemode === "test" ? j(biz).id : j(biz).test_business_id;
{
  const free = await post(
    `/v1/businesses/${liveId}/customers`,
    { email: "first-buyer@example.com" },
    S(),
  );
  ok("§G a new sign-up makes a live write with no plan", free.statusCode === 201, free.body);
  // Nothing locks automatically any more; a staff lock still works.
  await systemDb
    .update(organizations)
    .set({ liveAccess: "locked" })
    .where(eq(organizations.publicId, orgPid));
  const me = await app.inject({ method: "GET", url: "/v1/me", headers: S() });
  ok("§G /v1/me reports live_access locked", j(me).live_access === "locked", me.body);
  const w = await post(`/v1/businesses/${liveId}/customers`, { email: "buyer@example.com" }, S());
  ok(
    "§G a write to the live business is refused",
    w.statusCode === 403 && j(w).error?.code === "live_access_required",
    w.body,
  );
  const rd = await app.inject({
    method: "GET",
    url: `/v1/businesses/${liveId}/customers`,
    headers: S(),
  });
  ok("§G reading the live business still works", rd.statusCode === 200);
  const tw = await post(`/v1/businesses/${testId}/customers`, { email: "buyer@example.com" }, S());
  ok("§G test mode works in full", tw.statusCode === 201, tw.body);
  const tr = await post(
    `/v1/businesses/${testId}/transfer_configurations`,
    { destination_business: liveId, sections: ["catalog"] },
    S(),
  );
  ok("§G the test catalogue can still be copied to live", tr.statusCode < 300, tr.body);
}

// ——— §H the Enterprise override lifts the lock ——————————————————————————————
{
  await enableLiveAccess(orgPid, "staff@example.com");
  const [o] = await systemDb.select().from(organizations).where(eq(organizations.publicId, orgPid));
  ok(
    "§H enabling records who and when",
    o?.liveAccess === "enabled" &&
      o.liveAccessEnabledBy === "staff@example.com" &&
      !!o.liveAccessEnabledAt,
  );
  const w2 = await post(`/v1/businesses/${liveId}/customers`, { email: "buyer@example.com" }, S());
  ok("§H once enabled, live writes work", w2.statusCode === 201, w2.body);
}

// ——— §I everyone else is unaffected ————————————————————————————————————————
{
  ok("§I an org made any other way is enabled", known.organization.liveAccess === "enabled");
  cfg.SIGNUP_SANDBOX = "FALSE";
  const ticket = signGoogleSignupTicket({
    sub: `h-${stamp}`,
    email: `self+${stamp}@example.com`,
    name: null,
    picture: null,
  });
  const r = await post("/auth/signup", {
    ...profile,
    organization_name: `Self ${stamp}`,
    google_ticket: ticket,
  });
  const [o] = await systemDb
    .select()
    .from(organizations)
    .where(eq(organizations.name, `Self ${stamp}`));
  ok(
    "§I with SIGNUP_SANDBOX off, a sign-up is an agreement: live mode, no plan",
    r.statusCode === 201 && o?.liveAccess === "enabled" && o.liveAccessEnabledBy === null,
  );
}

// ——— §J an invite never joins a Google sign-up by itself (pentest M-M2) ——————————————
{
  cfg.SIGNUP_SANDBOX = "TRUE";
  const inviter = await createOrganization({ name: `Inviter ${stamp}` });
  const invitedEmail = `squat+${stamp}@example.com`;
  await inviteUser({
    organizationId: inviter.organization.id,
    email: invitedEmail,
    role: "owner",
    dashboardBaseUrl: "https://dash.example.com",
  });
  const [inv] = await systemDb.select().from(users).where(eq(users.email, invitedEmail));
  const [m] = await systemDb.select().from(memberships).where(eq(memberships.userId, inv!.id));
  ok("§J an invite to a new address starts pending", !!m && m.acceptedAt === null && !!m.inviteId);

  let signupAsked = false;
  try {
    await loginWithGoogle({
      googleSub: `squat-${stamp}`,
      email: invitedEmail,
      emailVerified: true,
    });
  } catch (e) {
    signupAsked = e instanceof GoogleSignupRequired;
  }
  ok("§J a plain Google sign-in gets the sign-up form, not the inviter's org", signupAsked);

  const ticket = signGoogleSignupTicket({
    sub: `squat-${stamp}`,
    email: invitedEmail,
    name: null,
    picture: null,
  });
  const r = await post("/auth/signup", {
    ...profile,
    organization_name: `Own ${stamp}`,
    google_ticket: ticket,
  });
  const accepted = await systemDb
    .select({ org: memberships.organizationId })
    .from(memberships)
    .where(and(eq(memberships.userId, inv!.id), isNotNull(memberships.acceptedAt)));
  ok(
    "§J the sign-up makes the person's own organization, on the same account",
    r.statusCode === 201 && accepted.length === 1 && accepted[0]!.org !== inviter.organization.id,
    r.body,
  );
  const [still] = await systemDb
    .select()
    .from(memberships)
    .where(
      and(eq(memberships.userId, inv!.id), eq(memberships.organizationId, inviter.organization.id)),
    );
  ok("§J the invite is still pending, for the person to accept", still?.acceptedAt === null);

  // Through the invite link, a Google sign-in accepts it.
  const linkEmail = `linked+${stamp}@example.com`;
  await inviteUser({
    organizationId: inviter.organization.id,
    email: linkEmail,
    role: "ops",
    dashboardBaseUrl: "https://dash.example.com",
  });
  const [lu] = await systemDb.select().from(users).where(eq(users.email, linkEmail));
  const tok = `invt_${stamp}linked`;
  await systemDb.insert(authTokens).values({
    userId: lu!.id,
    purpose: "invite",
    tokenHash: createHash("sha256").update(tok).digest("hex"),
    expiresAt: new Date(Date.now() + 3_600_000),
  });
  const viaInvite = await loginWithGoogle({
    googleSub: `linked-${stamp}`,
    email: linkEmail,
    emailVerified: true,
    inviteToken: tok,
  });
  ok(
    "§J a Google sign-in started from the invite link joins",
    !!viaInvite.token && viaInvite.user.organizationId === inviter.organization.id,
  );

  // The invite link with a password accepts it too.
  const pwEmail = `pw+${stamp}@example.com`;
  await inviteUser({
    organizationId: inviter.organization.id,
    email: pwEmail,
    role: "ops",
    dashboardBaseUrl: "https://dash.example.com",
  });
  const [pu] = await systemDb.select().from(users).where(eq(users.email, pwEmail));
  const ptok = `invt_${stamp}pw`;
  await systemDb.insert(authTokens).values({
    userId: pu!.id,
    purpose: "invite",
    tokenHash: createHash("sha256").update(ptok).digest("hex"),
    expiresAt: new Date(Date.now() + 3_600_000),
  });
  const viaLink = await acceptInvite(ptok, "Long-Passphrase-71!");
  ok(
    "§J the invite link with a password joins",
    !!viaLink.token && viaLink.user.organizationId === inviter.organization.id,
  );
}

// ——— §K "another gateway" keeps its name; a named known gateway does not ——————————————
{
  const otherEmail = `other+${stamp}@example.com`;
  const otherOrg = `Other Gateway Co ${stamp}`;
  mail.length = 0;
  await clearPublicRateLimits();
  await post("/auth/signup", {
    ...profile,
    organization_name: otherOrg,
    gateway: "other",
    gateway_name: "  Cashfree ",
    email: otherEmail,
    password: "Long-Passphrase-71!",
  });
  const otherLink = /\/signup\/confirm\/s\/(sgnp_[A-Za-z0-9_-]+)/.exec(mail[0]?.text ?? "")?.[1];
  const done = await post("/auth/signup/confirm", { token: otherLink ?? "" });
  const [o] = await systemDb.select().from(organizations).where(eq(organizations.name, otherOrg));
  const answers = o?.signupAnswers as { gateway?: string; gateway_name?: string } | null;
  ok(
    "§K another gateway: its name is stored, trimmed",
    done.statusCode === 201 && answers?.gateway === "other" && answers.gateway_name === "Cashfree",
    answers,
  );
  const [first] = await systemDb
    .select()
    .from(organizations)
    .where(eq(organizations.name, profile.organization_name));
  ok(
    "§K a listed gateway stores no name",
    (first?.signupAnswers as { gateway_name?: string } | null)?.gateway_name === undefined,
  );
  const tooLong = await post("/auth/signup", {
    ...profile,
    gateway: "other",
    gateway_name: "x".repeat(101),
    email: `long+${stamp}@example.com`,
    password: "Long-Passphrase-71!",
  });
  ok("§K a gateway name over 100 characters answers 400", tooLong.statusCode === 400);

  // The team is told in chat: one queued notice per new organization.
  const queued = (await systemDb.execute(sql`
    select count(*)::int as n
      from graphile_worker._private_jobs j
      join graphile_worker._private_tasks t on t.id = j.task_id
     where t.identifier = ${SIGNUP_NOTICE_TASK} and j.key = ${`signup_notice:${o?.publicId}`}`)) as unknown as Array<{
    n: number;
  }>;
  ok("§K the sign-up queues one team chat notice", queued[0]?.n === 1, queued);
  await systemDb.execute(
    sql`delete from graphile_worker._private_jobs where key = ${`signup_notice:${o?.publicId}`}`,
  );
  const text = signupChatText({
    name: "Ada Example",
    email: otherEmail,
    company: otherOrg,
    country: "IN",
    answers,
  });
  ok(
    "§K the chat text names the person, company, volume and the typed gateway",
    text.startsWith("*New sign-up* · Ada Example <") &&
      text.includes(otherOrg) &&
      text.includes("$10K–$100K / month") &&
      text.includes("other gateway: Cashfree"),
    text,
  );

  // The worker's send posts to the team chat; with no chat set it skips.
  const chat: { text?: string }[] = [];
  const hook = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      chat.push(JSON.parse(body));
      res.end("{}");
    });
  });
  await new Promise<void>((r) => hook.listen(0, "127.0.0.1", r));
  cfg.SUPPORT_CHAT_WEBHOOK_URL = `http://127.0.0.1:${(hook.address() as AddressInfo).port}/hook`;
  cfg.LEAD_CHAT_WEBHOOK_URL = undefined;
  cfg.OPS_ALERT_WEBHOOK_URL = undefined;
  const sent = await sendSignupNotice({ organization: o!.publicId });
  ok(
    "§K the notice posts to the team chat with the typed gateway",
    sent === "sent" && chat.length === 1 && !!chat[0]?.text?.includes("other gateway: Cashfree"),
    chat,
  );
  cfg.SUPPORT_CHAT_WEBHOOK_URL = undefined;
  ok(
    "§K with no team chat set the notice is skipped",
    (await sendSignupNotice({ organization: o!.publicId })) === "skipped" && chat.length === 1,
  );
  hook.close();
}

Object.assign(cfg, saved);
setMailer(null);
await clearPublicRateLimits();
await app.close();
await closeDb();
console.log(`\n${pass} passed, ${fail} failed`);
console.log(fail ? "❌ SANDBOX-SIGNUP: FAIL" : "✅ SANDBOX-SIGNUP: PASS");
process.exit(fail ? 1 : 0);
