import { PortalSectionButton, PortalSectionLink } from "./section-link";
import { brandLabel } from "@/lib/labels";
import {
  METHOD_PROBLEM_LABEL,
  failureVerb,
  methodProblem,
  type MethodProblem,
} from "./portal-state";
import * as React from "react";
import { RollingNumber } from "@/components/ui/rolling-number";
import { ChevronDown, TriangleAlert } from "lucide-react";
import { Card } from "@/components/ui/card";
import { money } from "@/lib/format";
import { fmtDate } from "@/lib/format-date";
import type {
  PortalInvoice,
  PortalMe,
  PortalPaymentMethod,
  PortalShippingAddress,
  PortalSubscription,
} from "@/lib/portal-api";
import { invoiceContactName } from "@/lib/names";
import { summarizeDue, summarizeInFlight } from "@/lib/portal-due";
import { Glyph, MetaField, Row, RowList, StorefrontSection, instrumentLabel } from "../../chrome";
import { paymentMarkKey } from "@/components/brand/payment-mark";
import { InstrumentMark } from "@/components/brand/instrument-mark";
import { Alert } from "@/components/ui/alert";
import { Chip, StatusChip } from "@/components/patterns/chip";
import { PortalCouponBox, PortalCouponRemove } from "./portal-coupon";
import { PortalSkipRenewal } from "./portal-skip-renewal";
import { PortalChangePlan } from "./portal-change-plan";
import { PortalKeepSubscription, PortalLifecycle } from "./portal-lifecycle";
import { PortalRestart } from "./portal-restart";
import { PortalUsage, PortalUsageSkeleton } from "./portal-usage";
import { PortalShipTo } from "./portal-ship-to";
import { fitFigure } from "../../fit-figure";

/**
 * Portal-specific presentation. Everything generic to a hosted buyer page
 * (header, section, row list, notice card, footer) lives in `../../chrome.tsx`
 * and is shared with checkout — these are the pieces that only make sense with
 * a portal payload in hand.
 */

/**
 * What the mandate behind an instrument is actually doing right now.
 *
 * `payment_methods.status` already goes `invalid` for the statuses that KILL a mandate
 * (`applyMandateUpdate` → `DEAD_MANDATE_STATUSES`: rejected, cancelled, paused), and the
 * portal row shows that. The gap this closes is the opposite end: a netbanking e-mandate
 * is `initiated` from the moment the buyer finishes at their bank until the bank confirms
 * it — HDFC and SBI take until T+1 — and for that whole window the instrument is NOT
 * chargeable while the row looks perfectly healthy. A buyer who added a payment method
 * yesterday and sees an unpaid invoice today has no way to tell those two apart.
 *
 * Deliberately keyed on the RAIL, not on the ceiling: a ceiling is only ever reported by
 * RazorPay (INR), while a SEPA or ACH mandate has a real status and a real pending window
 * of its own. Gating this on "is there a ceiling" would hide from a German or American
 * buyer the one fact that explains why nothing has been collected yet.
 */
const MANDATE_LIVE_STATUSES = new Set(["confirmed", "active"]);

export type MandateState =
  /** Authorised and chargeable — the ordinary case, and it needs no chip. */
  | { kind: "live" }
  /** Registered, waiting on the bank. Not chargeable yet, through no one's fault. */
  | { kind: "pending" }
  /** Over: revoked at the bank, rejected, paused, or (Stripe single-use) spent. */
  | { kind: "dead"; status: string }
  /** No mandate rail at all (a plain card on file), or the provider reported no status. */
  | { kind: "none" };

/**
 * Has the mandate passed the end date the GATEWAY reported for it?
 *
 * The buyer-side twin of `mandateHasExpired` (`src/modules/payment-methods/mandate-afa.ts`),
 * and it follows the same two rules for the same reasons: null means UNKNOWN (a plain card
 * on file, a provider that reports no end date, a row vaulted before 0179) and never "no
 * expiry", and there is no grace period — the date is RazorPay's, not ours.
 *
 * It is a copy because the dashboard is a separate package whose `@/*` resolves inside
 * `dashboard/` and cannot import from the engine — the same constraint that already forces
 * the `MANDATE_LIVE_STATUSES` copy above. If you change the rule there, change it here, or
 * the portal will call an instrument live that the charge path refuses.
 */
function mandateHasExpired(expiresAt: string | null | undefined, now = Date.now()): boolean {
  if (!expiresAt) return false;
  const at = Date.parse(expiresAt);
  return Number.isFinite(at) && at <= now;
}

export function mandateState(pm: PortalPaymentMethod): MandateState {
  if (!pm.mandate?.rail) return { kind: "none" };
  const status = pm.mandate.status?.toLowerCase();
  if (!status) return { kind: "none" }; // a rail with no status reported: claim nothing
  /**
   * A revoked / rejected / paused mandate keeps its OWN word even when the end date has
   * also gone by, and the expiry check sits after it deliberately.
   *
   * The charge path answers these in the opposite order (`chargeWithMethod` checks expiry
   * before the ceiling), because there it is choosing which REMEDY to name and the
   * `mandate_ceiling_exceeded` message would otherwise promise that a smaller charge
   * works. Here nothing is being chosen: both answers are `kind: "dead"`, so the only
   * thing the order decides is which fact goes in the parenthetical the payer reads — and
   * "your bank cancelled this" is a more specific and more useful fact than "it ran out".
   */
  if (MANDATE_LIVE_STATUSES.has(status) || status === "initiated") {
    /**
     * ⚠️ This is the case that was silently wrong, and it is the common one: RazorPay
     * reports a card mandate `confirmed` and hands back an end-of-day end date that has
     * already passed — 115 of 137 card mandates measured that way on 2026-09-01. The
     * portal called every one of them live and the engine debited them. Expiry is a
     * SEPARATE AXIS from the reported status, so it has to be read separately.
     */
    if (mandateHasExpired(pm.mandate.expires_at)) return { kind: "dead", status: "expired" };
  }
  if (MANDATE_LIVE_STATUSES.has(status)) return { kind: "live" };
  if (status === "initiated") return { kind: "pending" };
  return { kind: "dead", status };
}

/**
 * The one thing standing between an open invoice and the money, when the blocker is the
 * MANDATE rather than the balance — and what the payer can do about it.
 *
 * ── Why the portal needs this at all ──────────────────────────────────────────
 * A `mandate_ceiling_exceeded` or `mandate_expired` refusal is non-retriable and PARKS
 * (`decline-policy.ts`): `next_attempt_at` stays null and no dunning pass revisits the
 * invoice. It now DOES age out — `sweepExpiredParkedDunning` closes every parked window
 * at its deadline and the merchant's final action fires, which for the default config
 * cancels. (This paragraph claimed the opposite; it had been wrong since 2026-09-01,
 * when these two codes gained a deadline, and the sentence outlived the fact.) That is
 * the correct engine behaviour — retrying cannot work — but it makes the telling below
 * load-bearing rather than merely kind: the payer's re-authorisation is the only thing
 * that clears this, and there is now a clock on it. It made the failure SILENT: the audited subscription took three refusals (INV-5381, INV-5440, INV-5443) over
 * an unpayable invoice and nothing ever asked the human whose authorisation is the only
 * thing that can clear it. Parking is only defensible if somebody is told, and this is the
 * telling.
 *
 * ── It mirrors `mandateRefusal`, and must not re-derive the rule ──────────────
 * Same null-ceiling-means-unknown, same currency guard, same `<=` boundary as
 * `mandateRefusal` (`src/modules/invoicing/collection.ts`) and as `mandateShortfallFor`
 * in the estimator. A second, looser copy of that rule is how a portal starts warning
 * about charges that would have gone through.
 *
 * ── What it deliberately does NOT claim ───────────────────────────────────────
 *  - It reads only the DEFAULT instrument. The engine charges the subscription's default
 *    first and falls back to the customer's primary; the portal payload carries no
 *    per-subscription default, so an account whose subscription names a different card
 *    could be warned about a ceiling that will never be reached. Warning on the default
 *    only is the conservative half of that trade.
 *  - It says nothing when the ceiling is unknown, when the mandate is denominated in
 *    another currency, or when there is no open invoice above the ceiling. A banner that
 *    fires on a healthy account is a banner people learn to scroll past.
 *  - It offers no CONTROL of its own. The remedy is the "Payment methods" section further
 *    down this same page, which already runs the vault-setup flow that sizes a fresh
 *    ceiling from the customer's CURRENT subscriptions (`deriveMandateCeiling`) — so the
 *    upgraded plan is what the new mandate is sized for, and
 *    `collect_on_payment_method_update` (default ON) collects the parked invoice the
 *    moment it is registered. A second add-card entry point here would be a second place
 *    for the same flow to drift, which is exactly the reasoning `add-card.tsx` already
 *    applies to the billing-address form it points at instead of duplicating.
 */
export type MandateBlocker = {
  /** `expired` — the authorisation lapsed. `ceiling` — this invoice is over its limit. */
  reason: "expired" | "ceiling";
  /** The instrument that cannot carry it, for naming it to the payer. */
  method: PortalPaymentMethod;
  /** The largest open amount the mandate cannot carry, in minor units. */
  amountMinor: number;
  currency: string;
  /** The per-charge limit on the mandate, when that is the blocker. */
  ceilingMinor: number | null;
  /** The gateway-reported end date, when THAT is the blocker. */
  expiresAt: string | null;
};

export function mandateBlocker(
  methods: PortalPaymentMethod[],
  invoices: PortalInvoice[],
): MandateBlocker | null {
  const pm = methods.find((m) => m.is_default) ?? null;
  if (!pm?.mandate?.rail) return null;
  // Nothing is blocked while nothing is owed — a lapsed mandate on a paid-up account is
  // news the "Payment methods" section already carries on the row itself.
  const open = invoices.filter((i) => i.amount_due_minor > 0);
  if (open.length === 0) return null;

  const expiresAt = pm.mandate.expires_at ?? null;
  if (mandateHasExpired(expiresAt)) {
    // No currency guard: an expired authorisation carries no debit of ANY size or
    // denomination, so unlike the ceiling there is nothing to compare.
    const worst = open.reduce((a, b) => (b.amount_due_minor > a.amount_due_minor ? b : a));
    return {
      reason: "expired",
      method: pm,
      amountMinor: worst.amount_due_minor,
      currency: worst.currency,
      ceilingMinor: pm.mandate.max_amount_minor,
      expiresAt,
    };
  }

  const ceiling = pm.mandate.max_amount_minor;
  if (ceiling == null) return null; // unknown, never unlimited — `mandateRefusal`'s rule
  const cur = pm.mandate.currency;
  const comparable = cur
    ? open.filter((i) => i.currency.toUpperCase() === cur.toUpperCase())
    : open;
  const over = comparable.filter((i) => i.amount_due_minor > ceiling);
  if (over.length === 0) return null;
  const worst = over.reduce((a, b) => (b.amount_due_minor > a.amount_due_minor ? b : a));
  return {
    reason: "ceiling",
    method: pm,
    amountMinor: worst.amount_due_minor,
    currency: worst.currency,
    ceilingMinor: ceiling,
    expiresAt,
  };
}

/**
 * A vaulted wallet (PayPal) or a bank rail has no brand and no last4, so the
 * glyph follows the instrument rather than always drawing a card.
 */
export function MethodGlyph({ pm }: { pm: PortalPaymentMethod }) {
  /* The network's own mark when the gateway told us which network it is — a payer finds
     their card by the logo, not by re-reading four digits. Unrecognised brands keep the grey
     glyph rather than being guessed at (see `paymentMarkKey`).

     The CHOICE of icon now lives in `InstrumentMark`, shared with the operator screens so a
     RuPay card looks like a RuPay card on both sides of the product. Only the tile stays
     here: a payer's row is 36px and a table cell is text-height, and that difference is
     real. `bg-card` behind a mark and `bg-muted` behind a glyph is the same distinction as
     before — artwork sits on the card colour, our own glyph on the muted one. */
  const mark = paymentMarkKey({ brand: pm.brand, type: pm.type, mandateRail: pm.mandate?.rail });
  return (
    <Glyph className={mark ? "bg-card" : undefined}>
      <InstrumentMark
        brand={pm.brand}
        type={pm.type}
        mandateRail={pm.mandate?.rail}
        last4={pm.last4}
        className={mark ? undefined : "size-4"}
      />
    </Glyph>
  );
}

/**
 * A vaulted wallet (PayPal) has no brand and no last4 — rendering it as
 * "paypal •••• ????" reads as a broken card. Name the wallet instead.
 */
/** Delegates to the shared formatter so the portal and the checkout name a card alike. */
export function methodLabel(pm: PortalPaymentMethod): string {
  return instrumentLabel({
    type: pm.type,
    brand: pm.brand,
    last4: pm.last4,
    mandateRail: pm.mandate?.rail,
  });
}

/** Local, so the portal does not reach into `lib/api/*` for a formatter. */
function addressLines(a: PortalMe["customer"]["address"]): string[] {
  const city = [a.city, a.state, a.postal_code].filter(Boolean).join(" ");
  return [a.company, a.line1, a.line2, a.line3, city, a.country].filter((l): l is string =>
    Boolean(l && l.trim()),
  );
}

/**
 * The statement at the top of the portal: what is owed, or that nothing is. It
 * is derived entirely from the invoice list already on the page — no new
 * endpoint, and no control, so it cannot promise anything the engine will refuse.
 * "Pay now" stays on the invoice row it applies to.
 */
const KIND_LABEL: Record<string, string> = { plan: "Plan", addon: "Add-on", charge: "Charge" };

/**
 * "/ month", "/ 3 months" — the cadence a line is quoted in, or nothing when it has none.
 * No-break spaces inside, so a narrow row wraps it whole under the amount.
 */
function cadence(interval: string | null, count: number): string {
  if (!interval) return "";
  return count > 1 ? ` /\u00a0${count}\u00a0${interval}s` : ` /\u00a0${interval}`;
}

/**
 * The next payment with the usage recorded so far, when the engine bills usage on it and
 * the usage adds something. Null otherwise: then the fixed figure is the whole payment.
 */
function withUsage(
  sub: PortalSubscription,
): { total_minor: number; amount_due_minor: number | null } | null {
  const u = sub.next_payment?.usage_so_far;
  if (!sub.next_payment || u?.billed !== "with_this_payment" || u.total_minor == null) return null;
  if (u.total_minor <= sub.next_payment.total_minor) return null;
  return { total_minor: u.total_minor, amount_due_minor: u.amount_due_minor };
}

/**
 * How usage reaches the next payment. The fixed figure is the plan charge only, so a metered
 * subscription states the split and that usage keeps adding until the date.
 */
function NextPaymentUsage({ sub, tz }: { sub: PortalSubscription; tz?: string | null }) {
  const next = sub.next_payment;
  const u = next?.usage_so_far;
  if (!next || !u) return null;
  const until = next.at ? ` until ${fmtDate(next.at, tz)}` : "";
  if (u.billed === "separately")
    return (
      <div className="mt-1 text-sm text-muted-foreground">
        This is your plan charge. We bill your usage on a separate invoice.
      </div>
    );
  const w = withUsage(sub);
  if (!w)
    return (
      <div className="mt-1 text-sm text-muted-foreground">
        We add your usage{until} to this payment, so the final amount can be higher.
      </div>
    );
  return (
    <div className="mt-2 flex flex-col gap-1">
      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span>Plan charge</span>
        <span className="tabular-nums">{money(next.total_minor, next.currency)}</span>
      </div>
      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span>Usage so far, with tax</span>
        <span className="tabular-nums">
          {money(w.total_minor - next.total_minor, next.currency)}
        </span>
      </div>
      <p className="m-0 text-xs text-muted-foreground">
        We add your usage{until} to this payment, so the final amount can be higher.
      </p>
    </div>
  );
}

/**
 * What the buyer is subscribed to, and what will be collected next.
 *
 * The portal had neither: it opened with a balance over an invoice list, so a customer who
 * had just signed up could not see their plan, their add-ons, the amount or the date — the
 * two facts a billing portal exists to state. Placed above Invoices for that reason: what
 * you have now, then the history of what you paid.
 *
 * Amounts come from each item's FROZEN price snapshot and the next payment from
 * `estimateRenewal`, so the figures are the ones the invoice will carry — including its GST
 * split, which is why the tax rows are named rather than lumped.
 */
export function PlanCard({
  subs,
  tz,
  /** `me.business.allow_customer_coupons` (0238) — gates the coupon box below. */
  allowCoupons = false,
  /**
   * The rails the buyer can ACTUALLY choose in Payment methods, unioned across this
   * business's gateway accounts. Needed only to stop the shortfall alert naming one
   * that is not on offer — see the note at its use.
   */
  offeredRails = [],
  /** Live shipping addresses; absent when the account has no shipping (0360). */
  shippingAddresses,
  /** A saved payment method we can charge: decides what Keep's dialog promises. */
  canCharge = true,
  /** `psess_…`: the session the page shows, for the usage reads. */
  session,
}: {
  session?: string;
  subs: PortalSubscription[];
  tz?: string | null;
  allowCoupons?: boolean;
  offeredRails?: string[];
  shippingAddresses?: PortalShippingAddress[];
  canCharge?: boolean;
}) {
  if (subs.length === 0) return null;
  // Ended subscriptions fold so the live plan and the invoices lead. With nothing live, the
  // most recent ended one stays open (the one that can restart, if any).
  const live = subs.filter((s) => s.status !== "cancelled");
  const ended = subs
    .filter((s) => s.status === "cancelled")
    .sort((a, b) => (b.ended_at ?? "").localeCompare(a.ended_at ?? ""));
  const lead = live.length > 0 ? null : (ended.find((s) => s.restart?.allowed) ?? ended[0]);
  const folded = ended.filter((s) => s !== lead);
  const shown = lead ? [...live, lead] : live;
  const titleOf = (sub: PortalSubscription) =>
    subs.length > 1
      ? (sub.items.find((it) => it.kind === "plan")?.name ?? "Your plan")
      : "Your plan";
  const card = (sub: PortalSubscription) => {
    // An ended plan shows no price, so a lone plan row under a title that names it adds nothing.
    const onlyRepeatsTitle =
      sub.status === "cancelled" &&
      subs.length > 1 &&
      !sub.has_metered_items &&
      !sub.has_credit_usage &&
      sub.items.length === 1 &&
      sub.items[0].kind === "plan" &&
      sub.items[0].quantity <= 1 &&
      sub.items[0].name === titleOf(sub);
    return (
      /* The plan leads the portal, so its card is titled with the plan's own name; the
           subscription id is an internal key and never a buyer-facing label. The line under
           it is a fact, not a slogan (decided 2026-11-17). */
      <StorefrontSection
        key={sub.id}
        title={titleOf(sub)}
        titleClassName={subs.length > 1 ? undefined : "max-[999px]:sr-only"}
        description={
          sub.status === "cancelled"
            ? sub.ended_at
              ? `This subscription ended on ${fmtDate(sub.ended_at, tz)}.`
              : "This subscription ended."
            : sub.status === "non_renewing"
              ? "Does not renew."
              : sub.status === "active" && (sub.next_payment?.at ?? sub.current_period_end)
                ? `Renews on ${fmtDate((sub.next_payment?.at ?? sub.current_period_end)!, tz)}.`
                : undefined
        }
        bodyClassName="p-0"
        action={<StatusChip status={sub.status} />}
      >
        {onlyRepeatsTitle ? null : (
          <RowList>
            {sub.items.map((item, i) => (
              <Row
                key={`${item.name}-${i}`}
                className="flex-row flex-wrap items-center gap-x-3 gap-y-1"
              >
                <div className="flex min-w-0 flex-[1_1_12rem] items-center gap-3">
                  <div className="min-w-0">
                    {/* Wraps, so the quantity after a long name stays on screen. */}
                    <div className="text-sm font-medium wrap-break-word">
                      {item.name}
                      {item.quantity > 1 ? (
                        <span className="whitespace-nowrap text-muted-foreground">
                          {" "}
                          × {item.quantity}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {KIND_LABEL[item.kind] ?? "Item"}
                    </div>
                  </div>
                </div>
                {/* The LINE amount (unit × quantity), because that is what the invoice will
                    show for it. A tiered or metered item has no single rate to quote, so it
                    says so rather than rendering a misleading zero. */}
                {/* An ended plan bills nothing more, so its old rates are not shown. */}
                {sub.status === "cancelled" ? null : (
                  <div className="ml-auto text-right text-sm tabular-nums">
                    {item.metered ? (
                      item.unit_amount_minor != null ? (
                        `${money(item.unit_amount_minor, sub.currency)} per unit`
                      ) : (
                        <span className="text-muted-foreground">Usage-based</span>
                      )
                    ) : item.amount_minor != null ? (
                      `${money(item.amount_minor, sub.currency)}${cadence(item.interval, item.interval_count)}`
                    ) : (
                      <span className="text-muted-foreground">Usage-based</span>
                    )}
                  </div>
                )}
              </Row>
            ))}
            {/* 0243 hide_zero_value_lines: every item on this plan priced at zero. A real
                subscription always has at least one item, so an empty list here means they
                were all suppressed, not that there is nothing to show. */}
            {sub.items.length === 0 ? (
              <li className="px-5 py-4 text-sm text-muted-foreground">
                Every line on this plan is free of charge.
              </li>
            ) : null}
          </RowList>
        )}

        {sub.has_metered_items || sub.has_credit_usage ? (
          <React.Suspense fallback={<PortalUsageSkeleton />}>
            <PortalUsage subscription={sub.id} tz={tz} session={session} />
          </React.Suspense>
        ) : null}

        {/* An ended subscription says so in its description; nothing more to state here. */}
        {sub.status === "cancelled" ? null : (
          <div className="border-t px-5 py-4">
            {sub.next_payment &&
            !sub.next_payment.after_scheduled_change &&
            sub.plan_change?.scheduled &&
            (!sub.next_payment.at ||
              Date.parse(sub.plan_change.scheduled.effective_at) <=
                Date.parse(sub.next_payment.at)) ? (
              /* A change runs before this payment but the figure is not priced after it (an
                 older engine): its amount would be the old plan's, so state no amount. */
              <>
                <div className="mb-2 text-xs text-muted-foreground">Next payment</div>
                <div className="text-sm text-muted-foreground">
                  {sub.next_payment.at ? fmtDate(sub.next_payment.at, tz) : "On renewal"}. Your plan
                  changes first, so this payment is for your new plan.
                </div>
              </>
            ) : sub.next_payment ? (
              <>
                <div className="mb-2 text-xs text-muted-foreground">Next payment</div>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm text-muted-foreground">
                    {sub.next_payment.at ? fmtDate(sub.next_payment.at, tz) : "On renewal"}
                    {sub.status === "in_trial" ? " · when your trial ends" : ""}
                  </span>
                  <span className="text-lg font-semibold tabular-nums">
                    {money(
                      withUsage(sub)?.total_minor ?? sub.next_payment.total_minor,
                      sub.next_payment.currency,
                    )}
                    {withUsage(sub) ? (
                      <span className="text-sm font-normal text-muted-foreground"> so far</span>
                    ) : null}
                  </span>
                </div>
                <NextPaymentUsage sub={sub} tz={tz} />
                {sub.next_payment.after_scheduled_change ? (
                  <div className="mt-1 text-sm text-muted-foreground">
                    Your plan changes first, so this payment is for your new plan.
                  </div>
                ) : null}
                {/*
                  DISCOUNTS FIRST, because they explain a SHORTFALL the buyer can see.
                  The plan lines above sum to the undiscounted subtotal and this figure is
                  already net of the discount, so the two disagreed by exactly the discount
                  with nothing on the page admitting one existed — reported as "coupon not
                  shown in portal". Above the tax rows, matching the order the invoice
                  states (subtotal → discounts → tax → total).
                */}
                {(sub.next_payment.discount_lines ?? []).length > 0 ? (
                  <div className="mt-2 flex flex-col gap-1">
                    {(sub.next_payment.discount_lines ?? []).map((d, i) => {
                      /* Remove sits ON the line it changes (0238). Only for the line that
                         IS the buyer-removable coupon — a manual discount and any other
                         line render as plain text. */
                      const match = (sub.discounts ?? (sub.discount ? [sub.discount] : [])).find(
                        (x) =>
                          x.removable &&
                          x.coupon != null &&
                          d.label.toLowerCase().includes(x.coupon.toLowerCase()),
                      );
                      const removable = allowCoupons && match != null;
                      return (
                        <div
                          key={`${d.label}-${i}`}
                          className="flex items-center justify-between gap-3 text-xs text-muted-foreground"
                        >
                          <span className="flex min-w-0 flex-wrap items-center gap-2">
                            <span className="min-w-0 wrap-anywhere">
                              {withUsage(sub) ? "Plan charge includes" : "includes"} {d.label}
                            </span>
                            {removable ? (
                              <PortalCouponRemove subscription={sub.id} coupon={match!.coupon!} />
                            ) : null}
                          </span>
                          <span className="shrink-0 whitespace-nowrap tabular-nums">
                            −{money(d.amount_minor, sub.next_payment!.currency)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
                {/* Itemised as the invoice itemises it — an Indian buyer is sent CGST and
                    SGST lines, so quoting a lump figure here leaves them unable to match the
                    two. Shown only when there is tax to name. */}
                {sub.next_payment.tax_lines.length > 0 ? (
                  <div className="mt-2 flex flex-col gap-1">
                    {sub.next_payment.tax_lines.map((t, i) => (
                      <div
                        key={`${t.label}-${i}`}
                        className="flex items-center justify-between gap-3 text-xs text-muted-foreground"
                      >
                        <span className="min-w-0">
                          {withUsage(sub) ? "Plan charge includes" : "includes"} {t.label}
                        </span>
                        <span className="shrink-0 whitespace-nowrap tabular-nums">
                          {money(t.amount_minor, sub.next_payment!.currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}
                {/* Credit already on the account changes what is actually taken, and a buyer
                    comparing this figure with their bank statement needs to know that. */}
                {(() => {
                  const w = withUsage(sub);
                  const total = w?.total_minor ?? sub.next_payment.total_minor;
                  const due = w ? w.amount_due_minor : sub.next_payment.amount_due_minor;
                  return due != null && due !== total ? (
                    <div className="mt-2 text-xs text-muted-foreground">
                      {money(due, sub.next_payment.currency)} to pay after your account credit
                      {w ? ", so far" : ""}.
                    </div>
                  ) : null;
                })()}
              </>
            ) : sub.next_payment_unpriced?.type === "change" ? (
              <>
                <div className="mb-2 text-xs text-muted-foreground">Next payment</div>
                <div className="text-sm text-muted-foreground">
                  {fmtDate(sub.next_payment_unpriced.at, tz)}. Your plan changes first, so this
                  payment is for your new plan.
                </div>
              </>
            ) : sub.next_payment_unpriced?.type === "pause" ? (
              <div className="text-sm text-muted-foreground">
                Your subscription pauses on {fmtDate(sub.next_payment_unpriced.at, tz)}. No payments
                while it is paused.
              </div>
            ) : /* No next payment is a real answer, not missing data: a cancelling
                 subscription must not be shown a date it will never be billed on. Neutral,
                 not a warning — this is the normal end of a subscription. */
            sub.status === "paused" ? (
              /* Paused is not "will not renew": it continues when the pause ends. */
              <div className="text-sm text-muted-foreground">
                {sub.paused?.resumes_at
                  ? `Paused. Your subscription resumes on ${fmtDate(sub.paused.resumes_at, tz)}. No payments until then.`
                  : "Paused. No payments while it is paused."}
              </div>
            ) : (
              (() => {
                const ends = sub.cancels_at ?? sub.current_period_end;
                const endsLabel = ends ? fmtDate(ends, tz) : null;
                const sentence = endsLabel
                  ? `This plan will not renew. It ends on ${endsLabel}.`
                  : "This plan will not renew.";
                return sub.actions?.reactivate ? (
                  <PortalKeepSubscription
                    subscription={sub.id}
                    sentence={sentence}
                    periodEndLabel={endsLabel}
                    payment={sub.actions.keep_payment ?? null}
                    canCharge={canCharge}
                  />
                ) : (
                  <div className="text-sm text-muted-foreground">{sentence}</div>
                );
              })()
            )}
          </div>
        )}

        {shippingAddresses ? (
          <PortalShipTo
            subscription={sub.id}
            shipTo={sub.shipping_address ?? null}
            shipToId={sub.shipping_address_id ?? null}
            addresses={shippingAddresses}
            changeable={sub.status !== "cancelled"}
          />
        ) : null}

        {/* 0238 — only when the merchant allows customer coupon entry, and only on a
              subscription that will actually be billed again: a discount on a plan that
              will not renew changes nothing, so the box would take a code and appear to
              do nothing with it. The question shows while the buyer has codes left
              (`coupon_codes_left`, 0495); at 0 it renders the live discount and its Remove. */}
        {allowCoupons && sub.next_payment ? (
          <PortalCouponBox
            subscription={sub.id}
            discount={sub.discount}
            codesLeft={sub.coupon_codes_left ?? (sub.discount ? 0 : 1)}
            /* The estimate above already itemises the discount by name ("includes
                 TMRSMARTCOACH"), so repeating the code below it printed it twice on one
                 card. When it is named there the box carries the action alone. A
                 consumed `once` discount has no line in the NEXT estimate, and then the
                 box is the only thing that names it — hence the check rather than
                 dropping the name outright. */
            namedAbove={(sub.next_payment.discount_lines ?? []).some((d) =>
              sub.discount?.coupon
                ? d.label.toLowerCase().includes(sub.discount.coupon.toLowerCase())
                : false,
            )}
          />
        ) : null}

        {/* Plan, seats and add-ons (Phase 2), and a change already scheduled. */}
        {sub.plan_change ? (
          <PortalChangePlan
            subscription={sub.id}
            allowed={sub.plan_change.allowed}
            scheduled={sub.plan_change.scheduled}
            tz={tz}
          />
        ) : null}

        {/* Only when the business offers skipping AND this subscription can skip. */}
        {sub.skip_renewal && sub.skip_renewal.upcoming.length > 0 ? (
          <PortalSkipRenewal
            subscription={sub.id}
            limitPerYear={sub.skip_renewal.limit_per_year}
            renewals={sub.skip_renewal.upcoming.map((u) => ({
              ...u,
              label: fmtDate(u.renewal_at, tz),
            }))}
          />
        ) : null}

        {/* Ended, and the business offers restarts: the button, or why it is not offered. */}
        {sub.restart ? (
          <PortalRestart
            subscription={sub.id}
            restart={sub.restart}
            closesLabel={sub.restart.closes_at ? fmtDate(sub.restart.closes_at, tz) : null}
          />
        ) : null}

        {/* Cancel, pause, resume: only the ones the business offers in this state. */}
        {sub.actions ? (
          <PortalLifecycle
            subscription={sub.id}
            actions={sub.actions}
            periodEndLabel={
              sub.cancels_at
                ? fmtDate(sub.cancels_at, tz)
                : sub.current_period_end
                  ? fmtDate(sub.current_period_end, tz)
                  : null
            }
            resumeStartsNewPeriod={
              sub.status === "paused" &&
              sub.current_period_end != null &&
              Date.parse(sub.current_period_end) <= Date.now()
            }
          />
        ) : null}

        {/* The auto-debit on file cannot carry that next payment. This is the "unless
              necessary" case — a real break rather than a nudge — and it costs nothing to
              detect, because the estimate above already answered it. */}
        {sub.mandate_shortfall ? (
          <div className="border-t px-5 py-4">
            <Alert tone="warning" title="Your auto-debit limit is too low for this plan">
              <p>
                Your bank approved automatic payments of up to{" "}
                <span className="font-medium tabular-nums">
                  {money(sub.mandate_shortfall.ceiling_minor, sub.mandate_shortfall.currency)}
                </span>{" "}
                per charge. This plan&apos;s next payment is{" "}
                <span className="font-medium tabular-nums">
                  {money(sub.mandate_shortfall.amount_minor, sub.mandate_shortfall.currency)}
                </span>
                . Your bank would decline it.
              </p>
              <p className="mt-2">
                {/* Named and clickable, never "below": payment methods is a separate
                      column on a desktop and a separate tab on a phone. */}
                Authorize a new payment method in{" "}
                <PortalSectionLink section="methods">Payment methods</PortalSectionLink> to approve
                the new amount
                {/* ONLY WHEN THAT RAIL IS ON OFFER. "choosing Bank account (Netbanking
                      e-Mandate)" names an option in the Payment methods pane by its exact
                      label — so on a gateway whose `method_types` lack `bank_transfer` it
                      sends the buyer to pick something that is not there. Same defect as
                      checkout's version of this sentence, fixed 2026-09-15. The rest of
                      the alert still stands: re-authorising is the fix either way. */}
                {sub.mandate_shortfall.needs_authentication_even_if_raised &&
                offeredRails.includes("bank_transfer")
                  ? ". If you select Bank account (Netbanking e-Mandate), you also do not have to approve each payment"
                  : ""}
                .
              </p>
            </Alert>
          </div>
        ) : null}

        {/* Paid at signup with a card that cannot pay automatically (amex on Razorpay). */}
        {sub.autopay_unavailable_brand && sub.status !== "cancelled" ? (
          <div className="border-t px-5 py-4">
            <Alert tone="info" title="You pay each invoice for this plan">
              <p>
                Your {brandLabel(sub.autopay_unavailable_brand)} card cannot pay automatically. You
                pay each invoice here when it is due.
              </p>
              <p className="mt-2">
                To pay automatically, add a different card in{" "}
                <PortalSectionLink section="methods">Payment methods</PortalSectionLink>.
              </p>
            </Alert>
          </div>
        ) : null}
      </StorefrontSection>
    );
  };
  return (
    <>
      {shown.map(card)}
      {folded.length > 0 ? (
        <details className="group/ended">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-md text-sm font-medium text-primary hover:underline [&::-webkit-details-marker]:hidden">
            <span className="group-open/ended:hidden">
              Show {folded.length} ended {folded.length === 1 ? "subscription" : "subscriptions"}
            </span>
            <span className="hidden group-open/ended:inline">Hide ended subscriptions</span>
            <ChevronDown
              aria-hidden
              className="size-4 transition-transform group-open/ended:rotate-180"
            />
          </summary>
          <div className="mt-4 flex flex-col gap-4">{folded.map(card)}</div>
        </details>
      ) : null}
    </>
  );
}

/** The saved method the engine charges first, and why it cannot be charged (null = it can). */
export function primaryState(methods: PortalPaymentMethod[], tz?: string | null) {
  const primary = methods.find((m) => m.is_default) ?? null;
  return { primary, problem: primary ? methodProblem(primary, tz) : null };
}

/** "We cannot charge Visa •••• 0002." plus the reason a buyer can act on. */
export function methodProblemText(pm: PortalPaymentMethod, problem: MethodProblem): string {
  if (problem === "pending")
    return `${methodLabel(pm)} is waiting for verification. We cannot charge it yet.`;
  if (problem === "expired")
    return pm.exp_month && pm.exp_year
      ? `${methodLabel(pm)} expired at the end of ${String(pm.exp_month).padStart(2, "0")}/${pm.exp_year}. We cannot charge it.`
      : `${methodLabel(pm)} is expired. We cannot charge it.`;
  return `We cannot charge ${methodLabel(pm)}. Add a payment method or make another one primary.`;
}

/**
 * The latest failed charge on an invoice that is still owed: when, and with which saved
 * method. Null when the last charge on every open invoice did not fail.
 */
export function lastFailure(invoices: PortalInvoice[], methods: PortalPaymentMethod[]) {
  const failed = invoices
    .filter((i) => i.amount_due_minor > 0 && !i.payment_in_flight && i.last_payment_error)
    .sort((a, b) => (a.last_payment_error!.at < b.last_payment_error!.at ? 1 : -1))[0];
  if (!failed) return null;
  const err = failed.last_payment_error!;
  return {
    invoice: failed,
    at: err.at,
    code: err.code,
    /** Why, in our payer words (the sentence the failure email sends); null = no reason. */
    reason: err.message ?? null,
    /** Retrying the same method cannot succeed. */
    newMethodNeeded: err.new_method_needed === true,
    method: methods.find((m) => m.id === err.payment_method) ?? null,
  };
}

export function BalanceCard({
  me,
  invoices,
  methods,
  holder,
  tz,
  payNow,
  hideWhenClear = false,
}: {
  me: PortalMe;
  invoices: PortalInvoice[];
  methods: PortalPaymentMethod[];
  /** The name the page header shows, so "Billed to" appears only when it differs. */
  holder: string | null;
  tz?: string | null;
  /** "Pay $X" for the one payable invoice, rendered by the page (a client control). */
  payNow?: React.ReactNode;
  /** The setup card above already speaks for this account: render nothing when all is clear. */
  hideWhenClear?: boolean;
}) {
  const due = summarizeDue(invoices);
  const inFlight = summarizeInFlight(invoices);
  const inFlightCount = inFlight.reduce((n, d) => n + d.count, 0);
  // Every collection under way is a scheduled debit (pre-debit notice), none moving yet.
  const scheduledOnly =
    invoices.some((i) => i.collection_scheduled_at && i.amount_due_minor > 0) &&
    !invoices.some((i) => i.payment_in_flight && i.amount_due_minor > 0);
  const inFlightText = `${inFlightCount} payment${inFlightCount === 1 ? "" : "s"} in progress`;
  const { primary: defaultMethod, problem } = primaryState(methods, tz);
  const openCount = due.reduce((n, d) => n + d.count, 0);
  // A payment that moved money: a zero-value invoice settles itself.
  const lastPaid = invoices
    .filter((i) => i.paid_at && i.amount_paid_minor > 0)
    .sort((a, b) => (a.paid_at! < b.paid_at! ? 1 : -1))[0];
  const earliest = due.reduce<string | null>(
    (acc, d) => (d.earliest && (acc === null || d.earliest < acc) ? d.earliest : acc),
    null,
  );
  const overdue = due.some((d) => d.overdue);
  const address = addressLines(me.customer.address);
  const billedTo = invoiceContactName(me.customer);
  // Both mandate refusals park for good and nothing else asks the payer: see `mandateBlocker`.
  const blocker = mandateBlocker(methods, invoices);
  const failure = due.length > 0 ? lastFailure(invoices, methods) : null;
  /** No history at all, as opposed to a history that is settled. */
  const neverBilled = invoices.length === 0;
  // "Billed to" only when the invoice identity differs from the header's name.
  const showBilledTo = billedTo != null && billedTo !== holder;
  const showMeta = showBilledTo || defaultMethod != null;

  if (hideWhenClear && due.length === 0 && inFlightCount === 0 && !blocker) return null;

  /* What stands between the balance and the money, in one sentence, and the fix. The mandate
     blocker has its own alert below and wins over these. */
  const methodLine =
    due.length === 0 || blocker
      ? null
      : failure
        ? `Your payment on ${fmtDate(failure.at, tz)}${failure.method ? ` with ${methodLabel(failure.method)}` : ""} ${failureVerb(failure.code)}.`
        : defaultMethod && problem
          ? methodProblemText(defaultMethod, problem)
          : methods.length === 0
            ? "You have no saved payment method, so we cannot collect this automatically."
            : null;
  const fixLabel = methods.length === 0 ? "Add a payment method" : "Update payment method";
  // A dead or expired method cannot pay again, so adding another one is the main action.
  const fixFirst = !payNow || failure?.newMethodNeeded === true;

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="px-5 py-5 sm:px-6">
        {due.length === 0 && inFlightCount > 0 ? (
          // Not "No balance due": it is not paid until the bank confirms it.
          <div>
            <div className="min-w-0">
              <div className="text-base font-semibold tracking-tight">
                {scheduledOnly ? "Payment scheduled" : "Payment in progress"}
              </div>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {scheduledOnly
                  ? "We sent your bank a notice. We will take "
                  : "We are waiting for confirmation of "}
                <span className="font-medium tabular-nums">
                  {inFlight.map((d) => money(d.minor, d.currency)).join(" and ")}
                </span>
                {scheduledOnly ? " in about 1 day" : ""}. You do not have to do anything.
              </p>
            </div>
          </div>
        ) : due.length === 0 ? (
          <div>
            {/* A plain statement with its figure, no badge: the page is a statement, not a
                celebration (decided 2026-11-17). */}
            <div className="min-w-0">
              <div className="text-base font-semibold tracking-tight">No balance due</div>
              {neverBilled || lastPaid ? (
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {neverBilled
                    ? "You have no invoices yet."
                    : `Last payment ${money(lastPaid!.amount_paid_minor, lastPaid!.currency)} on ${fmtDate(lastPaid!.paid_at, tz)}.`}
                </p>
              ) : null}
            </div>
          </div>
        ) : (
          <div>
            <div className="text-xs text-muted-foreground">Amount due</div>
            {due.length === 1 ? (
              <div className="@container mt-1.5 text-3xl font-semibold tracking-tight whitespace-nowrap tabular-nums">
                <span style={fitFigure(money(due[0].minor, due[0].currency))}>
                  <RollingNumber value={money(due[0].minor, due[0].currency)} />
                </span>
              </div>
            ) : (
              <div className="mt-1.5 flex flex-col gap-1">
                {due.map((d) => (
                  <div
                    key={d.currency}
                    className="text-xl font-semibold tracking-tight tabular-nums"
                  >
                    {money(d.minor, d.currency)}
                  </div>
                ))}
              </div>
            )}
            <p className="mt-1.5 text-sm text-muted-foreground">
              {openCount} open invoice{openCount === 1 ? "" : "s"}
              {inFlightCount > 0 ? ` · ${inFlightText}` : ""}
              {earliest ? (
                overdue ? (
                  <>
                    {" · "}
                    <span className="font-medium text-warning">
                      Overdue since {fmtDate(earliest, tz)}
                    </span>
                  </>
                ) : (
                  ` · due ${fmtDate(earliest, tz)}`
                )
              ) : (
                ""
              )}
            </p>
            {methodLine ? (
              <p
                className={
                  failure || problem
                    ? "mt-2 flex items-start gap-1.5 text-sm font-medium text-destructive"
                    : "mt-2 text-sm text-muted-foreground"
                }
              >
                {failure || problem ? (
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                ) : null}
                <span>{methodLine}</span>
              </p>
            ) : null}
            {failure?.reason ? (
              <p className="mt-1 pl-5.5 text-sm text-muted-foreground">{failure.reason}</p>
            ) : null}
            {payNow || methodLine ? (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {fixFirst ? null : payNow}
                {methodLine ? (
                  <PortalSectionButton
                    section="methods"
                    addMethod
                    variant={fixFirst ? "default" : "outline"}
                  >
                    {fixLabel}
                  </PortalSectionButton>
                ) : null}
                {fixFirst ? payNow : null}
              </div>
            ) : openCount > 1 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                Pay each one in <PortalSectionLink section="invoices">Invoices</PortalSectionLink>.
              </p>
            ) : null}
          </div>
        )}
      </div>
      {blocker ? (
        <div className="border-t px-5 pt-4 pb-5 sm:px-6">
          {/* `warning`, not `error`: the authorization is too small or too old for this bill,
              and the payer can clear it in a minute. */}
          <Alert tone="warning" title="We cannot collect this balance automatically">
            <p>
              {blocker.reason === "expired" ? (
                <>
                  The auto-debit authorization on{" "}
                  <span className="font-medium">{methodLabel(blocker.method)}</span>
                  {blocker.expiresAt ? (
                    <> expired on {fmtDate(blocker.expiresAt, tz)}</>
                  ) : (
                    <> is expired</>
                  )}
                  . We cannot charge it now. This includes the{" "}
                  {money(blocker.amountMinor, blocker.currency)} that is due.
                </>
              ) : (
                <>
                  Your {money(blocker.amountMinor, blocker.currency)} balance is more than the{" "}
                  {money(
                    blocker.ceilingMinor ?? 0,
                    blocker.method.mandate?.currency ?? blocker.currency,
                  )}{" "}
                  per-charge limit approved for{" "}
                  <span className="font-medium">{methodLabel(blocker.method)}</span>. You agreed
                  this limit with your bank when you gave the authorization. You cannot increase the
                  limit on the existing authorization.
                </>
              )}
            </p>
            {/* The engine sizes the fresh mandate from the current subscriptions, so this is
                a true promise: see `mandateBlocker`. */}
            <p className="mt-2">
              Authorize a payment method again in{" "}
              <PortalSectionLink section="methods">Payment methods</PortalSectionLink>. The new
              authorization covers your current plan. We collect this balance when the new
              authorization is active. Until then, we do not retry automatically because the retries
              cannot succeed.
            </p>
          </Alert>
        </div>
      ) : null}
      {showMeta ? (
        <div className="grid gap-4 border-t bg-muted/40 px-5 py-4 sm:grid-cols-2 sm:px-6">
          {/* Identity only, not the full address: Billing details owns that. "Billed to" is
              the invoice identity, so it resolves the way the document does. */}
          {showBilledTo ? (
            <MetaField label="Billed to">
              <div className="font-medium wrap-break-word">
                {billedTo ?? me.customer.email ?? "—"}
              </div>
              {/* `invoiceContactName` falls back to the email: print it once. */}
              {billedTo && me.customer.email && billedTo !== me.customer.email ? (
                <div className="text-xs wrap-break-word text-muted-foreground">
                  {me.customer.email}
                </div>
              ) : null}
              {address.length === 0 ? (
                <div className="mt-0.5 text-xs text-muted-foreground">
                  No billing address on file
                </div>
              ) : null}
            </MetaField>
          ) : null}
          {defaultMethod ? (
            <MetaField label="Primary payment method">
              <div className="flex items-center gap-2.5">
                <MethodGlyph pm={defaultMethod} />
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium wrap-break-word">{methodLabel(defaultMethod)}</span>
                  {defaultMethod.exp_month && defaultMethod.exp_year ? (
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {String(defaultMethod.exp_month).padStart(2, "0")}/{defaultMethod.exp_year}
                    </span>
                  ) : null}
                  {problem ? (
                    <Chip tone={problem === "pending" ? "gray" : "red"}>
                      {METHOD_PROBLEM_LABEL[problem]}
                    </Chip>
                  ) : null}
                </div>
              </div>
            </MetaField>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}

/**
 * WHAT THE BUYER STILL HAS TO DO — the two things a portal exists for, hoisted out of
 * the tabs and into the one region both layouts always show.
 *
 * The facts were all on the page already and none of them were connected. A customer in
 * trial with nothing on file read a green "You're all paid up" tick, a grey "None on
 * file" meta line, and a renewal date in the other column — three statements, three
 * places, no consequence drawn between them. Nothing told her the renewal would simply
 * fail. Worse, the one control that fixed it was two clicks away behind a tab, and the
 * tab opened on a REFUSAL (`add-card.tsx` gated on the billing address) rather than a
 * form, so the page's primary job was a dead end from its own landing state.
 *
 * So this states the consequence in the buyer's own numbers — the balance we cannot
 * collect, or the trial date and the amount due at it — and carries the button. It sits
 * in `portal-pinned`, above the balance: an account that cannot be charged outranks a
 * statement of what it owes, and on a narrow screen the pinned region is the only thing
 * guaranteed to be on screen before the section filter.
 *
 * ⚠️ IT RENDERS NOTHING WHEN THERE IS NOTHING TO DO. A permanent "all set" card is a
 * banner people learn to skip, which is exactly what costs this one its urgency the day
 * something IS wrong.
 *
 * The two-step form is shown only when BOTH are missing, and step 2 deliberately carries
 * neither a control nor a caption: billing details are a hard precondition for vaulting an
 * instrument, so a button there would land on the same refusal this card exists to remove
 * — and the number plus the muted row already say it comes second, so explaining the
 * absence in words was the layout restated as prose.
 */
export function SetupCard({
  me,
  methods,
  invoices,
  subs,
  tz,
}: {
  me: PortalMe;
  methods: PortalPaymentMethod[];
  invoices: PortalInvoice[];
  subs: PortalSubscription[];
  tz?: string | null;
}) {
  const s = setupNeeds({ me, methods, invoices, subs, tz });
  if (!s) return null;
  const { needsDetails, needsMethod, title, consequence } = s;
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex items-start gap-3 px-5 py-5 sm:px-6">
        <span
          aria-hidden
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-warning-soft text-warning"
        >
          <TriangleAlert className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold tracking-tight">{title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{consequence}</p>

          {/* Missing details are asked inside "Add a payment method", so one button covers both. */}
          <div className="mt-4">
            {needsDetails && !needsMethod ? (
              <PortalSectionButton section="details">Add billing details</PortalSectionButton>
            ) : (
              <PortalSectionButton section="methods" addMethod>
                {methods.length === 0 ? "Add a payment method" : "Update payment method"}
              </PortalSectionButton>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

/**
 * What the setup card asks for, or null when there is nothing to do. Money owed is the
 * balance card's subject: with a balance due, this asks only for billing details, and the
 * balance card names the payment method problem beside its pay button.
 */
export function setupNeeds({
  me,
  methods,
  invoices,
  subs,
  tz,
}: {
  me: PortalMe;
  methods: PortalPaymentMethod[];
  invoices: PortalInvoice[];
  subs: PortalSubscription[];
  tz?: string | null;
}): { needsDetails: boolean; needsMethod: boolean; title: string; consequence: string } | null {
  const needsDetails = !me.customer.billing_details_complete;
  const owed = summarizeDue(invoices)[0] ?? null;
  const { primary, problem } = primaryState(methods, tz);
  // Only when a saved method would collect something: a subscription that has not ended,
  // and not one that is set to end with nothing left to bill (no usage to settle at the end).
  const live = subs.some(
    (s) => s.status !== "cancelled" && !(s.status === "non_renewing" && !s.has_metered_items),
  );
  const needsMethod = !owed && live && (methods.length === 0 || problem != null);
  if (!needsDetails && !needsMethod) return null;

  // A zero next payment is no reason to add a card (a fully discounted plan is a real state).
  const sub = subs.find((s) => (s.next_payment?.total_minor ?? 0) > 0) ?? null;
  const next = sub?.next_payment ?? null;
  const nextText =
    next && next.at
      ? sub?.status === "in_trial"
        ? `Your trial ends ${fmtDate(next.at, tz)}. Then ${money(next.total_minor, next.currency)} is due.`
        : `Your next payment of ${money(next.total_minor, next.currency)} is due ${fmtDate(next.at, tz)}.`
      : "";

  if (!needsMethod)
    return {
      needsDetails,
      needsMethod,
      title: "Add your billing address",
      consequence:
        "We print this name and address on your invoices. They also set the tax on your invoices.",
    };
  if (primary && problem)
    return {
      needsDetails,
      needsMethod,
      title: "Update your payment method",
      consequence: [methodProblemText(primary, problem), nextText].filter(Boolean).join(" "),
    };
  return {
    needsDetails,
    needsMethod,
    title: needsDetails ? "Complete your billing setup" : "No saved payment method",
    consequence: nextText
      ? `${nextText} ${sub?.status === "in_trial" ? "If you do not save a payment method, we cannot collect it and your subscription will not renew." : "If you do not save a payment method, we cannot collect it automatically."}`
      : "We cannot collect payments automatically until you save a payment method.",
  };
}
