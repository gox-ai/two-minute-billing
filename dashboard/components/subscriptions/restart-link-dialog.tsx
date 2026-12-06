"use client";

// Send restart link: a reactivating checkout for an ENDED subscription, emailed to the
// customer or shown once to copy. The customer pays the new term on that page; the
// subscription starts again only if the payment succeeds.

import * as React from "react";
import { toast } from "sonner";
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
import { RadioField } from "@/components/ui/radio-group";
import { CopyButton } from "@/components/patterns/copy-button";
import { useDefaultState } from "@/lib/use-default-state";
import {
  createRestartLinkAction,
  createRestartLinkFromSelectionAction,
  type RestartSelection,
} from "@/app/(dashboard)/businesses/[biz]/subscriptions/actions";
import { sendAdhocEmailAction } from "@/app/(dashboard)/businesses/[biz]/emails/actions";

const DESCRIPTION =
  "The customer pays for a new term on a checkout page. The subscription starts again only after the payment succeeds. If the payment fails, it stays cancelled.";

type Outcome =
  | { kind: "link"; url: string; label: string }
  | { kind: "email"; to: string; transport: string | null };

export function RestartLinkDialog({
  biz,
  sub,
  defaultPrice,
  customerEmail,
  canEmail,
}: {
  biz: string;
  sub: string;
  /** The business's `restart_price` setting, preselected. */
  defaultPrice: "current" | "keep";
  /** The customer's billing email; no email option without one. */
  customerEmail: string | null;
  canEmail: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [price, setPrice] = useDefaultState<string>(defaultPrice);
  const [done, setDone] = React.useState<Outcome | null>(null);
  const [pending, startTransition] = React.useTransition();
  const restartPrice = price === "keep" ? "keep" : "current";

  const close = (o: boolean) => {
    setOpen(o);
    if (!o) {
      setDone(null);
      setPrice(defaultPrice);
    }
  };
  const create = () =>
    startTransition(async () => {
      const res = await createRestartLinkAction(biz, sub, restartPrice);
      if (res.ok) setDone({ kind: "link", url: res.url, label: res.label });
      else toast.error(res.error);
    });
  const email = () =>
    startTransition(async () => {
      const res = await sendAdhocEmailAction(biz, {
        type: "subscription_restart",
        subscription: sub,
        restart_price: restartPrice,
      });
      if (res.ok)
        setDone({ kind: "email", to: customerEmail ?? "", transport: res.transport ?? null });
      else toast.error(res.error ?? "We could not send the email.");
    });

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-md px-1 py-0.5 text-left text-sm text-primary hover:underline"
      >
        Send restart link
      </button>
      <Dialog open={open} onOpenChange={close}>
        <DialogContent size="md">
          <DialogHeader className="pr-12">
            <DialogTitle>Send a restart link</DialogTitle>
            <DialogDescription>{DESCRIPTION}</DialogDescription>
          </DialogHeader>
          {done?.kind === "link" ? (
            <LinkCreated url={done.url} label={done.label} />
          ) : done?.kind === "email" ? (
            // `ok` alone is not delivery: the console sink records the email and sends nothing.
            <Alert tone={done.transport === "console" ? "warning" : "success"}>
              {done.transport === "console"
                ? "Recorded in the email log. But this business has no email relay configured, so we did not deliver the email. Configure SMTP in email settings."
                : `Sent to ${done.to}.`}
            </Alert>
          ) : (
            <div className="space-y-2">
              <div className="text-sm font-medium">Price of the new term</div>
              <RadioField
                ariaLabel="Price of the new term"
                value={price}
                onValueChange={setPrice}
                options={[
                  {
                    value: "current",
                    label: "Current price of the plan",
                    hint: "A custom price that you set on the subscription stays.",
                  },
                  { value: "keep", label: "Price the subscription had" },
                ]}
              />
              {canEmail && customerEmail ? (
                <p className="pt-2 text-sm text-muted-foreground">
                  Email the link to {customerEmail}, or create the link to copy it.
                </p>
              ) : null}
            </div>
          )}
          <DialogFooter>
            {done ? (
              <Button type="button" onClick={() => close(false)}>
                Done
              </Button>
            ) : (
              <>
                <Button type="button" variant="outline" onClick={() => close(false)}>
                  Cancel
                </Button>
                {canEmail && customerEmail ? (
                  <Button type="button" variant="outline" onClick={create} disabled={pending}>
                    Create link
                  </Button>
                ) : null}
                <Button
                  type="button"
                  onClick={canEmail && customerEmail ? email : create}
                  disabled={pending}
                >
                  {pending
                    ? "Working…"
                    : canEmail && customerEmail
                      ? "Email the link"
                      : "Create link"}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function LinkCreated({ url, label }: { url: string; label: string }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{label}</p>
      <Alert tone="warning">We do not show the link again after you close this dialog.</Alert>
      <div className="flex items-start gap-2 rounded-md bg-muted/50 px-3 py-2">
        <span className="min-w-0 flex-1 font-mono text-xs break-all">{url}</span>
        <CopyButton value={url} />
      </div>
    </div>
  );
}

/**
 * The Reactivate screen's other way out: a restart link built from the lines, currency and
 * coupon chosen there, for a customer who must pay before the subscription starts again.
 */
export function RestartLinkFromSelection({
  biz,
  sub,
  selection,
  currency,
  subscriptionCurrency,
  lines,
  cannotCarry,
}: {
  biz: string;
  sub: string;
  selection: RestartSelection;
  /** The currency the selected lines bill in. */
  currency: string;
  subscriptionCurrency: string;
  /** One readable row per selected line, such as "Pro, monthly × 1". */
  lines: string[];
  /** Choices on the screen that a checkout cannot carry. The link is refused while any remain. */
  cannotCarry: string[];
}) {
  const [open, setOpen] = React.useState(false);
  const [done, setDone] = React.useState<{ url: string; label: string } | null>(null);
  // The refusal stays in the dialog beside what it refers to; a toast would leave with it.
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const blocked = cannotCarry.length > 0 || selection.items.length === 0;

  const close = (o: boolean) => {
    setOpen(o);
    if (!o) {
      setDone(null);
      setError(null);
    }
  };
  const create = () =>
    startTransition(async () => {
      setError(null);
      const res = await createRestartLinkFromSelectionAction(biz, sub, selection);
      if (res.ok) setDone({ url: res.url, label: res.label });
      else setError(res.error);
    });

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        Send restart link
      </Button>
      <Dialog open={open} onOpenChange={close}>
        <DialogContent size="md">
          <DialogHeader className="pr-12">
            <DialogTitle>Send a restart link</DialogTitle>
            <DialogDescription>{DESCRIPTION}</DialogDescription>
          </DialogHeader>
          {done ? (
            <LinkCreated url={done.url} label={done.label} />
          ) : (
            <div className="space-y-3 text-sm">
              {selection.items.length === 0 ? (
                <Alert tone="warning">Add a plan line before you create the link.</Alert>
              ) : (
                <div className="space-y-1">
                  <div className="font-medium">The new term bills in {currency}</div>
                  <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
                    {lines.map((l, i) => (
                      <li key={i}>{l}</li>
                    ))}
                    {selection.coupons.map((c) => (
                      <li key={c}>Coupon {c}</li>
                    ))}
                  </ul>
                </div>
              )}
              {currency !== subscriptionCurrency && selection.items.length > 0 ? (
                <p className="text-muted-foreground">
                  The subscription changes from {subscriptionCurrency} to {currency} when the
                  customer pays.
                </p>
              ) : null}
              {selection.replace_coupons ? (
                <p className="text-muted-foreground">
                  The discount on the subscription is removed when the customer pays.
                </p>
              ) : null}
              {error ? <Alert tone="error">{error}</Alert> : null}
              {cannotCarry.length > 0 ? (
                <Alert tone="warning">
                  A restart link cannot include {cannotCarry.join(", ")}. Remove{" "}
                  {cannotCarry.length > 1 ? "them" : "it"} on this screen, or reactivate the
                  subscription now.
                </Alert>
              ) : null}
            </div>
          )}
          <DialogFooter>
            {done ? (
              <Button type="button" onClick={() => close(false)}>
                Done
              </Button>
            ) : (
              <>
                <Button type="button" variant="outline" onClick={() => close(false)}>
                  Cancel
                </Button>
                <Button type="button" onClick={create} disabled={pending || blocked}>
                  {pending ? "Working…" : "Create link"}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
