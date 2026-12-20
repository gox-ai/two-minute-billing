"use client";

import { toast } from "sonner";
import { Gift } from "lucide-react";
import * as React from "react";
import { embedNotify, useEmbed } from "@/components/embed-bridge";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { money } from "@/lib/format";
import { fmtDate } from "@/lib/format-date";
import type { PortalWinbackOffer } from "@/lib/portal-api";
import { thanksLine } from "./portal-lifecycle";
import { OfferCard } from "./retention-modal";
import { portalClaimWinbackAction } from "./actions";
import { usePortalSession } from "./portal-session-context";

/** "a month", "a year", "every 3 months". */
function per(interval: string | null | undefined, count: number | undefined) {
  const unit = interval ?? "month";
  const n = count ?? 1;
  return n > 1 ? `every ${n} ${unit}s` : `a ${unit}`;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The words of the offer, from its figures. Shared by the dialog, the page and the banner. */
export function winbackCopy(o: PortalWinbackOffer) {
  const cur = o.currency ?? "USD";
  const tz = o.timezone ?? null;
  const plan = o.plan ?? null;
  const ended = o.state === "ended";
  const n = o.payments ?? null;
  const every = per(o.interval, o.interval_count);
  const price = o.price_minor != null ? money(o.price_minor, cur) : null;
  const now = o.discounted_minor != null ? money(o.discounted_minor, cur) : null;

  let big: string;
  // A free stretch reads in time ("2 months free") when each payment is one interval.
  const unit =
    (o.interval_count ?? 1) === 1 &&
    o.interval &&
    ["day", "week", "month", "year"].includes(o.interval)
      ? o.interval
      : "payment";
  if (o.free) big = n == null ? "Free" : `${plural(n, unit)} free`;
  else if (o.percent_off != null) big = `${o.percent_off}% off`;
  else if (o.amount_off_minor != null) big = `${money(o.amount_off_minor, cur)} off`;
  else big = o.summary ?? "Your offer";

  // "for 30% less" only when the offer is a percent discount; else the plain title.
  const less = !o.free && o.percent_off != null ? `${o.percent_off}% less` : "less";
  const title = ended
    ? o.free
      ? plan
        ? `Try ${plan} again, free`
        : "Try your plan again, free"
      : plan
        ? `Come back to ${plan} for ${less}`
        : `Come back for ${less}`
    : plan
      ? `Keep ${plan} for ${less}`
      : `Keep your plan for ${less}`;

  const thanks = thanksLine(o.months_subscribed);
  const when = ended
    ? o.free
      ? n && n > 1
        ? `Your next ${n} payments are free.`
        : "Your next payment is free."
      : `Restart ${plan ?? "your plan"} at a lower price.`
    : o.period_end
      ? `Your plan ends on ${fmtDate(o.period_end, tz)}.`
      : null;
  const subtitle = [thanks, when].filter(Boolean).join(" ") || null;

  const line =
    !o.free && price && now
      ? `${now} ${every} instead of ${price}${n != null ? `, for ${plural(n, "payment")}` : ""}.`
      : o.free && price
        ? `Then ${price} ${every}.`
        : o.free
          ? null
          : // No fixed price to state (usage-billed items): say what the big figure covers.
            n == null
            ? "On every payment."
            : n === 1
              ? "On your next payment."
              : `On your next ${n} payments.`;
  const saving = o.saving_minor ? `You save ${money(o.saving_minor, cur)}.` : null;

  const name = plan ?? "my plan";
  const button = ended
    ? o.free
      ? `Restart ${name} free`
      : now
        ? `Restart ${name} for ${now}`
        : `Restart ${name} with this offer`
    : now && !o.free
      ? `Keep ${name} for ${now}`
      : plan
        ? `Keep ${plan} with this offer`
        : "Keep my plan with this offer";

  const after =
    n != null && price && !o.free
      ? `Back to ${price} ${every} after ${plural(n, "payment")}.`
      : null;
  const today = ended
    ? o.free
      ? "Nothing to pay today."
      : now
        ? `You pay ${now} today.`
        : "You pay the first payment today."
    : "Nothing to pay now.";
  const terms = [today, after, "Cancel any time. Prices are before tax."].filter(Boolean).join(" ");

  const ends = o.expires_at ? `This offer ends on ${fmtDate(o.expires_at, tz)}.` : null;
  // The pill over the price: "30% off · next 3 payments".
  const tag =
    n != null && !o.free ? `${big} · ${ended ? "first" : "next"} ${plural(n, "payment")}` : big;
  const priceLine =
    !o.free && price && now
      ? { was: price, now, per: `/ ${every.replace(/^(a|every) /, "")}` }
      : null;
  const ticks = [
    today,
    priceLine ? null : line,
    o.saving_minor
      ? `You save ${money(o.saving_minor, cur)}${n != null ? ` over ${plural(n, "payment")}` : ""}.`
      : null,
    after ? `${after} Cancel any time.` : "Cancel any time.",
  ].filter((t): t is string => !!t);
  return {
    tag,
    priceLine,
    ticks,
    title,
    subtitle,
    big,
    line,
    saving,
    button,
    terms,
    ends,
    listLabel: ended ? "Included" : "You keep",
  };
}

/** The offer card and the claim button: the body of the dialog and of the page. */
export function WinbackBody({
  offer,
  busy,
  onClaim,
}: {
  offer: PortalWinbackOffer;
  busy: boolean;
  onClaim: () => void;
}) {
  const c = winbackCopy(offer);
  return (
    <div className="sf-offers flex flex-col gap-3">
      <OfferCard tag={c.tag} price={c.priceLine} ticks={c.ticks} />
      {offer.included && offer.included.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{c.listLabel}: </span>
          {offer.included.join(" · ")}
        </p>
      ) : null}
      <Button size="lg" className="h-11 w-full" disabled={busy} onClick={onClaim}>
        {c.button}
      </Button>
    </div>
  );
}

/** Embedded: the restart checkout opens in a new tab. */
export function WinbackCheckoutLink({ url }: { url: string | null }) {
  if (!url) return null;
  return (
    <Alert tone="info" title="Pay in a new tab">
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-primary hover:underline"
      >
        Open the checkout
      </a>
    </Alert>
  );
}

/** "Not now" and the small print: declining is as easy as claiming. */
export function WinbackFooter({
  offer,
  busy,
  onDecline,
}: {
  offer: PortalWinbackOffer;
  busy: boolean;
  onDecline: () => void;
}) {
  const c = winbackCopy(offer);
  return (
    <div className="flex w-full flex-col items-center gap-1.5">
      <Button
        variant="ghost"
        className="w-full text-muted-foreground"
        disabled={busy}
        onClick={onDecline}
      >
        Not now
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        {[c.ends, "Prices are before tax."].filter(Boolean).join(" ")}
      </p>
    </div>
  );
}

/**
 * Claim the offer. In term the plan continues at once; ended opens the restart checkout in
 * this window (or frame), where the customer pays the first discounted payment.
 */
export function useWinbackClaim(
  offer: PortalWinbackOffer,
  claim: () => Promise<{ ok: true; url: string | null } | { ok: false; error: string }>,
  onClaimed: () => void,
) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  /** Embedded: the checkout cannot open inside the business's frame, so it opens in a tab. */
  const embedded = useEmbed().origin != null;
  const [link, setLink] = React.useState<string | null>(null);
  const run = React.useCallback(async () => {
    setBusy(true);
    setError(null);
    const res = await claim();
    if (!res.ok) {
      setBusy(false);
      setError(res.error);
      return;
    }
    if (res.url) {
      embedNotify("winback", { outcome: "checkout", subscription: offer.subscription });
      if (embedded) {
        setBusy(false);
        setLink(res.url);
        return;
      }
      window.location.assign(res.url);
      return;
    }
    embedNotify("winback", { outcome: "claimed", subscription: offer.subscription });
    setBusy(false);
    onClaimed();
  }, [claim, embedded, offer.subscription, onClaimed]);
  return { busy, error, run, link };
}

/** The portal's offer, in a dialog opened from the banner. */
export function WinbackDialog({
  offer,
  claim,
  onClose,
  onClaimed,
}: {
  offer: PortalWinbackOffer;
  claim: () => Promise<{ ok: true; url: string | null } | { ok: false; error: string }>;
  onClose: () => void;
  onClaimed: () => void;
}) {
  const c = winbackCopy(offer);
  const { busy, error, run, link } = useWinbackClaim(offer, claim, onClaimed);
  return (
    <Dialog open onOpenChange={(o) => (o ? null : onClose())}>
      {/* `data-brand`: Radix portals the dialog outside the storefront's brand wrapper. */}
      <DialogContent size="sm" data-brand className="flex max-h-[85vh] flex-col overflow-hidden">
        <DialogHeader className="pr-12">
          <DialogTitle>{c.title}</DialogTitle>
          {c.subtitle ? <DialogDescription>{c.subtitle}</DialogDescription> : null}
        </DialogHeader>
        <div className="-mx-6 min-h-0 flex-1 space-y-3 overflow-y-auto px-6">
          <WinbackBody offer={offer} busy={busy} onClaim={() => void run()} />
          <WinbackCheckoutLink url={link} />
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <WinbackFooter offer={offer} busy={busy} onDecline={onClose} />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The portal banner: shown on the plan list when the customer has an offer. */
export function WinbackBanner({
  offer,
  claim,
}: {
  offer: PortalWinbackOffer;
  claim: () => Promise<{ ok: true; url: string | null } | { ok: false; error: string }>;
}) {
  const [open, setOpen] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const c = winbackCopy(offer);
  if (done)
    return (
      <p role="status" className="rounded-xl border bg-card px-4 py-3 text-sm">
        Your plan continues with the discount.
      </p>
    );
  return (
    <>
      <div className="sf-offer-card flex flex-wrap items-center gap-3 rounded-xl px-4 py-3">
        <span className="sf-offer-icon flex size-9 shrink-0 items-center justify-center rounded-md bg-card shadow-sm">
          <Gift className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-semibold">{c.title}</p>
          <p className="text-muted-foreground">
            {[c.big, c.ends].filter(Boolean).join(". ").replace(/\.\./g, ".")}
          </p>
        </div>
        <Button size="sm" className="min-h-11" onClick={() => setOpen(true)}>
          View offer
        </Button>
      </div>
      {open ? (
        <WinbackDialog
          offer={offer}
          claim={claim}
          onClose={() => setOpen(false)}
          onClaimed={() => {
            setOpen(false);
            setDone(true);
            // The refresh that follows takes the banner away, so the toast confirms it.
            toast.success("Discount applied. Your plan continues.");
          }}
        />
      ) : null}
    </>
  );
}

/** The banner on the portal's plan tab, with the portal's own claim. */
export function PortalWinback({ offer }: { offer: PortalWinbackOffer }) {
  const session = usePortalSession();
  const claim = React.useCallback(
    () => portalClaimWinbackAction(session, window.location.origin),
    [session],
  );
  return <WinbackBanner offer={offer} claim={claim} />;
}
