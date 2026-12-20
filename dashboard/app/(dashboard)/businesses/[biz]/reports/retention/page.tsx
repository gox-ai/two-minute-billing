import Link from "next/link";
import { Download } from "lucide-react";
import { reportCrumbs } from "@/lib/report-crumbs";
import { listBusinesses, listProducts } from "@/lib/api";
import { listOfferedReasons } from "@/lib/api/reason-codes";
import { getWinbackReport } from "@/lib/api/winback-offers";
import {
  getCommentThemes,
  getRetentionActivity,
  getRetentionReport,
  type RetentionBy,
  type TestVerdict,
} from "@/lib/api/retention-report";
import { requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Grid, Stack } from "@/components/analytics/layout";
import { RecordCard, Row } from "@/components/patterns/record-page";
import { ZoneHeading, ZoneMeta } from "@/components/analytics/home/zone";
import { BarList, Headline } from "@/components/analytics/home/parts";
import { BucketBars } from "@/components/charts/bucket-bars";
import { ErrorState } from "@/components/states";
import { modelEmptyState } from "@/components/reports/model-empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ActionButton } from "@/components/action-button";
import { NavPendingProvider, PendingContent } from "@/components/navigation/nav-pending";
import { ReportFilters } from "@/components/reports/hosted/report-filters";
import {
  DEFAULT_HOSTED_RANGE,
  resolveHostedWindow,
  spanLabel,
} from "@/components/reports/hosted/window";
import {
  FunnelTable,
  HostedReportSkeleton,
  changeOf,
  count,
  rate,
} from "@/components/reports/hosted/parts";
import { CommentSearch } from "@/components/reports/retention/comment-search";
import { money } from "@/lib/format";
import { fmtAxisDate, fmtDate, fmtDateTime } from "@/lib/format-date";
import { groupCommentsAction } from "./actions";

export const dynamic = "force-dynamic";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const CATEGORY_LABELS: Record<string, string> = {
  pricing: "Price",
  competitor: "Left for another product",
  product: "Product",
  support: "Support",
  not_needed: "No longer needed",
  temporary: "Temporary",
  other: "Other",
};
const categoryLabel = (c: string | null) => CATEGORY_LABELS[c ?? "other"] ?? c ?? "Other";

const OFFER_NAMES: Record<string, string> = {
  discount: "Discount",
  pause: "Pause",
  downgrade: "Cheaper plan",
  contact: "Contact you",
};

const VARIANT_NAMES: Record<string, string> = {
  control: "Control",
  a: "Variant A",
  b: "Variant B",
};

const THEMES_UNAVAILABLE = {
  disabled:
    "The assistant is off for this organization. An owner can turn it on in Settings, Assistant.",
  unavailable: "No AI model is set up on this installation.",
  cap_reached: "This organization used all of this month's included assistant use.",
} as const;

/** The change in cancel rate against the control group, in percentage points. */
const pointsLabel = (liftBps: number | null) => {
  if (liftBps == null) return "—";
  const pts = -liftBps / 100;
  if (pts === 0) return "0.0 points";
  return `${pts > 0 ? "+" : "−"}${Math.abs(pts).toFixed(1)} points`;
};

const verdictLabel = (v: TestVerdict, min: number) =>
  v === "not_enough"
    ? `Not enough customers yet (${min} per group)`
    : v === "no_clear_difference"
      ? "No clear difference yet"
      : v === "fewer_cancels"
        ? "Fewer cancels"
        : "More cancels";

/**
 * The retention report: every cancel flow, what it showed, what customers did and what it
 * saved. The figures come from the same save definition as the Cancellation Saves metric.
 */
export default async function RetentionReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ biz: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission("reports:view", "ops");
  const [{ biz }, search] = await Promise.all([params, searchParams]);

  const empty = await modelEmptyState(biz, "subscriptions", "Retention report");
  if (empty) return empty;

  let businesses, products, offered;
  try {
    [businesses, products, offered] = await Promise.all([
      listBusinesses(),
      listProducts(biz).then(
        (r) => r.data,
        () => [],
      ),
      listOfferedReasons(biz, "subscription_cancellation").then(
        (r) => r.data,
        () => [],
      ),
    ]);
  } catch (e) {
    return (
      <>
        <PageHeader title="Retention report" />
        <ErrorState
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </>
    );
  }
  const business = businesses.data.find((b) => b.id === biz) ?? null;
  const tz = business?.timezone ?? null;
  const win = resolveHostedWindow(one(search.range) || DEFAULT_HOSTED_RANGE, tz);
  const compare = one(search.compare) !== "off";
  const plans = products
    .filter((p) => (p.kind ?? "plan") === "plan" && p.active)
    .map((p) => ({ id: p.id, name: p.name }));
  const plan = plans.some((p) => p.id === one(search.plan)) ? one(search.plan) : "";
  const byParam: RetentionBy | "" =
    one(search.by) === "customer" || one(search.by) === "staff"
      ? (one(search.by) as RetentionBy)
      : "";
  const ruleParam = /^[A-Za-z0-9_-]{1,100}$/.test(one(search.rule)) ? one(search.rule) : "";
  const categoryParam = /^[a-z_]{1,32}$/.test(one(search.category)) ? one(search.category) : "";
  const q = one(search.q).trim().slice(0, 100);

  let r;
  try {
    r = await getRetentionReport(biz, {
      start: win.start,
      end: win.end,
      compare,
      ...(plan ? { plan } : {}),
      ...(ruleParam ? { rule: ruleParam } : {}),
      ...(categoryParam ? { category: categoryParam } : {}),
      ...(byParam ? { by: byParam } : {}),
    });
  } catch (e) {
    return (
      <>
        <PageHeader
          title="Retention report"
          breadcrumbs={reportCrumbs(biz, business?.name, "Retention")}
        />
        <ErrorState
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </>
    );
  }

  // The page still renders when the comments or the groups fail to load.
  const [activity, themes, winback] = await Promise.all([
    getRetentionActivity(biz, {
      start: r.start,
      end: r.end,
      limit: 50,
      ...(q ? { q } : {}),
      ...(byParam ? { by: byParam } : {}),
    }).catch(() => null),
    getCommentThemes(biz, { start: r.start, end: r.end }).catch(() => null),
    getWinbackReport(biz, r.start, r.end).catch(() => null),
  ]);

  const ccy = r.currency;
  const t = r.totals;
  const p = r.previous;
  const versus = `vs ${spanLabel(r.previous_start, r.previous_end, tz)}`;
  const reasonLabels = new Map(offered.map((x) => [x.code, x.label]));
  const reasonLabel = (code: string | null) =>
    code == null ? "No reason given" : (reasonLabels.get(code) ?? code);
  const csvHref = `/businesses/${biz}/reports/retention/csv?${new URLSearchParams({
    start: r.start,
    end: r.end,
    ...(q ? { q } : {}),
    ...(byParam ? { by: byParam } : {}),
  })}`;
  const noOpenedNote = "Not available with a rule, category or By filter";
  const funnelSteps = r.funnel
    .filter((s) => s.count != null)
    .map((s) => ({ label: s.label, sessions: s.count as number }));
  const anyActor = r.by.some((x) => x.accepted > 0);

  return (
    <NavPendingProvider>
      <PageHeader
        title="Retention report"
        description="What the cancel flow showed, what customers chose and what it kept."
        breadcrumbs={reportCrumbs(biz, business?.name, "Retention")}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={`/businesses/${biz}/settings/retention`}>Retention rules</Link>
          </Button>
        }
      />
      <Stack>
        <ZoneHeading zone="performance">
          <ReportFilters
            range={win.rangeId}
            compare={compare}
            filters={[
              {
                param: "plan",
                ariaLabel: "Plan",
                value: plan,
                options: [
                  { value: "", label: "All plans" },
                  ...plans.map((x) => ({ value: x.id, label: x.name })),
                ],
              },
              {
                param: "rule",
                ariaLabel: "Rule",
                value: ruleParam,
                options: [
                  { value: "", label: "All rules" },
                  { value: "default", label: "Default offers" },
                  ...r.options.rules.map((x) => ({ value: x.id, label: x.name })),
                ],
              },
              {
                param: "category",
                ariaLabel: "Reason category",
                value: categoryParam,
                options: [
                  { value: "", label: "All reasons" },
                  ...r.options.categories.map((c) => ({ value: c, label: categoryLabel(c) })),
                ],
              },
              {
                param: "by",
                ariaLabel: "Taken by",
                value: byParam,
                options: [
                  { value: "", label: "Customers and staff" },
                  { value: "customer", label: "Customer" },
                  { value: "staff", label: "Staff" },
                ],
              },
            ]}
          />
          <ZoneMeta>{spanLabel(r.start, r.end, tz)}</ZoneMeta>
        </ZoneHeading>
        <PendingContent skeleton={<HostedReportSkeleton label="retention report" />}>
          <div className="flex flex-col gap-4">
            <Grid className="gap-4">
              <Headline
                span={4}
                label="Flows opened"
                value={t.opened == null ? "—" : count(t.opened)}
                note={t.opened == null ? noOpenedNote : "Customers who opened the cancel flow"}
                change={changeOf(t.opened, p?.opened, "up", versus)}
              />
              <Headline
                span={4}
                label="Save rate"
                value={rate(t.save_rate_bps)}
                note={`${count(t.saved)} saved of ${count(t.saved + t.lost)}`}
                change={changeOf(t.save_rate_bps, p?.save_rate_bps, "up", versus)}
              />
              <Headline
                span={4}
                label="Customers saved"
                value={count(t.customers_saved)}
                note={`Still subscribed ${r.hold_days} days after taking an offer`}
                change={changeOf(t.customers_saved, p?.customers_saved, "up", versus)}
              />
              <Headline
                span={4}
                label="Saved MRR"
                value={money(t.saved_mrr_minor, ccy)}
                note="MRR before the discount"
                change={changeOf(t.saved_mrr_minor, p?.saved_mrr_minor, "up", versus)}
              />
              <Headline
                span={4}
                label="Saved MRR after discounts"
                value={money(t.net_saved_mrr_minor, ccy)}
                note={`After ${money(t.discount_mrr_minor, ccy)} a month of discounts`}
                change={changeOf(t.net_saved_mrr_minor, p?.net_saved_mrr_minor, "up", versus)}
              />
              <Headline
                span={4}
                label="Cancellations"
                value={count(t.cancelled)}
                note="Through the cancel flow"
                change={changeOf(t.cancelled, p?.cancelled, "down", versus)}
              />
            </Grid>

            <Row span="6/6">
              <RecordCard
                title="Saved and cancelled each week"
                meta="Saved and cancelled, with the cancelled share · weeks start on Monday"
              >
                <BucketBars
                  labels={r.weeks.map((w) => fmtAxisDate(w.week, tz))}
                  values={r.weeks.map((w) => w.saved + w.cancelled)}
                  part={{ label: "Cancelled", values: r.weeks.map((w) => w.cancelled) }}
                  notes={r.weeks.map((w) => `Saved: ${count(w.saved)}`)}
                  seriesLabel="Saved and cancelled"
                  tone="brand"
                  kind="count"
                  height={220}
                  barMaxWidth={r.weeks.length <= 8 ? 32 : 18}
                  empty={
                    <p className="text-sm text-muted-foreground">
                      No offer taken and no cancellation in this period.
                    </p>
                  }
                />
              </RecordCard>
              <RecordCard
                title="From open to saved"
                meta="Customers"
                flush
                footer={
                  <span className="text-xs text-muted-foreground">
                    Saved: the customer took an offer and did not cancel in the {r.hold_days} days
                    after it.
                  </span>
                }
              >
                <FunnelTable unit="Customers" steps={funnelSteps} />
                <dl className="grid grid-cols-2 gap-3 border-t px-5 py-4 text-sm">
                  <div>
                    <dt className="text-muted-foreground">Left without a choice</dt>
                    <dd className="font-medium tabular-nums">
                      {t.left_without_choice == null ? "—" : count(t.left_without_choice)}
                    </dd>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {t.left_without_choice == null
                      ? noOpenedNote
                      : "Opened the flow and did not take an offer or cancel in 24 hours."}
                  </div>
                </dl>
              </RecordCard>
            </Row>

            <RecordCard
              title="Reasons"
              meta="Grouped by category"
              flush
              footer={
                <span className="text-xs text-muted-foreground">
                  Save rate: saved of saved and lost. A customer who cancels in the {r.hold_days}{" "}
                  days after taking an offer counts as lost.
                </span>
              }
            >
              <Table phone="stack">
                <TableHeader>
                  <TableRow>
                    <TableHead phone="title">Reason</TableHead>
                    <TableHead className="text-right">Started to cancel</TableHead>
                    <TableHead className="text-right">Took an offer</TableHead>
                    <TableHead className="text-right">Saved</TableHead>
                    <TableHead className="text-right">Cancelled</TableHead>
                    <TableHead className="text-right">Save rate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {r.categories.flatMap((c) => [
                    <TableRow key={`c-${c.category ?? "none"}`} className="bg-muted/40">
                      <TableCell className="font-medium">{categoryLabel(c.category)}</TableCell>
                      <TableCell className="text-right">{count(c.started)}</TableCell>
                      <TableCell className="text-right">{count(c.accepted)}</TableCell>
                      <TableCell className="text-right">{count(c.saved)}</TableCell>
                      <TableCell className="text-right">{count(c.cancelled)}</TableCell>
                      <TableCell className="text-right">{rate(c.save_rate_bps)}</TableCell>
                    </TableRow>,
                    ...r.reasons
                      .filter((x) => x.category === c.category)
                      .map((x) => (
                        <TableRow key={`r-${x.reason ?? "none"}`}>
                          <TableCell className="pl-8">{x.label ?? reasonLabel(x.reason)}</TableCell>
                          <TableCell className="text-right">{count(x.started)}</TableCell>
                          <TableCell className="text-right">{count(x.accepted)}</TableCell>
                          <TableCell className="text-right">{count(x.saved)}</TableCell>
                          <TableCell className="text-right">{count(x.cancelled)}</TableCell>
                          <TableCell className="text-right">{rate(x.save_rate_bps)}</TableCell>
                        </TableRow>
                      )),
                  ])}
                  {r.categories.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-muted-foreground">
                        No customer started to cancel in this period.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </RecordCard>

            <RecordCard
              title="Offers"
              meta="What the flow showed and what customers took"
              flush
              footer={
                r.offers_shown_tracked ? undefined : (
                  <span className="text-xs text-muted-foreground">
                    Shown counts start from this release.
                  </span>
                )
              }
            >
              <Table phone="stack">
                <TableHeader>
                  <TableRow>
                    <TableHead phone="title">Offer</TableHead>
                    <TableHead className="text-right">Shown</TableHead>
                    <TableHead className="text-right">Taken</TableHead>
                    <TableHead className="text-right">Take rate</TableHead>
                    <TableHead className="text-right">Saved</TableHead>
                    <TableHead className="text-right">Saved MRR</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {r.offers.map((o) => (
                    <TableRow key={o.offer}>
                      <TableCell>{OFFER_NAMES[o.offer] ?? o.offer}</TableCell>
                      <TableCell className="text-right">
                        {o.shown == null ? "—" : count(o.shown)}
                      </TableCell>
                      <TableCell className="text-right">{count(o.accepted)}</TableCell>
                      <TableCell className="text-right">{rate(o.take_rate_bps)}</TableCell>
                      <TableCell className="text-right">{count(o.saved)}</TableCell>
                      <TableCell className="text-right">{money(o.saved_mrr_minor, ccy)}</TableCell>
                    </TableRow>
                  ))}
                  {r.offers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-muted-foreground">
                        No offer shown or taken in this period.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </RecordCard>

            {winback && winback.shown > 0 ? (
              <RecordCard
                title="Win-back"
                meta={`${count(winback.claimed)} of ${count(winback.shown)} customers claimed an offer${
                  winback.mrr_won_back.length
                    ? ` · MRR won back ${winback.mrr_won_back
                        .map((m) => money(m.amount_minor, m.currency))
                        .join(", ")}`
                    : ""
                }`}
                flush
              >
                <Table phone="stack">
                  <TableHeader>
                    <TableRow>
                      <TableHead phone="title">Offer</TableHead>
                      <TableHead className="text-right">Shown</TableHead>
                      <TableHead className="text-right">By email</TableHead>
                      <TableHead className="text-right">Claimed</TableHead>
                      <TableHead className="text-right">Still subscribed</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {winback.by_offer.map((x) => (
                      <TableRow key={x.offer ?? x.name}>
                        <TableCell>{x.name}</TableCell>
                        <TableCell className="text-right">{count(x.shown)}</TableCell>
                        <TableCell className="text-right">{count(x.emailed)}</TableCell>
                        <TableCell className="text-right">{count(x.claimed)}</TableCell>
                        <TableCell className="text-right">{count(x.still_paying)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </RecordCard>
            ) : null}

            <RecordCard title="Rules" meta="The rule that set the offers for each customer" flush>
              <Table phone="stack">
                <TableHeader>
                  <TableRow>
                    <TableHead phone="title">Rule</TableHead>
                    <TableHead className="text-right">Saw offers</TableHead>
                    <TableHead className="text-right">Took an offer</TableHead>
                    <TableHead className="text-right">Saved</TableHead>
                    <TableHead className="text-right">Cancelled</TableHead>
                    <TableHead className="text-right">Save rate</TableHead>
                    <TableHead className="text-right">Saved MRR</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {r.rules.map((x) => (
                    <TableRow key={x.rule ?? "default"}>
                      <TableCell>{x.name ?? "Default offers"}</TableCell>
                      <TableCell className="text-right">{count(x.saw)}</TableCell>
                      <TableCell className="text-right">{count(x.accepted)}</TableCell>
                      <TableCell className="text-right">{count(x.saved)}</TableCell>
                      <TableCell className="text-right">{count(x.cancelled)}</TableCell>
                      <TableCell className="text-right">{rate(x.save_rate_bps)}</TableCell>
                      <TableCell className="text-right">{money(x.saved_mrr_minor, ccy)}</TableCell>
                    </TableRow>
                  ))}
                  {r.rules.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-muted-foreground">
                        No customer saw offers in this period.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </RecordCard>

            {r.tests.length > 0 ? (
              <RecordCard
                title="Rule tests"
                meta="Each customer always sees the same group. Control: no offers."
                flush
              >
                <Table phone="stack">
                  <TableHeader>
                    <TableRow>
                      <TableHead phone="title">Rule and group</TableHead>
                      <TableHead className="text-right">Saw offers</TableHead>
                      <TableHead className="text-right">Took an offer</TableHead>
                      <TableHead className="text-right">Cancelled</TableHead>
                      <TableHead className="text-right">Cancel rate</TableHead>
                      <TableHead className="text-right">Change in cancel rate</TableHead>
                      <TableHead>Result</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {r.tests.flatMap((x) =>
                      [{ ...x.control, lift_bps: null, verdict: null }, ...x.arms].map((a) => (
                        <TableRow key={`${x.rule ?? x.name}-${a.variant}`}>
                          <TableCell>
                            {x.name} · {VARIANT_NAMES[a.variant] ?? a.variant}
                          </TableCell>
                          <TableCell className="text-right">{count(a.saw)}</TableCell>
                          <TableCell className="text-right">{count(a.accepted)}</TableCell>
                          <TableCell className="text-right">{count(a.cancelled)}</TableCell>
                          <TableCell className="text-right">{rate(a.cancel_rate_bps)}</TableCell>
                          <TableCell className="text-right">{pointsLabel(a.lift_bps)}</TableCell>
                          <TableCell className="text-muted-foreground">
                            {a.verdict ? verdictLabel(a.verdict, x.min_per_group) : "Baseline"}
                          </TableCell>
                        </TableRow>
                      )),
                    )}
                  </TableBody>
                </Table>
              </RecordCard>
            ) : null}

            <Row span={r.competitors.length > 0 && anyActor ? "6/6" : "12"}>
              {r.competitors.length > 0 ? (
                <RecordCard title="Products customers left for" meta="Named in the cancel flow">
                  <BarList
                    share={false}
                    rows={r.competitors.map((c) => ({
                      key: c.competitor,
                      label: c.competitor,
                      total: c.cancelled,
                    }))}
                    format={count}
                  />
                </RecordCard>
              ) : null}
              {anyActor ? (
                <RecordCard title="Taken by customers and by staff" meta="Offers taken" flush>
                  <Table phone="stack">
                    <TableHeader>
                      <TableRow>
                        <TableHead phone="title">Taken by</TableHead>
                        <TableHead className="text-right">Took an offer</TableHead>
                        <TableHead className="text-right">Saved</TableHead>
                        <TableHead className="text-right">Saved MRR</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {r.by.map((x) => (
                        <TableRow key={x.by}>
                          <TableCell>{x.by === "staff" ? "Staff" : "Customer"}</TableCell>
                          <TableCell className="text-right">{count(x.accepted)}</TableCell>
                          <TableCell className="text-right">{count(x.saved)}</TableCell>
                          <TableCell className="text-right">
                            {money(x.saved_mrr_minor, ccy)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </RecordCard>
              ) : null}
            </Row>

            <RecordCard
              title="Comment groups"
              meta={
                themes?.run
                  ? `Grouped on ${fmtDate(themes.run.created_at, tz)} from ${count(themes.run.comment_count)} comments`
                  : undefined
              }
              actions={
                themes?.available && themes.comments_in_range > 0 ? (
                  <ActionButton
                    resultAction={groupCommentsAction}
                    fields={{ biz, start: r.start, end: r.end }}
                    label="Group comments"
                    size="sm"
                  />
                ) : null
              }
              footer={
                <span className="text-xs text-muted-foreground">
                  Groups every comment in the period, whatever the filters. It uses the
                  organization&apos;s assistant allowance. The {count(themes?.max_comments ?? 500)}{" "}
                  newest comments are grouped.
                </span>
              }
            >
              {themes == null ? (
                <p className="text-sm text-muted-foreground">
                  We could not load the comment groups. Reload the page.
                </p>
              ) : (
                <div className="flex flex-col gap-4">
                  {themes.run ? (
                    <ul className="flex flex-col gap-4">
                      {themes.run.themes.map((th) => (
                        <li key={th.title} className="flex flex-col gap-1">
                          <div className="flex items-baseline justify-between gap-3">
                            <h3 className="text-sm font-medium">{th.title}</h3>
                            <span className="text-xs text-muted-foreground tabular-nums">
                              {count(th.count)} {th.count === 1 ? "comment" : "comments"}
                            </span>
                          </div>
                          {th.summary ? <p className="text-sm">{th.summary}</p> : null}
                          {th.examples.slice(0, 3).map((ex) => (
                            <p key={ex} className="border-l-2 pl-3 text-sm text-muted-foreground">
                              {ex}
                            </p>
                          ))}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {themes.comments_in_range === 0
                        ? "No customer wrote a comment in this period."
                        : `${count(themes.comments_in_range)} ${themes.comments_in_range === 1 ? "comment is" : "comments are"} ready to group.`}
                    </p>
                  )}
                  {!themes.available && themes.unavailable_reason ? (
                    <p className="text-sm text-muted-foreground">
                      {THEMES_UNAVAILABLE[themes.unavailable_reason]}
                    </p>
                  ) : null}
                </div>
              )}
            </RecordCard>

            <RecordCard
              title="What customers wrote"
              meta="Offers taken and cancellations, newest first"
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  <CommentSearch value={q} />
                  {activity && activity.data.length > 0 ? (
                    <Button asChild variant="outline" size="sm">
                      <a href={csvHref} download data-document-link>
                        <Download className="size-4" aria-hidden />
                        Export
                      </a>
                    </Button>
                  ) : null}
                </div>
              }
              flush
              footer={
                <span className="text-xs text-muted-foreground">
                  Search looks in comments and in the products customers named. The By filter above
                  applies here. A Staff filter leaves out cancellations.
                  {activity?.has_more ? " Export the file to see every row." : ""}
                </span>
              }
            >
              {activity == null ? (
                <p className="px-5 py-4 text-sm text-muted-foreground">
                  We could not load the comments. Reload the page.
                </p>
              ) : (
                <Table phone="stack">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Time</TableHead>
                      <TableHead phone="title">Customer</TableHead>
                      <TableHead>Reason</TableHead>
                      <TableHead>Outcome</TableHead>
                      <TableHead>Comment</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activity.data.map((x) => (
                      <TableRow key={`${x.subscription}-${x.created_at}-${x.kind}`}>
                        <TableCell className="whitespace-nowrap">
                          {fmtDateTime(x.created_at, tz)}
                        </TableCell>
                        <TableCell>
                          <Link
                            href={`/businesses/${biz}/subscriptions/${x.subscription}`}
                            className="text-primary hover:underline"
                          >
                            {x.customer.name ?? x.customer.email ?? x.customer.id}
                          </Link>
                        </TableCell>
                        <TableCell>{reasonLabel(x.reason_code)}</TableCell>
                        <TableCell>
                          {x.outcome === "cancelled"
                            ? x.competitor
                              ? `Cancelled, left for ${x.competitor}`
                              : "Cancelled"
                            : `${OFFER_NAMES[x.offer ?? ""] ?? "Offer"}: ${
                                x.outcome === "saved"
                                  ? "saved"
                                  : x.outcome === "lost"
                                    ? "cancelled later"
                                    : "pending"
                              }`}
                        </TableCell>
                        <TableCell className="max-w-96 text-muted-foreground">
                          {x.comment ?? "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                    {activity.data.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-muted-foreground">
                          {q
                            ? "No comment matches this search in this period."
                            : "No customer took an offer or cancelled in this period."}
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </TableBody>
                </Table>
              )}
            </RecordCard>

            {r.missing_rates.length > 0 ? (
              <p className="text-xs text-muted-foreground">
                Amounts in {r.missing_rates.join(", ")} have no exchange rate to {ccy}, so the {ccy}{" "}
                figures above do not include them.
              </p>
            ) : null}
          </div>
        </PendingContent>
      </Stack>
    </NavPendingProvider>
  );
}
