/**
 * The words of the daily and weekly summary: bell row, push, email and Google Chat card.
 * Pure. In-app text, so ASD-STE100.
 */
import {
  greet,
  renderOperatorEmail,
  type LayoutFact,
  type LayoutSection,
} from "@/modules/emails/templates";
import { kindDef, type NotificationKind } from "./catalogue";
import { chatFactWidgets, shortMoney } from "./text";
import type { DigestParts, Money, NeedsAction, Period } from "./digest";

export interface SummaryItem {
  kind: NotificationKind;
  title: string;
  body: string;
  url: string | null;
  amountMinor: number | null;
  currency: string | null;
}

/** One business in a member's summary: the built parts, their summary items, the page. */
export interface MemberPart {
  parts: DigestParts;
  items: SummaryItem[];
  url: string;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const moneyText = (totals: Record<string, number>) =>
  Object.entries(totals)
    .filter(([, v]) => v !== 0)
    .map(([c, v]) => shortMoney(v, c))
    .join(" and ");

const signed = (totals: Record<string, number>) =>
  Object.entries(totals)
    .filter(([, v]) => v !== 0)
    .map(([c, v]) => `${v > 0 ? "+" : "−"}${shortMoney(Math.abs(v), c)}`)
    .join(" and ");

/** "15 Nov" from a local date. */
const dayText = (
  day: string,
  opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" },
) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...opts }).format(
    new Date(`${day}T12:00:00Z`),
  );

const lastDay = (p: DigestParts) => {
  const [y, m, d] = p.end.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
};

export function periodTitle(period: Period, parts: DigestParts): string {
  return period === "daily"
    ? `Daily summary for ${dayText(parts.start)}`
    : `Weekly summary for ${dayText(parts.start, { day: "numeric" })} to ${dayText(lastDay(parts))}`;
}

/** "▲ 8%" against the previous period, for one currency; "▲ 3" for counts. */
function moneyDelta(cur: Money, prev: Money): string {
  const cs = Object.keys(cur.totals);
  if (cs.length !== 1) return "";
  const c = cs[0]!;
  const a = cur.totals[c] ?? 0;
  const b = prev.totals[c] ?? 0;
  if (b <= 0 || a === b) return "";
  const pct = Math.round(((a - b) / b) * 100);
  return pct === 0 ? "" : ` ${pct > 0 ? "▲" : "▼"} ${Math.abs(pct)}%`;
}
const countDelta = (a: number, b: number) =>
  a === b ? "" : ` ${a > b ? "▲" : "▼"} ${Math.abs(a - b)}`;

function needsText(n: NeedsAction): string {
  const amt = moneyText(n.totals);
  const tail = amt ? ` · ${amt}` : "";
  switch (n.kind) {
    case "payment_needs_attention":
      return `${plural(n.count, "payment", "payments")} with no result from the gateway${tail}`;
    case "dispute_evidence_due":
      return `${plural(n.count, "dispute", "disputes")} with evidence due in 7 days${tail}`;
    case "retries_exhausted":
      return `${plural(n.count, "invoice", "invoices")} unpaid after all retries`;
    case "gateway_attention":
      return `${plural(n.count, "payment", "payments")} refused because of your gateway account`;
    case "webhook_failing":
      return `${plural(n.count, "webhook endpoint", "webhook endpoints")} failing`;
    default:
      return `${kindDef(n.kind).label}: ${n.count}${tail}`;
  }
}

const reasonText = (code: string) => {
  const s = code.replace(/[_-]+/g, " ").trim().toLowerCase();
  return code === "other" ? "other reasons" : s;
};

/** Key and value rows for part 2. */
function figureRows(p: DigestParts): Array<[string, string]> {
  const f = p.figures;
  const rows: Array<[string, string]> = [];
  const m = (x: Money) => [String(x.count), moneyText(x.totals)].filter(Boolean).join(" · ");
  if (f.collected.count || f.collected.previous.count)
    rows.push(["Collected", `${m(f.collected)}${moneyDelta(f.collected, f.collected.previous)}`]);
  if (f.failed.count || f.failed.previous.count)
    rows.push(["Failed", `${m(f.failed)}${countDelta(f.failed.count, f.failed.previous.count)}`]);
  if (f.recovered?.count) {
    const pct = f.failed.count
      ? ` · ${Math.round((f.recovered.count / f.failed.count) * 100)}% of failed`
      : "";
    rows.push(["Recovered by retries", `${m(f.recovered)}${pct}`]);
  }
  if (f.refunded.count) rows.push(["Refunded", m(f.refunded)]);
  if (f.new_subscriptions.count || f.new_subscriptions.previous)
    rows.push([
      "New subscriptions",
      `${f.new_subscriptions.count}${countDelta(f.new_subscriptions.count, f.new_subscriptions.previous)}`,
    ]);
  if (f.cancelled.count) {
    const why = Object.entries(f.cancelled.reasons)
      .sort((a, b) => b[1] - a[1])
      .map(([c, n]) => `${n} ${reasonText(c)}`)
      .join(", ");
    rows.push(["Cancelled", why ? `${f.cancelled.count} · ${why}` : String(f.cancelled.count)]);
  }
  if (f.mrr.start && f.mrr.end && (moneyText(f.mrr.start) || moneyText(f.mrr.end)))
    rows.push(["MRR", `${moneyText(f.mrr.start) || "0"} → ${moneyText(f.mrr.end) || "0"}`]);
  const change = signed(f.mrr.change);
  if (change) rows.push(["MRR change", change]);
  if (p.period === "weekly")
    for (const [reason, totals] of Object.entries(f.mrr.by_reason)) {
      const v = signed(totals);
      if (v) rows.push([`MRR ${reason}`, v]);
    }
  return rows;
}

function comingRows(p: DigestParts): Array<[string, string]> {
  const c = p.coming_up;
  const rows: Array<[string, string]> = [];
  if (c.renewals) rows.push(["Renewals in 7 days", String(c.renewals)]);
  if (c.trials_ending) rows.push(["Trials that end", String(c.trials_ending)]);
  if (c.invoices_due.count)
    rows.push([
      "Invoices that fall due",
      [String(c.invoices_due.count), moneyText(c.invoices_due.totals)].filter(Boolean).join(" · "),
    ]);
  if (c.cards_expiring)
    rows.push(["Cards that expire this month or next", String(c.cards_expiring)]);
  return rows;
}

/** Part 3: per kind, the count and the 5 largest. */
function itemGroups(items: SummaryItem[]) {
  const byKind = new Map<NotificationKind, SummaryItem[]>();
  for (const i of items) byKind.set(i.kind, [...(byKind.get(i.kind) ?? []), i]);
  return [...byKind.entries()].map(([kind, list]) => {
    const top = [...list].sort((a, b) => (b.amountMinor ?? 0) - (a.amountMinor ?? 0)).slice(0, 5);
    return {
      kind,
      label: kindDef(kind)?.label ?? kind,
      count: list.length,
      top,
      more: list.length - top.length,
    };
  });
}

/** "Lumenfold Studio: ₹6,84,210 collected, 14 failed." */
function shortLine(p: DigestParts, named: boolean): string | null {
  const f = p.figures;
  const bits: string[] = [];
  const got = moneyText(f.collected.totals);
  if (got) bits.push(`${got} collected`);
  if (f.failed.count) bits.push(`${f.failed.count} failed`);
  if (!bits.length && f.new_subscriptions.count)
    bits.push(plural(f.new_subscriptions.count, "new subscription", "new subscriptions"));
  if (!bits.length) return null;
  return `${named ? `${p.business.name}: ` : ""}${bits.join(", ")}.`;
}

/** The Failed figure is red when something failed. */
const asFacts = (rows: Array<[string, string]>, failed: number): LayoutFact[] =>
  rows.map(([k, v]) => (k === "Failed" && failed > 0 ? [k, v, "alert"] : [k, v]));

/** Parts 1, 2 and 4 (and 3 when given) of one business, as a layout section. */
function businessSection(
  p: DigestParts,
  items: SummaryItem[] | null,
  named: boolean,
): LayoutSection {
  const lists: NonNullable<LayoutSection["lists"]> = [];
  const needs = p.needs_action.reduce((s, n) => s + n.count, 0);
  if (needs) lists.push({ title: `Needs action · ${needs}`, items: p.needs_action.map(needsText) });
  const figs = figureRows(p);
  for (const g of items ? itemGroups(items) : [])
    lists.push({
      title: `${g.label} · ${g.count}`,
      items: g.top.map((i) => `${i.title} · ${i.body}`),
      more: g.more,
    });
  const coming = comingRows(p);
  if (coming.length)
    lists.push({ title: "Coming up in 7 days", items: coming.map(([k, v]) => `${k}: ${v}`) });
  if (!figs.length && !needs && !coming.length && !items?.length)
    lists.push({ items: ["No activity."] });
  return {
    ...(named ? { heading: p.business.name } : {}),
    facts: asFacts(figs, p.figures.failed.count),
    lists,
  };
}

export function renderMemberSummary(
  list: MemberPart[],
  o: {
    period: Period;
    baseUrl: string | null;
    timezone: string;
    now: Date;
    recipientName?: string | null;
  },
) {
  const first = list[0]!.parts;
  const title = periodTitle(o.period, first);
  const named = list.length > 1;
  const needs = list.reduce((s, p) => s + p.parts.needs_action.reduce((t, n) => t + n.count, 0), 0);
  const lines = list.map((p) => shortLine(p.parts, named)).filter((x): x is string => !!x);
  const body = lines.length ? lines.join(" ") : needs ? "Some items need action." : "No activity.";
  const label = o.period === "daily" ? "Daily summary" : "Weekly summary";
  const pushTitle = needs ? `${label} · ${needs} need action` : label;
  const abs = (p: string) => (o.baseUrl ? `${o.baseUrl}${p}` : null);

  const intro =
    o.period === "daily"
      ? `For ${dayText(first.start, { weekday: "long", day: "numeric", month: "long" })}, in the timezone of each business.`
      : `For ${dayText(first.start, { day: "numeric", month: "long" })} to ${dayText(lastDay(first), { day: "numeric", month: "long" })}, Monday to Sunday, in the timezone of each business.`;
  const sections = list.map((p) => businessSection(p.parts, p.items, named));
  const view = abs(list[0]!.url);
  const settings = abs("/account/notifications");
  const { html, text } = renderOperatorEmail({
    preheader: intro,
    title: `Your ${o.period} summary`,
    greeting: greet(o.recipientName),
    paragraphs: [intro],
    mutedLead: true,
    sections,
    action: view ? { label: "Open the dashboard", url: view } : null,
    reason: `You get this email because the ${o.period} summary is on in your notifications.`,
    reasonLink: settings ? { label: "Change your notifications", url: settings } : null,
  });
  return {
    title,
    body,
    push: { title: pushTitle, body, tag: `${o.period}_summary` },
    email: { subject: title, html, text },
  };
}

/** Parts 1, 2 and 4 of one business, for a Google Chat space or an outside address. */
export function renderDestinationSummary(
  p: DigestParts,
  o: { baseUrl: string | null; url: string; hideNames?: boolean },
) {
  const title = `${periodTitle(p.period, p)} · ${p.business.name}`;
  const needs = p.needs_action.reduce((s, n) => s + n.count, 0);
  const href = o.baseUrl ? `${o.baseUrl}${o.url}` : null;
  const { html, text } = renderOperatorEmail({
    preheader: title,
    title,
    greeting: greet(null),
    paragraphs: [],
    sections: [businessSection(p, null, false)],
    action: href ? { label: "Open the dashboard", url: href } : null,
    reason:
      "You get this email because an owner or admin of the organization turned on summaries for this address.",
  });

  const rows: Array<[string, string]> = [];
  if (needs) rows.push(["Needs action", p.needs_action.map(needsText).join(" · ")]);
  rows.push(...figureRows(p), ...comingRows(p));
  const widgets = chatFactWidgets(rows);
  if (href)
    widgets.push({
      buttonList: { buttons: [{ text: "View summary", onClick: { openLink: { url: href } } }] },
    });
  const subtitle = needs ? `${plural(needs, "item needs", "items need")} action` : p.business.name;
  return {
    email: { subject: title, html, text },
    chat: {
      cardsV2: [
        {
          cardId: `${p.period}_summary`,
          card: { header: { title, subtitle }, sections: [{ widgets }] },
        },
      ],
    },
  };
}
