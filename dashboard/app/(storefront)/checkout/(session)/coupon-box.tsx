"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";

/** A refusal the buyer can act on. The engine's own sentence is the reason when it has one. */
function couponRefusal(error: string | undefined): string {
  if (!error || /^No such coupon/.test(error))
    return "We could not apply this coupon. The code is not correct. Check the code and try again.";
  return /^We could not/.test(error) ? error : `We could not apply this coupon. ${error}`;
}
import { checkoutApplyCouponAction, checkoutRemoveCouponAction } from "./actions";
import { useCheckoutSession } from "./session-context";

/**
 * The buyer's coupon box on the hosted checkout (0238). It is its own small card, placed
 * after the details and just above Payment, and stays one line ("Add a coupon code") until the
 * buyer opens it, a code is applied, or a code is refused.
 *
 * Rendered only when `view.allow_coupons` — the merchant's
 * `businesses.allow_customer_coupons`. The routes behind it 403 when that is off, so a box
 * shown regardless would be a control that refuses.
 *
 * **Why it refreshes instead of using what the action returned.** A discount does not only
 * change a chip: it moves the recurring total, and on a change link the whole proration
 * preview. Only the server computes those, so this posts and then `router.refresh()`es, and
 * the page re-renders from one source of truth. Patching the chips locally while the totals
 * beside them came from the previous render is exactly the parity-that-lies failure — the
 * buyer would read a discount that the amount underneath it did not include.
 *
 * A refusal says why, in the buyer's words: the engine's "No such coupon: FOO" (which the
 * route maps to a 404 by its prefix, so it stays as it is) becomes "the code is not correct".
 */
export function CouponBox({
  applied,
  refusals,
  codesLeft,
}: {
  applied: string[];
  refusals: Record<string, string>;
  /** Codes the buyer may still enter. At 0 the field goes: a second code would be refused. */
  codesLeft?: number;
}) {
  const router = useRouter();
  const session = useCheckoutSession();
  const [code, setCode] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [opened, setOpened] = React.useState(false);
  const open = opened || applied.length > 0 || Object.keys(refusals).length > 0 || !!error;

  async function apply(e: React.FormEvent) {
    e.preventDefault();
    const entered = code.trim();
    if (!entered || busy) return;
    setError(null);
    setBusy("apply");
    const res = await checkoutApplyCouponAction(session, entered);
    if (!res.ok) {
      setError(couponRefusal(res.error));
      setBusy(null);
      return;
    }
    // Cleared only on success, so a rejected code stays in the field to be corrected
    // rather than making the buyer retype it to find their typo.
    setCode("");
    setBusy(null);
    router.refresh();
  }

  async function remove(target: string) {
    if (busy) return;
    setError(null);
    setBusy(target);
    const res = await checkoutRemoveCouponAction(session, target);
    setBusy(null);
    if (!res.ok) {
      setError(res.error ?? "We could not remove this coupon. Try again.");
      return;
    }
    router.refresh();
  }

  if (!open) {
    return (
      <Card className="gap-0 py-0">
        <button
          type="button"
          onClick={() => setOpened(true)}
          className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left text-sm"
        >
          <span className="text-muted-foreground">Have a coupon code?</span>
          <span className="text-primary">Add a coupon code</span>
        </button>
      </Card>
    );
  }

  return (
    <Card className="gap-2 px-5 py-3">
      {applied.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {applied.length > 1 ? "Discounts applied" : "Discount applied"}
          </span>
          {applied.map((c) => (
            <span
              key={c}
              className="inline-flex max-w-full items-center gap-1 rounded-md border bg-card px-2 py-0.5 font-mono text-xs wrap-anywhere"
            >
              {c}
              <button
                type="button"
                onClick={() => remove(c)}
                disabled={!!busy}
                aria-label={`Remove ${c}`}
                className="text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      ) : null}

      <CouponRefusals refusals={refusals} />

      {codesLeft === 0 ? null : (
        <form onSubmit={apply} className="flex flex-col gap-1.5">
          <Label htmlFor="checkout-coupon" className="text-sm font-medium">
            Coupon code
          </Label>
          <div className="flex items-center gap-2">
            <Input
              id="checkout-coupon"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                if (error) setError(null);
              }}
              spellCheck={false}
              autoCapitalize="characters"
              autoComplete="off"
              maxLength={100}
              aria-invalid={error ? true : undefined}
              className="min-w-0 flex-1"
            />
            {/* `outline`, not a filled button: on a storefront route `--solid` is rewritten to
            the MERCHANT's raw brand colour (lib/brand.ts), and a full-strength brand button
            for a secondary action shouts over the one that actually completes the
            checkout. */}
            <Button type="submit" variant="outline" disabled={!code.trim() || !!busy}>
              {busy === "apply" ? "Applying…" : "Apply"}
            </Button>
          </div>
          {error ? (
            <p className="text-xs font-medium text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      )}
    </Card>
  );
}

/**
 * Codes on the page that completion would refuse (expired, not yet valid, used up). The
 * totals already leave them out, so the buyer is told why the discount is missing.
 */
export function CouponRefusals({ refusals }: { refusals: Record<string, string> }) {
  const entries = Object.entries(refusals);
  if (entries.length === 0) return null;
  return (
    <Alert tone="error" className="text-xs">
      {entries.map(([code, message]) => (
        <div key={code}>{message}</div>
      ))}
    </Alert>
  );
}
