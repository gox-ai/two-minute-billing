/**
 * verify:retention-report — Reports → Retention.
 *
 * Seeds cancel-flow events at fixed instants (hold long over) and checks every figure:
 * funnel, saves vs lost, saved MRR net of discounts, reasons by category, offers shown,
 * rules, the By filter, tests against the control group, competitors, weekly series, the
 * Reports-library figures, comment search, and comment themes on a mock model (no AI cost).
 */
export {};
process.env.ASSISTANT_ALLOWANCE_MODE = "record";
process.env.ASSISTANT_ORG_MONTHLY_TOKENS = "10000000";

const { randomBytes } = await import("node:crypto");
const { MockLanguageModelV3 } = await import("ai/test");
const { and, eq, sql } = await import("drizzle-orm");
const { buildApp } = await import("@/index");
const { withTenant, closeDb } = await import("@/platform/db");
const { signup } = await import("@/modules/auth/service");
const { createBusiness, createApiKey } = await import("@/modules/tenancy/service");
const { createProduct, createPrice } = await import("@/modules/catalog/service");
const { setLlmForTests } = await import("@/modules/assistant/llm");
const { setMemberLimitsForTests } = await import("@/modules/assistant/service");
const { resolveReport } = await import("@/modules/metrics/reports/resolve");
const { compareToControl, MIN_ARM_SIZE } = await import("@/modules/retention/report");
const { pinMfaMandateOff } = await import("./lib/mfa-policy");
const { clearPublicRateLimits } = await import("./lib/rate-limit-reset");
const { customers, retentionEvents, retentionRules, reasonCodes, assistantUsage } =
  await import("@db/schema");

pinMfaMandateOff();
setMemberLimitsForTests({ burst: 1000, daily: 1000 });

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

// A mock model: groups comments 1–2 as pricing and 3 as missing features; counts the calls.
let modelCalls = 0;
const model = new MockLanguageModelV3({
  provider: "mock",
  modelId: "mock-model",
  doGenerate: async () => {
    modelCalls++;
    return {
      content: [
        {
          type: "text",
          text: '```json\n{"themes":[{"title":"Price too high","summary":"Customers find it costly.","comments":[1,2,2,99]},{"title":"Missing features","summary":"A feature is missing.","comments":[3]}]}\n```',
        },
      ],
      finishReason: { unified: "stop", raw: undefined },
      usage: {
        inputTokens: { total: 200, noCache: 200, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 40, text: 40, reasoning: 0 },
      },
      warnings: [],
    } as never;
  },
});
setLlmForTests((billedTo) => ({ model, provider: "openai", modelId: "mock-model", billedTo }));

const app = await buildApp({ logger: false });
await clearPublicRateLimits();
const body = (r: { body: string }) => (r.body ? JSON.parse(r.body) : null);
const uniq = randomBytes(4).toString("hex");

const owner = await signup({
  email: `retention-report-${uniq}@example.com`,
  password: "Heron-Lattice-50217",
  organizationName: `Retention Report ${uniq}`,
});
const orgId = owner.user.organizationId;
const cookie = `tmb_session=${owner.token}`;
const { secret } = await createApiKey(orgId, "test");
const biz = await createBusiness({
  organizationId: orgId,
  name: `Retention Report Biz ${uniq}`,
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

const api = (
  method: "GET" | "POST",
  path: string,
  payload?: object,
  auth: "key" | "member" = "key",
) =>
  app.inject({
    method,
    url: `/v1/businesses/${biz.publicId}${path}`,
    headers: {
      ...(auth === "key" ? { authorization: `Bearer ${secret}` } : { cookie }),
      ...(method !== "GET" ? { "idempotency-key": crypto.randomUUID() } : {}),
    },
    ...(payload ? { payload } : {}),
  });

// Subscriptions through checkout (real rows for the foreign keys).
const buyer = async (email: string) => {
  const mint = body(await api("POST", "/checkout_sessions", { price: team.publicId })) as {
    token: string;
  };
  const as = (path: string, payload: object) =>
    app.inject({
      method: "POST",
      url: path,
      headers: { authorization: `Bearer ${mint.token}`, "idempotency-key": crypto.randomUUID() },
      payload,
    });
  await as("/checkout/v1/customer", {
    email,
    address: {
      line1: "1 Market St",
      city: "San Francisco",
      state_code: "CA",
      postal_code: "94105",
      country: "US",
      first_name: "Sam",
      last_name: "Rivera",
    },
  });
  const done = body(await as("/checkout/v1/complete", { token: "tok_4242" })) as {
    subscription_id: string;
    customer_id: string;
  };
  const [cus] = await withTenant(orgId, (tx) =>
    tx.select().from(customers).where(eq(customers.publicId, done.customer_id)),
  );
  const [sub] = (await withTenant(orgId, (tx) =>
    tx.execute(
      sql`select id::text as id from subscriptions where public_id = ${done.subscription_id}`,
    ),
  )) as unknown as Array<{ id: string }>;
  return { customerId: cus!.id, subId: sub!.id };
};
const subs = [] as Array<{ customerId: string; subId: string }>;
for (let i = 0; i < 7; i++) subs.push(await buyer(`rr-${uniq}-${i}@example.com`));
ok("seed subscriptions", subs.length === 7 && subs.every((s) => !!s.subId));

// A rule, and reason codes with categories.
const [rule] = await withTenant(orgId, (tx) =>
  tx
    .insert(retentionRules)
    .values({
      publicId: `rrl_${uniq}0001`,
      organizationId: orgId,
      businessId: biz.id,
      name: "Price objection",
      offers: { discount: { coupon: "STAY30" } },
    })
    .returning(),
);
const reasonsSeed = [
  ["too_expensive", "Too expensive", "pricing"],
  ["switched_competitor", "Switched to another product", "competitor"],
  ["missing_features", "Missing features", "product"],
] as const;
await withTenant(orgId, async (tx) => {
  // Defaults may exist already; set categories on ours.
  for (const [code, label, category] of reasonsSeed) {
    const updated = await tx
      .update(reasonCodes)
      .set({ category })
      .where(
        and(
          eq(reasonCodes.businessId, biz.id),
          eq(reasonCodes.appliesTo, "subscription_cancellation"),
          eq(reasonCodes.code, code),
        ),
      )
      .returning();
    if (updated.length === 0)
      await tx.insert(reasonCodes).values({
        publicId: `rsn_${uniq}${code.slice(0, 4)}`,
        organizationId: orgId,
        businessId: biz.id,
        appliesTo: "subscription_cancellation",
        code,
        label,
        category,
      });
  }
});

// September 2026, UTC. Week of Sep 7 (Mon) and week of Sep 14.
const at = (d: string) => new Date(`2026-09-${d}Z`);
type Ev = Partial<typeof retentionEvents.$inferInsert> & { s: number; kind: string; at: Date };
const evs: Ev[] = [
  // s0: opened, pricing, saw discount, took it (customer) → saved. MRR 4900, discount 1470.
  { s: 0, kind: "flow_started", at: at("08T10:00:00") },
  {
    s: 0,
    kind: "offers_viewed",
    at: at("08T10:01:00"),
    reasonCode: "too_expensive",
    offersShown: true,
    ruleId: rule!.id,
    offers: ["discount"],
    variant: "a",
  },
  {
    s: 0,
    kind: "offer_accepted",
    at: at("08T10:02:00"),
    reasonCode: "too_expensive",
    offer: "discount",
    ruleId: rule!.id,
    mrrMinor: 4900,
    discountMrrMinor: 1470,
    currency: "USD",
    variant: "a",
    comment: "Price is too high for us",
  },
  // s1: opened, pricing, saw discount, took it, cancelled 5 days later → lost.
  { s: 1, kind: "flow_started", at: at("09T10:00:00") },
  {
    s: 1,
    kind: "offers_viewed",
    at: at("09T10:01:00"),
    reasonCode: "too_expensive",
    offersShown: true,
    ruleId: rule!.id,
    offers: ["discount"],
    variant: "a",
  },
  {
    s: 1,
    kind: "offer_accepted",
    at: at("09T10:02:00"),
    reasonCode: "too_expensive",
    offer: "discount",
    ruleId: rule!.id,
    mrrMinor: 4900,
    discountMrrMinor: 1470,
    currency: "USD",
    variant: "a",
  },
  {
    s: 1,
    kind: "cancelled",
    at: at("14T10:00:00"),
    reasonCode: "too_expensive",
    offersShown: true,
    ruleId: rule!.id,
    mrrMinor: 4900,
    currency: "USD",
    comment: "Still too expensive",
  },
  // s2: opened, competitor, default offers (pause) shown, cancelled (named a competitor).
  { s: 2, kind: "flow_started", at: at("15T09:00:00") },
  {
    s: 2,
    kind: "offers_viewed",
    at: at("15T09:01:00"),
    reasonCode: "switched_competitor",
    offersShown: true,
    offers: ["pause"],
  },
  {
    s: 2,
    kind: "cancelled",
    at: at("15T09:02:00"),
    reasonCode: "switched_competitor",
    offersShown: true,
    mrrMinor: 4900,
    currency: "USD",
    competitor: "Ledgerly",
    comment: "Moved to Ledgerly for reporting",
  },
  // s3: opened and left without a choice.
  { s: 3, kind: "flow_started", at: at("16T09:00:00") },
  // s4: staff took a pause offer for the customer (default offers) → saved. MRR 4900.
  {
    s: 4,
    kind: "offer_accepted",
    at: at("16T11:00:00"),
    reasonCode: "missing_features",
    offer: "pause",
    mrrMinor: 4900,
    currency: "USD",
    actor: "staff",
    comment: "Needs the export feature",
  },
  // s5: control arm of the rule: saw no offers, cancelled.
  { s: 5, kind: "flow_started", at: at("17T09:00:00") },
  {
    s: 5,
    kind: "offers_viewed",
    at: at("17T09:01:00"),
    reasonCode: "too_expensive",
    offersShown: false,
    ruleId: rule!.id,
    offers: [],
    variant: "control",
  },
  {
    s: 5,
    kind: "cancelled",
    at: at("17T09:02:00"),
    reasonCode: "too_expensive",
    offersShown: false,
    ruleId: rule!.id,
    mrrMinor: 4900,
    currency: "USD",
    variant: "control",
  },
  // s6: outside the window (October) — must not count.
  {
    s: 6,
    kind: "offer_accepted",
    at: new Date("2026-10-05T10:00:00Z"),
    reasonCode: "too_expensive",
    offer: "discount",
    mrrMinor: 4900,
    currency: "USD",
  },
];
await withTenant(orgId, (tx) =>
  tx.insert(retentionEvents).values(
    evs.map(({ s, at: createdAt, ...rest }) => ({
      organizationId: orgId,
      businessId: biz.id,
      customerId: subs[s]!.customerId,
      subscriptionId: subs[s]!.subId,
      createdAt,
      ...rest,
    })),
  ),
);

const now = new Date("2026-12-01T00:00:00Z");
const report = async (qs = "") => {
  const r = await api("GET", `/retention_report?start=2026-09-01&end=2026-09-30${qs}`);
  ok(`report ${qs || "(all)"} → 200`, r.statusCode === 200, r.body.slice(0, 200));
  return body(r);
};

const all = await report("&compare=true");
const t = all.totals;
ok("object + window", all.object === "retention_report" && all.hold_days === 30);
ok("opened = 5 flows", t.opened === 5, t);
ok("gave a reason = 5 subscriptions (s3 left first)", t.gave_reason === 5, t);
ok("saw offers = 4 (control saw none)", t.saw_offers === 4, t);
ok("accepted = 3 (October left out)", t.accepted === 3, t);
ok("saved = 2 (s1 revoked by its cancel)", t.saved === 2 && t.customers_saved === 2, t);
ok("lost = 2 (s1 revoke + s2 after offers)", t.lost === 2, t);
ok("cancelled = 3", t.cancelled === 3, t);
ok("left without a choice = 1 (s3)", t.left_without_choice === 1, t);
ok("save rate 50%", t.save_rate_bps === 5000, t);
ok(
  "saved MRR 9800, discount 1470, net 8330",
  t.saved_mrr_minor === 9800 && t.discount_mrr_minor === 1470 && t.net_saved_mrr_minor === 8330,
  t,
);
ok(
  "compare: previous window has nothing",
  all.previous && all.previous.saved === 0 && all.previous.opened === 0,
  all.previous,
);
ok(
  "funnel never rises past opened→gave_reason gap is ok; saved step = 2",
  all.funnel.at(-1).count === 2 && all.funnel[0].count === 5,
  all.funnel,
);

// The library's 12 months include the October save: 3 saved, 2 lost.
const libRate = await resolveReport(orgId, biz.id, "cancellation_saves", { range: "12m", now });
const sepOct = body(await api("GET", "/retention_report?start=2026-09-01&end=2026-10-31"));
ok(
  "save rate matches the Reports library figure",
  libRate.headline === 6000 && sepOct.totals.save_rate_bps === libRate.headline,
  { lib: libRate.headline, report: sepOct.totals.save_rate_bps },
);

const cat = (c: string) => all.categories.find((x: { category: string }) => x.category === c);
ok(
  "pricing: 1 saved, 1 lost (control saw no offers, so not lost)",
  cat("pricing")?.saved === 1 && cat("pricing")?.save_rate_bps === 5000,
  cat("pricing"),
);
ok(
  "competitor: 0% saved",
  cat("competitor")?.saved === 0 && cat("competitor")?.save_rate_bps === 0,
  cat("competitor"),
);
ok(
  "product: staff save 100%",
  cat("product")?.saved === 1 && cat("product")?.save_rate_bps === 10000,
  cat("product"),
);
ok(
  "reasons carry labels",
  all.reasons.some((r: { label: string }) => r.label === "Too expensive"),
  all.reasons,
);

const offer = (k: string) => all.offers.find((o: { offer: string }) => o.offer === k);
ok("offers shown tracked", all.offers_shown_tracked === true);
ok(
  "discount shown 2, taken 2, take rate 100%, saved 1",
  offer("discount")?.shown === 2 &&
    offer("discount")?.accepted === 2 &&
    offer("discount")?.take_rate_bps === 10000 &&
    offer("discount")?.saved === 1,
  offer("discount"),
);
ok(
  "pause shown 1, taken 1 (staff), saved 1",
  offer("pause")?.shown === 1 && offer("pause")?.accepted === 1 && offer("pause")?.saved === 1,
  offer("pause"),
);

const ruleRow = all.rules.find((r: { rule: string | null }) => r.rule === rule!.publicId);
const defRow = all.rules.find((r: { rule: string | null }) => r.rule === null);
ok(
  "rule row: saw 3, accepted 2, saved 1",
  ruleRow?.saw === 3 && ruleRow?.accepted === 2 && ruleRow?.saved === 1,
  ruleRow,
);
ok("default offers row: saved 1 (staff)", defRow?.saved === 1 && defRow?.name === null, defRow);

ok(
  "competitor named",
  all.competitors.length === 1 && all.competitors[0].competitor === "Ledgerly",
  all.competitors,
);
const by = (k: string) => all.by.find((b: { by: string }) => b.by === k);
ok(
  "by: customer accepted 2 saved 1; staff accepted 1 saved 1",
  by("customer")?.accepted === 2 &&
    by("customer")?.saved === 1 &&
    by("staff")?.accepted === 1 &&
    by("staff")?.saved === 1,
  all.by,
);

const test = all.tests.find((x: { rule: string }) => x.rule === rule!.publicId);
ok(
  "test: control saw 1 cancelled 1; arm a saw 2",
  test?.control.saw === 1 && test?.control.cancelled === 1 && test?.arms[0].saw === 2,
  test,
);
ok(
  "test: small groups → not enough customers yet",
  test?.arms[0].verdict === "not_enough" && test?.min_per_group === MIN_ARM_SIZE,
  test?.arms,
);

const wk = (w: string) => all.weeks.find((x: { week: string }) => x.week === w);
ok(
  "weeks start Monday",
  all.weeks[0].week === "2026-08-31" && !!wk("2026-09-07"),
  all.weeks.map((w: { week: string }) => w.week),
);
ok(
  "week of Sep 7: accepted 2, saved 1, saved MRR 4900",
  wk("2026-09-07")?.accepted === 2 &&
    wk("2026-09-07")?.saved === 1 &&
    wk("2026-09-07")?.saved_mrr_minor === 4900,
  wk("2026-09-07"),
);
ok(
  "week of Sep 14: cancelled 3, saved 1 (staff)",
  wk("2026-09-14")?.cancelled === 3 && wk("2026-09-14")?.saved === 1,
  wk("2026-09-14"),
);

// Filters.
const staff = await report("&by=staff");
ok(
  "by=staff: saved 1, opened not available",
  staff.totals.saved === 1 &&
    staff.totals.opened === null &&
    staff.totals.left_without_choice === null,
  staff.totals,
);
const cust = await report("&by=customer");
ok("by=customer: saved 1, lost 2", cust.totals.saved === 1 && cust.totals.lost === 2, cust.totals);
const byRule = await report(`&rule=${rule!.publicId}`);
ok(
  "rule filter: accepted 2, saved 1, cancelled 2",
  byRule.totals.accepted === 2 && byRule.totals.saved === 1 && byRule.totals.cancelled === 2,
  byRule.totals,
);
const byDefault = await report("&rule=default");
ok(
  "rule=default: saved 1, cancelled 1",
  byDefault.totals.saved === 1 && byDefault.totals.cancelled === 1,
  byDefault.totals,
);
const byCat = await report("&category=competitor");
ok(
  "category=competitor: cancelled 1, saved 0",
  byCat.totals.cancelled === 1 && byCat.totals.saved === 0,
  byCat.totals,
);
const badRule = await api("GET", "/retention_report?start=2026-09-01&end=2026-09-30&rule=rrl_nope");
ok("unknown rule → 400", badRule.statusCode === 400);
const badCat = await api(
  "GET",
  "/retention_report?start=2026-09-01&end=2026-09-30&category=weather",
);
ok("unknown category → 400", badCat.statusCode === 400);
const badWin = await api("GET", "/retention_report?start=2026-09-30&end=2026-09-01");
ok("start after end → 400", badWin.statusCode === 400);

// Pure test maths.
const big = compareToControl({ saw: 100, cancelled: 30 }, { saw: 100, cancelled: 60 });
ok(
  "100 vs 100, 30% vs 60% cancel → fewer cancels, lift 3000 bps",
  big.verdict === "fewer_cancels" && big.lift_bps === 3000,
  big,
);
const flat = compareToControl({ saw: 40, cancelled: 20 }, { saw: 40, cancelled: 22 });
ok("close rates → no clear difference", flat.verdict === "no_clear_difference", flat);
const worse = compareToControl({ saw: 200, cancelled: 120 }, { saw: 200, cancelled: 80 });
ok(
  "arm cancels more → more cancels, negative lift",
  worse.verdict === "more_cancels" && worse.lift_bps === -2000,
  worse,
);
const tiny = compareToControl({ saw: 29, cancelled: 0 }, { saw: 100, cancelled: 90 });
ok("29 in a group → not enough even with a big gap", tiny.verdict === "not_enough", tiny);

// Reports library.
const saved = await resolveReport(orgId, biz.id, "retention_saved_mrr", { range: "12m", now });
const net = await resolveReport(orgId, biz.id, "retention_net_saved_mrr", { range: "12m", now });
const opened = await resolveReport(orgId, biz.id, "retention_flows_opened", { range: "12m", now });
ok(
  "library saved MRR = report (+ October save, 12 months)",
  saved.headline === 9800 + 4900,
  saved.headline,
);
ok("library net saved MRR", net.headline === 8330 + 4900, net.headline);
ok("library flows opened = 5", opened.headline === 5, opened.headline);

// Comment search + By on the activity list.
const act = async (qs: string) =>
  body(await api("GET", `/retention_events?start=2026-09-01&end=2026-09-30${qs}`));
const exp = await act("&q=expensive");
ok(
  "search 'expensive' finds the cancel comment only",
  exp.data.length === 1 && exp.data[0].comment === "Still too expensive",
  exp.data,
);
const price = await act("&q=PRICE");
ok(
  "search is case-insensitive",
  price.data.length === 1 && price.data[0].kind === "offer_accepted",
  price.data,
);
const comp = await act("&q=ledgerly");
ok(
  "search matches the competitor too",
  comp.data.length === 1 && comp.data[0].competitor === "Ledgerly",
  comp.data,
);
const pct = await act("&q=%25");
ok("a % is a literal, not a wildcard", pct.data.length === 0, pct.data);
const staffAct = await act("&by=staff");
ok(
  "by=staff lists the staff save with by=staff",
  staffAct.data.length === 1 && staffAct.data[0].by === "staff",
  staffAct.data,
);

// Comment themes (mock model).
const themesGet = async () =>
  body(
    await api(
      "GET",
      "/retention_comment_themes?start=2026-09-01&end=2026-09-30",
      undefined,
      "member",
    ),
  );
const before = await themesGet();
ok(
  "themes: nothing run yet, available, 5 comments, no model call",
  before.run === null &&
    before.available === true &&
    before.comments_in_range === 4 &&
    modelCalls === 0,
  { before, modelCalls },
);
const keyRun = await api("POST", "/retention_comment_themes", {
  start: "2026-09-01",
  end: "2026-09-30",
});
ok(
  "themes by API key → refused (dashboard sign-in only)",
  keyRun.statusCode === 403 && modelCalls === 0,
  keyRun.body,
);
const run = await api(
  "POST",
  "/retention_comment_themes",
  { start: "2026-09-01", end: "2026-09-30" },
  "member",
);
const ran = body(run);
ok(
  "themes run → 200, one model call",
  run.statusCode === 200 && modelCalls === 1,
  run.body.slice(0, 300),
);
ok(
  "themes: duplicates and out-of-range numbers dropped",
  ran.run?.themes?.[0]?.count === 2 && ran.run?.themes?.[1]?.count === 1,
  ran.run?.themes,
);
ok(
  "themes: examples are the customers' words",
  ran.run?.themes?.[0]?.examples?.length === 2,
  ran.run?.themes?.[0],
);
const usage = await withTenant(orgId, (tx) =>
  tx.select().from(assistantUsage).where(eq(assistantUsage.organizationId, orgId)),
);
ok(
  "themes: usage recorded on the assistant allowance",
  usage.length === 1 && usage[0]!.inputTokens === 200 && usage[0]!.outputTokens === 40,
  usage,
);
const again = await api(
  "POST",
  "/retention_comment_themes",
  { start: "2026-09-01", end: "2026-09-30" },
  "member",
);
ok(
  "themes: a second run within 10 minutes → 429, no model call",
  again.statusCode === 429 && body(again)?.error?.code === "too_soon" && modelCalls === 1,
  again.body,
);
const cached = await themesGet();
ok(
  "themes: GET shows the cached run",
  cached.run?.comment_count === 4 && cached.run?.themes?.length === 2 && modelCalls === 1,
  cached.run,
);
const other = body(
  await api(
    "GET",
    "/retention_comment_themes?start=2026-08-01&end=2026-08-31",
    undefined,
    "member",
  ),
);
ok(
  "themes: another range has no run, no comments",
  other.run === null && other.comments_in_range === 0,
  other,
);

// Tenant scope: another organization sees nothing of this business.
const outsider = await signup({
  email: `retention-outsider-${uniq}@example.com`,
  password: "Heron-Lattice-50217",
  organizationName: `Outsider ${uniq}`,
});
const { secret: outsiderKey } = await createApiKey(outsider.user.organizationId, "test");
const peek = await app.inject({
  method: "GET",
  url: `/v1/businesses/${biz.publicId}/retention_report?start=2026-09-01&end=2026-09-30`,
  headers: { authorization: `Bearer ${outsiderKey}` },
});
ok("another organization → 404", peek.statusCode === 404, peek.statusCode);

setLlmForTests(null);
await app.close();
await closeDb();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
