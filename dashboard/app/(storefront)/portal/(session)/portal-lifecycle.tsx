"use client";

import { embedNotify, useEmbed } from "@/components/embed-bridge";
import { CalendarDays } from "lucide-react";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SelectField } from "@/components/ui/select-field";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { money } from "@/lib/format";
import { fmtDate } from "@/lib/format-date";
import type {
  PortalCancelFlow,
  PortalLifecycleAction,
  PortalRetentionOffer,
  PortalSubscription,
} from "@/lib/portal-api";
import {
  portalCancelFlowAction,
  portalSubscriptionLifecycleAction,
  portalTakeRetentionOfferAction,
} from "./actions";
import { usePortalSession } from "./portal-session-context";
import { pauseCopy } from "./portal-change-view";
import {
  FollowUp,
  ModalBody,
  ModalFooter,
  ModalHeader,
  OfferCard,
  OptionRows,
  RetentionSurface,
  Segmented,
  StepIndicator,
} from "./retention-modal";

type Actions = NonNullable<PortalSubscription["actions"]>;

/** What Keep commits the buyer to: the renewal date, its amount, and how it is collected. */
function keepDescription(
  renewsOn: string | null,
  payment: { amount_due_minor: number; currency: string } | null,
  canCharge: boolean,
): string {
  const amount = payment ? money(payment.amount_due_minor, payment.currency) : null;
  if (!renewsOn)
    return canCharge
      ? "Your subscription continues and renews as usual."
      : "Your subscription continues and renews as usual. Add a payment method so that we can collect your payments.";
  if (canCharge)
    return amount
      ? `Your subscription continues. It renews on ${renewsOn}, and we charge you ${amount} on that date.`
      : `Your subscription continues. It renews on ${renewsOn}, and we charge you on that date.`;
  return amount
    ? `Your subscription continues. It renews on ${renewsOn} for ${amount}. Add a payment method before that date so that we can collect it.`
    : `Your subscription continues. It renews on ${renewsOn}. Add a payment method before that date so that we can collect the payment.`;
}

/**
 * Keep (undo a scheduled cancel): the "will not renew" sentence with a filled button beside it.
 * PlanCard renders it in place of the bare sentence when the engine offers `reactivate`.
 */
export function PortalKeepSubscription({
  subscription,
  sentence,
  periodEndLabel,
  payment,
  canCharge,
}: {
  subscription: string;
  sentence: React.ReactNode;
  /** The date the subscription ends, in the business timezone, or null. */
  periodEndLabel: string | null;
  /** The renewal Keep restores, priced by the engine; null when it cannot be priced. */
  payment: { amount_due_minor: number; currency: string } | null;
  /** A saved payment method we can charge. Without one, the dialog cannot promise a charge. */
  canCharge: boolean;
}) {
  const session = usePortalSession();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex-[1_1_14rem] text-sm text-muted-foreground">{sentence}</p>
        <Button
          size="sm"
          onClick={() => {
            setError(null);
            setOpen(true);
          }}
        >
          Keep subscription
        </Button>
      </div>
      {error && !open ? <Alert tone="error">{error}</Alert> : null}
      {open ? (
        <ConfirmDialog
          brand
          open
          onOpenChange={(o) => {
            if (!o) setOpen(false);
          }}
          title="Keep your subscription?"
          description={keepDescription(periodEndLabel, payment, canCharge)}
          confirmLabel="Keep subscription"
          cancelLabel="Go back"
          onConfirm={async () => {
            const res = await portalSubscriptionLifecycleAction(
              session,
              subscription,
              "reactivate",
            );
            if (!res.ok) setError(res.error ?? null);
            else {
              embedNotify("subscription_changed", { subscription, change: "cancel_withdrawn" });
              toast.success("Subscription kept.");
              router.refresh();
            }
            setOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * Cancel, pause and resume on the buyer's own subscription. Keep is `PortalKeepSubscription`.
 * Each link renders only when the engine says the business offers it AND the subscription's
 * state allows it. Refreshes after each action: status and dates are the server's.
 */
export function PortalLifecycle({
  subscription,
  actions,
  periodEndLabel,
  resumeStartsNewPeriod,
}: {
  subscription: string;
  actions: Actions;
  /** The current period's end in the business timezone, or null. */
  periodEndLabel: string | null;
  /** The paid period ended during the pause, so a resume bills a new one. */
  resumeStartsNewPeriod: boolean;
}) {
  const session = usePortalSession();
  const router = useRouter();
  const [confirming, setConfirming] = React.useState<Exclude<
    PortalLifecycleAction,
    "cancel" | "reactivate"
  > | null>(null);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const params = useSearchParams();
  // A "cancel" link (Phase 4b) for this subscription opens the cancel flow.
  React.useEffect(() => {
    if (actions.cancel && params.get("cancel") === subscription) setCancelOpen(true);
  }, [actions.cancel, params, subscription]);

  const cancel = actions.cancel;
  if (!cancel && !actions.pause && !actions.resume) return null;

  async function run(action: PortalLifecycleAction, reasonCode?: string) {
    setError(null);
    const res = await portalSubscriptionLifecycleAction(session, subscription, action, reasonCode);
    if (!res.ok) {
      setError(res.error ?? null);
      return false;
    }
    embedNotify("subscription_changed", { subscription, change: action });
    if (action === "pause") toast.success("Subscription paused.");
    else if (action === "resume") toast.success("Subscription resumed.");
    router.refresh();
    return true;
  }

  const until = periodEndLabel ? ` until ${periodEndLabel}` : " until the end of this period";
  const confirmCopy: Record<"resume", { title: string; description: string; label: string }> = {
    resume: {
      title: "Resume your subscription?",
      description: resumeStartsNewPeriod
        ? "Charges for your plan start again. We charge you today for the new period."
        : "Charges for your plan start again at your next renewal.",
      label: "Resume subscription",
    },
  };

  const link = "text-xs font-medium text-primary transition-colors hover:underline";

  return (
    <div className="border-t px-5 py-3">
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {actions.resume ? (
          <button type="button" className={link} onClick={() => setConfirming("resume")}>
            Resume subscription
          </button>
        ) : null}
        {actions.pause ? (
          <button type="button" className={link} onClick={() => setConfirming("pause")}>
            Pause subscription
          </button>
        ) : null}
        {cancel ? (
          <button
            type="button"
            className={link}
            onClick={() => {
              setError(null);
              setCancelOpen(true);
            }}
          >
            Cancel subscription
          </button>
        ) : null}
      </div>
      {error && !cancelOpen ? (
        <Alert tone="error" className="mt-2 text-xs">
          {error}
        </Alert>
      ) : null}

      {confirming === "pause" ? (
        <PauseDialog
          sentences={pauseCopy(actions.pause_terms, periodEndLabel)}
          onClose={() => setConfirming(null)}
          onConfirm={async () => {
            await run("pause");
            setConfirming(null);
          }}
        />
      ) : confirming ? (
        <ConfirmDialog
          brand
          open
          onOpenChange={(o) => {
            if (!o) setConfirming(null);
          }}
          title={confirmCopy[confirming].title}
          description={confirmCopy[confirming].description}
          confirmLabel={confirmCopy[confirming].label}
          cancelLabel="Go back"
          onConfirm={async () => {
            await run(confirming);
            setConfirming(null);
          }}
        />
      ) : null}

      {cancel && cancelOpen ? (
        <CancelFlowDialog
          subscription={subscription}
          until={until}
          timing={cancel.timing}
          onClose={() => setCancelOpen(false)}
          onDone={() => {
            setCancelOpen(false);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

type Step = "reason" | "offers" | "confirm";

/**
 * The cancel flow: a reason (when the business asks), offers (when it makes any), then the
 * cancel. Every step moves toward the cancel in one click, so an offer never traps anyone.
 * With no offers and an optional reason it is one dialog, as before Phase 3. When the
 * business offers by reason (`reason_first`), the reason comes first and the offers for it
 * load after.
 */
export function CancelFlowDialog({
  subscription,
  until,
  timing,
  onClose,
  onDone,
  asPage = false,
  preview = false,
}: {
  subscription: string;
  until: string;
  timing: "immediately" | "end_of_term";
  onClose: () => void;
  /** After an offer or the cancel: `outcome` says which. */
  onDone: (outcome: "offer_accepted" | "cancelled") => void;
  /** Render in the page (the cancel flow page) instead of a dialog. */
  asPage?: boolean;
  /** A dashboard preview: the steps run, nothing changes, so no "done" toast. */
  preview?: boolean;
}) {
  const session = usePortalSession();
  const framed = useEmbed().origin != null;
  const [flow, setFlow] = React.useState<PortalCancelFlow | null>(null);
  const [step, setStep] = React.useState<Step | null>(null);
  /** The reason step is part of this flow (for "Step 1 of 2"). */
  const [hadReason, setHadReason] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [comment, setComment] = React.useState("");
  const [competitor, setCompetitor] = React.useState("");
  /** Typed when the business has no list, or after "Other". */
  const [competitorText, setCompetitorText] = React.useState("");
  const [months, setMonths] = React.useState("");
  /** Answers to the follow-up questions of the selected reason, by question key. */
  const [answers, setAnswers] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  // Only offers the customer actually saw count as "shown" for the saves report.
  const [sawOffers, setSawOffers] = React.useState(false);
  /** Which of the two shown offers leads: 0 = the one the reason ranks first. */
  const [leadIndex, setLeadIndex] = React.useState(0);

  React.useEffect(() => {
    void portalCancelFlowAction(session, subscription).then((res) => {
      if (!res.ok || !res.data) {
        setError(res.error ?? "We could not load the cancel options.");
        setStep("confirm");
        return;
      }
      const f = res.data;
      setFlow(f);
      const pause = f.offers.find((o) => o.offer === "pause");
      if (pause && pause.offer === "pause" && pause.months) setMonths(String(pause.months));
      const askReason = f.reason !== "off" && f.reasons.length > 0;
      // No offers and an optional reason: one dialog with the reason inline.
      if (askReason) setHadReason(true);
      if (f.reason_first && askReason) setStep("reason");
      else if (f.offers.length === 0 && f.reason !== "required") setStep("confirm");
      else if (askReason) setStep("reason");
      else showOffers();
    });
  }, [subscription]);

  const hasOffers = (flow?.offers.length ?? 0) > 0;
  // One offer leads; at most one other is named under it (offers are never stacked).
  const ranked = flow
    ? rankOffers(flow.offers, flow.reasons.find((r) => r.code === reason)?.category ?? null).slice(
        0,
        2,
      )
    : [];
  const lead = ranked[leadIndex] ?? ranked[0] ?? null;
  const alternative = ranked.length > 1 ? ranked[leadIndex === 0 ? 1 : 0]! : null;
  // A competitor reason: which product. From the business's list, or typed.
  const askCompetitor = flow?.reasons.find((r) => r.code === reason)?.category === "competitor";
  const competitorList = flow?.competitors ?? [];
  const typeCompetitor = competitorList.length === 0 || competitor === "Other";
  const competitorValue = askCompetitor
    ? (typeCompetitor ? competitorText.trim() : competitor) || undefined
    : undefined;
  const required = flow?.reason === "required";
  // A new reason has its own questions: answers to the old ones do not carry over.
  const pickReason = (code: string) => {
    setReason(code);
    setAnswers({});
  };
  // The follow-up questions of the selected reason; a required one blocks the next step.
  const questions = flow?.reasons.find((r) => r.code === reason)?.questions ?? [];
  const needsAnswer = questions.some((q) => q.required && !answers[q.key]?.trim());
  const answerValues = Object.fromEntries(
    questions.flatMap((q) => (answers[q.key]?.trim() ? [[q.key, answers[q.key]!.trim()]] : [])),
  );
  const inlineReason =
    step === "confirm" &&
    !!flow &&
    !hasOffers &&
    !required &&
    flow.reason !== "off" &&
    flow.reasons.length > 0;
  const endsNow = (flow?.timing ?? timing) === "immediately";
  function showOffers() {
    setLeadIndex(0);
    setSawOffers(true);
    setStep("offers");
  }

  /** After the reason: load the offers for it when they depend on it, then go on. */
  async function continueFromReason() {
    if (!flow) return;
    if (!flow.reason_first || !reason) return void (hasOffers ? showOffers() : setStep("confirm"));
    setBusy(true);
    setError(null);
    const res = await portalCancelFlowAction(session, subscription, reason);
    setBusy(false);
    if (!res.ok || !res.data)
      return void setError(res.error ?? "We could not load the cancel options.");
    const f = res.data;
    setFlow(f);
    const pause = f.offers.find((o) => o.offer === "pause");
    if (pause && pause.offer === "pause" && pause.months) setMonths(String(pause.months));
    if (f.offers.length > 0) showOffers();
    else setStep("confirm");
  }

  async function takeOffer(offer: PortalRetentionOffer) {
    if (busy) return;
    setBusy(true);
    setError(null);
    // Opened inside the click, so a popup blocker allows it.
    if (offer.offer === "contact") window.open(offer.url, "_blank", "noopener");
    const res = await portalTakeRetentionOfferAction(
      session,
      subscription,
      offer.offer,
      offer.offer === "pause" && offer.customer_chooses && months ? Number(months) : undefined,
      reason || undefined,
      competitorValue,
    );
    setBusy(false);
    if (!res.ok) return void setError(res.error ?? "We could not apply the offer.");
    embedNotify("subscription_changed", {
      subscription,
      change: offer.offer === "pause" || offer.offer === "discount" ? offer.offer : "plan",
    });
    if (preview) toast.info("Preview. Nothing changed.");
    else if (offer.offer === "pause") toast.success("Subscription paused.");
    else if (offer.offer === "downgrade")
      toast.success(res.starts === "now" ? "Plan changed." : "Plan change scheduled.");
    else if (offer.offer === "discount") toast.success("Discount applied.");
    embedNotify("cancel_flow", { outcome: "offer_accepted", subscription, offer: offer.offer });
    onDone("offer_accepted");
  }

  async function confirmCancel() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await portalSubscriptionLifecycleAction(
      session,
      subscription,
      "cancel",
      reason || undefined,
      sawOffers,
      comment || undefined,
      competitorValue,
      answerValues,
    );
    setBusy(false);
    if (!res.ok) return void setError(res.error ?? "We could not cancel the subscription.");
    embedNotify("subscription_changed", { subscription, change: "cancel" });
    embedNotify("cancel_flow", { outcome: "cancelled", subscription });
    toast[preview ? "info" : "success"](
      preview ? "Preview. Nothing changed." : "Subscription cancelled.",
    );
    onDone("cancelled");
  }

  const title =
    step === "reason"
      ? (flow?.copy?.reason_title ?? "Why do you want to cancel?")
      : step === "offers"
        ? (flow?.copy?.offers_title ?? (lead ? OFFER_TITLE[lead.offer] : "Before you go"))
        : (flow?.copy?.confirm_title ?? "Cancel your subscription?");

  const subtitle =
    step === "confirm"
      ? null
      : step === "reason"
        ? hasOffers && !flow?.reason_first
          ? "Your answer helps us to improve. Next, you see options to keep your plan."
          : "Your answer helps us to improve."
        : step === "offers"
          ? thanksLine(flow?.months_subscribed)
          : null;
  const sequence: Step[] = [
    ...(hadReason ? (["reason"] as const) : []),
    ...(hasOffers || sawOffers ? (["offers"] as const) : []),
    "confirm",
  ];
  const stepIndex = step ? sequence.indexOf(step) : -1;
  const previous = stepIndex > 0 ? sequence[stepIndex - 1]! : null;

  const questionFields = questions.map((q) => (
    <div key={q.key} className="flex flex-col gap-1.5">
      <label htmlFor={`cancel-q-${q.key}`} className="text-sm font-medium">
        {q.label}
        {q.required ? "" : " (optional)"}
      </label>
      {q.kind === "yes_no" ? (
        <Segmented
          ariaLabel={q.label}
          value={answers[q.key] ?? ""}
          onValueChange={(v) => setAnswers((a) => ({ ...a, [q.key]: v }))}
          options={[
            { value: "yes", label: "Yes" },
            { value: "no", label: "No" },
          ]}
        />
      ) : (
        <Textarea
          id={`cancel-q-${q.key}`}
          value={answers[q.key] ?? ""}
          onChange={(e) => setAnswers((a) => ({ ...a, [q.key]: e.target.value }))}
          maxLength={1000}
          rows={2}
          className="bg-card"
        />
      )}
    </div>
  ));
  const competitorField = askCompetitor ? (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="cancel-competitor" className="text-sm font-medium">
        Which product? (optional)
      </label>
      {competitorList.length > 0 ? (
        <SelectField
          ariaLabel="Product you change to"
          value={competitor}
          onValueChange={setCompetitor}
          placeholder="Select a product"
          options={[...competitorList, "Other"].map((c) => ({ value: c, label: c }))}
        />
      ) : null}
      {typeCompetitor ? (
        <Input
          id="cancel-competitor"
          value={competitorText}
          onChange={(e) => setCompetitorText(e.target.value)}
          maxLength={60}
          placeholder="Name of the product"
          className="bg-card"
        />
      ) : null}
    </div>
  ) : null;
  const followUp =
    askCompetitor || questions.length > 0 ? (
      <FollowUp>
        {competitorField}
        {questionFields}
      </FollowUp>
    ) : null;
  const body = (
    <>
      {step === null ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
      {step === "reason" && flow ? (
        <OptionRows
          ariaLabel="Reason for cancelling"
          value={reason}
          onValueChange={pickReason}
          options={flow.reasons.map((r) => ({ value: r.code, label: r.label }))}
          after={() => followUp}
        />
      ) : null}
      {step === "confirm" ? (
        <div className="flex items-center gap-3 rounded-xl bg-muted/60 p-3.5">
          <span
            aria-hidden
            className="flex size-9 shrink-0 items-center justify-center rounded-md border bg-card"
          >
            <CalendarDays className="size-4.5" />
          </span>
          <div className="text-sm">
            <p className="font-semibold">
              {flow?.status === "paused"
                ? "Your paused subscription ends now."
                : endsNow
                  ? "Your subscription ends now."
                  : `Your subscription stays active${until}.`}
            </p>
            <p className="text-muted-foreground">
              {flow?.status === "paused"
                ? "It does not resume. You cannot undo this."
                : endsNow
                  ? "You cannot undo this."
                  : `We do not charge your plan again.${
                      flow && !flow.can_undo ? "" : " You can undo this until then."
                    }`}
            </p>
          </div>
        </div>
      ) : null}
      {step === "confirm" && flow && flow.lost_benefits.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">
            {endsNow ? "You lose access to:" : "After that date"}
          </span>
          <ul className="flex flex-col gap-1.5 rounded-xl border p-3.5 text-sm text-muted-foreground">
            {flow.lost_benefits.map((b) => (
              <li key={b} className="flex gap-2.5">
                <span aria-hidden>–</span>
                {b}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {inlineReason && flow ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Reason (optional)</span>
          <SelectField
            ariaLabel="Reason for cancelling"
            value={reason}
            onValueChange={pickReason}
            placeholder="Select a reason"
            options={flow.reasons.map((r) => ({ value: r.code, label: r.label }))}
          />
        </div>
      ) : null}
      {inlineReason && followUp ? followUp : null}
      {step === "confirm" && flow && flow.reason !== "off" ? (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="cancel-comment" className="text-sm font-medium">
            Tell us more (optional)
          </label>
          <Textarea
            id="cancel-comment"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={200}
            rows={3}
          />
        </div>
      ) : null}
      {step === "offers" && flow && lead ? (
        <OfferStep
          flow={flow}
          offer={lead}
          alternative={alternative}
          months={months}
          onMonths={setMonths}
          busy={busy}
          until={until}
          endsNow={endsNow}
          onTake={() => void takeOffer(lead)}
          onSwitch={() => setLeadIndex((i) => (i === 0 ? 1 : 0))}
        />
      ) : null}
      {error ? (
        <Alert tone="error" className="text-xs">
          {error}
        </Alert>
      ) : null}
    </>
  );
  const footer =
    step === null ? null : (
      <>
        {step === "confirm" && previous ? (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              setError(null);
              setStep(previous);
            }}
          >
            Back
          </Button>
        ) : (
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Keep subscription
          </Button>
        )}
        <div className="flex flex-col-reverse gap-2 sm:ml-auto @min-[26rem]/foot:flex-row @min-[26rem]/foot:justify-end">
          {step === "reason" ? (
            <Button
              disabled={busy || (required && !reason) || needsAnswer}
              onClick={() => void continueFromReason()}
            >
              Continue
            </Button>
          ) : step === "offers" ? (
            // Not red: this button only opens the confirm step. Red is for the one button
            // that cancels.
            <Button variant="outline" disabled={busy} onClick={() => setStep("confirm")}>
              Cancel subscription
            </Button>
          ) : (
            <>
              {previous ? (
                <Button variant="outline" onClick={onClose} disabled={busy}>
                  Keep subscription
                </Button>
              ) : null}
              <Button
                variant="destructive"
                onClick={() => void confirmCancel()}
                disabled={busy || needsAnswer}
              >
                {busy ? "Cancelling…" : "Cancel subscription"}
              </Button>
            </>
          )}
        </div>
      </>
    );
  const stepLine = <StepIndicator step={stepIndex + 1} total={sequence.length} />;

  // The cancel flow page (`/portal/cancel`, embeddable): the same steps, in the page.
  if (asPage)
    return (
      <RetentionSurface framed={framed}>
        {step ? (
          <ModalHeader framed={framed}>
            {stepIndex >= 0 ? stepLine : null}
            <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
            {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
          </ModalHeader>
        ) : null}
        <ModalBody>{body}</ModalBody>
        {footer ? <ModalFooter>{footer}</ModalFooter> : null}
      </RetentionSurface>
    );

  return (
    <Dialog open onOpenChange={(o) => (o ? null : onClose())}>
      {/* `data-brand`: Radix portals the dialog outside the storefront's brand wrapper. */}
      <DialogContent size="sm" data-brand className="flex max-h-[85vh] flex-col overflow-hidden">
        <DialogHeader className="pr-12">
          {stepIndex >= 0 ? stepLine : null}
          <DialogTitle>{title}</DialogTitle>
          {subtitle ? <DialogDescription>{subtitle}</DialogDescription> : null}
        </DialogHeader>
        <div className="-mx-6 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-6">{body}</div>
        {footer ? (
          <DialogFooter className="@container/foot sm:justify-between">{footer}</DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

type OfferKind = PortalRetentionOffer["offer"];

/** The offer that leads for each reason category; the first one the rule makes wins. */
const OFFER_ORDER: Record<string, OfferKind[]> = {
  pricing: ["discount", "downgrade", "pause", "contact"],
  competitor: ["discount", "downgrade", "contact", "pause"],
  temporary: ["pause", "discount", "downgrade", "contact"],
  not_needed: ["downgrade", "pause", "discount", "contact"],
  product: ["contact", "discount", "downgrade", "pause"],
  support: ["contact", "discount", "pause", "downgrade"],
};
const DEFAULT_ORDER: OfferKind[] = ["discount", "pause", "downgrade", "contact"];

export function rankOffers(offers: PortalRetentionOffer[], category: string | null) {
  const order = (category && OFFER_ORDER[category]) || DEFAULT_ORDER;
  return [...offers].sort((a, b) => order.indexOf(a.offer) - order.indexOf(b.offer));
}

const OFFER_TITLE: Record<OfferKind, string> = {
  discount: "Stay for less",
  pause: "Need a break instead?",
  downgrade: "Pay less for what you use",
  contact: "Talk to us first",
};

/** "Thanks for 8 months with us." from 3 months; years from 24 months. */
export function thanksLine(months: number | undefined): string | null {
  if (months == null || months < 3) return null;
  if (months >= 24) return `Thanks for ${Math.floor(months / 12)} years with us.`;
  return `Thanks for ${months} months with us.`;
}

/** "a month", "a year", "every 3 months". */
function per(interval: string | null | undefined, count: number | undefined) {
  const unit = interval ?? "month";
  const n = count ?? 1;
  return n > 1 ? `every ${n} ${unit}s` : `a ${unit}`;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Add whole months to an ISO date, as the engine sets a pause's resume date. */
function addMonths(iso: string, months: number) {
  return new Date(new Date(iso).getTime() + months * 30 * 24 * 60 * 60 * 1000).toISOString();
}

/** The short name of an offer, for the "Or" line under the leading one. */
function offerName(o: PortalRetentionOffer, flow: PortalCancelFlow): string {
  if (o.offer === "pause")
    return o.months == null ? "Pause instead" : `Pause up to ${plural(o.months, "month")}`;
  if (o.offer === "downgrade")
    return `Move to ${o.plan}, ${money(o.amount_minor, flow.currency)} ${per(o.interval, o.interval_count)}`;
  if (o.offer === "discount") return o.summary;
  return "Talk to us";
}

/**
 * The offer step: one offer leads, in a card tinted with the business's colour, with the
 * money in real figures. At most one other offer is named under it, and selecting it swaps
 * the two. Cancelling stays one click in the footer.
 */
function OfferStep({
  flow,
  offer: o,
  alternative,
  months,
  onMonths,
  busy,
  until,
  endsNow,
  onTake,
  onSwitch,
}: {
  flow: PortalCancelFlow;
  offer: PortalRetentionOffer;
  alternative: PortalRetentionOffer | null;
  months: string;
  onMonths: (m: string) => void;
  busy: boolean;
  until: string;
  endsNow: boolean;
  onTake: () => void;
  onSwitch: () => void;
}) {
  const tz = flow.timezone ?? null;
  const cur = flow.currency;
  const every = per(
    o.offer === "downgrade" ? o.interval : flow.interval,
    o.offer === "downgrade" ? o.interval_count : flow.interval_count,
  );
  let tag: string | null = null;
  let price: { was: string | null; now: string; per: string } | null = null;
  const ticks: string[] = [];
  let button = "";
  let keepList = false;
  const slash = every.replace(/^a /, "/ ").replace(/^every /, "/ ");
  if (o.offer === "discount") {
    const n = o.payments ?? null;
    keepList = true;
    button = "Apply my discount";
    if (o.free) tag = n == null ? "Free" : n === 1 ? "Next payment free" : `${n} payments free`;
    else if (o.percent_off != null) tag = `${o.percent_off}% off`;
    else if (o.amount_off_minor != null) tag = `${money(o.amount_off_minor, cur)} off`;
    if (!tag) tag = o.summary;
    if (n != null && !o.free) tag += ` · next ${plural(n, "payment")}`;
    if (o.price_minor != null && o.discounted_minor != null && !o.free)
      price = { was: money(o.price_minor, cur), now: money(o.discounted_minor, cur), per: slash };
    else if (o.free && n != null) ticks.push(`No charge for ${plural(n, "payment")}.`);
    else ticks.push(o.summary);
    if (o.saving_minor)
      ticks.push(
        `You save ${money(o.saving_minor, cur)}${n != null ? ` over ${plural(n, "payment")}` : ""}.`,
      );
    if (o.starts_at) ticks.push(`Starts with your payment on ${fmtDate(o.starts_at, tz)}.`);
    if (n != null) ticks.push("Then the usual plan price. Prices are before tax.");
  } else if (o.offer === "pause") {
    keepList = true;
    button = "Pause my subscription";
    tag = "Pause your plan";
    ticks.push("No payments while paused.");
    const m = Number(months) || o.months;
    ticks.push(
      m && flow.today
        ? `Payments start again on ${fmtDate(addMonths(flow.today, m), tz)}. You can resume earlier.`
        : "You resume it when you are ready.",
    );
  } else if (o.offer === "downgrade") {
    button = `Move to ${o.plan}`;
    tag = o.plan;
    price = {
      was: o.current_minor != null ? money(o.current_minor, cur) : null,
      now: money(o.amount_minor, cur),
      per: slash,
    };
    const less = o.current_minor != null ? o.current_minor - o.amount_minor : 0;
    if (less > 0) ticks.push(`${money(less, cur)} less ${per(o.interval, o.interval_count)}.`);
    if (o.includes.length) ticks.push(`Includes ${o.includes.join(", ")}.`);
    ticks.push(
      o.starts === "now"
        ? "Starts now."
        : o.starts_at
          ? `Starts at your next renewal on ${fmtDate(o.starts_at, tz)}.`
          : "Starts at your next renewal.",
    );
  } else {
    button = "Contact us";
    tag = "Talk to us";
    ticks.push("Tell us what is wrong. We can help.");
  }
  const pick = o.offer === "pause" && o.customer_chooses && o.months ? o.months : null;
  return (
    <div className="sf-offers flex flex-col gap-3">
      {flow.note ? <p className="rounded-md bg-muted px-3 py-2 text-sm">{flow.note}</p> : null}
      <OfferCard tag={tag} price={price} ticks={ticks}>
        {pick ? (
          <div
            role="radiogroup"
            aria-label="Pause length"
            className="flex flex-wrap justify-center gap-2"
          >
            {Array.from({ length: Math.min(pick, 6) }, (_, i) => String(i + 1)).map((v) => (
              <Button
                key={v}
                role="radio"
                aria-checked={months === v}
                size="sm"
                variant={months === v ? "ink" : "outline"}
                className="min-h-11"
                onClick={() => onMonths(v)}
              >
                {plural(Number(v), "month")}
              </Button>
            ))}
          </div>
        ) : null}
      </OfferCard>
      <Button size="lg" className="h-11 w-full" disabled={busy} onClick={onTake}>
        {button}
      </Button>
      {alternative ? (
        <p className="text-center text-sm">
          <span className="text-muted-foreground">Or: </span>
          <button
            type="button"
            className="font-medium underline underline-offset-4"
            onClick={onSwitch}
          >
            {offerName(alternative, flow)}
          </button>
        </p>
      ) : null}
      {keepList && flow.lost_benefits.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">You keep: </span>
          {flow.lost_benefits.join(" · ")}
        </p>
      ) : null}
      {!endsNow && until ? (
        <p className="text-center text-xs text-muted-foreground">
          If you cancel, you keep access{until}.
        </p>
      ) : null}
    </div>
  );
}

/**
 * The pause confirm. Not `ConfirmDialog`: its confirm is the merchant's colour, and pausing
 * is a step away from what the merchant wants, so it is ink. The facts are a list, not one
 * paragraph: start, length, charges and the time already paid.
 */
function PauseDialog({
  sentences,
  onClose,
  onConfirm,
}: {
  sentences: string[];
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [pending, setPending] = React.useState(false);
  return (
    <Dialog open onOpenChange={(o) => (o ? null : onClose())}>
      <DialogContent size="sm" data-brand>
        <DialogHeader className="pr-12">
          <DialogTitle>Pause your subscription?</DialogTitle>
          <DialogDescription>{sentences[0]}</DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
          {sentences.slice(1).map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Go back
          </Button>
          <Button
            variant="ink"
            disabled={pending}
            onClick={async () => {
              setPending(true);
              try {
                await onConfirm();
              } finally {
                setPending(false);
              }
            }}
          >
            {pending ? "Pausing…" : "Pause subscription"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
