"use client";

import * as React from "react";
import { QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * A UPI QR for this payment, on a computer. RazorPay's image is a 674×1644 poster with a white
 * 460×602 card (UPI marks, the code, "scan and pay") at its centre: the frame shows only the
 * card, with the poster scaled to 674/460 of the frame's width and centred. Without `onOther`
 * and `onCancel` it is only the code: the page around it has its own Pay (checkout).
 */
export function UpiQrPanel({
  imageUrl,
  closesAt,
  onOther,
  onCancel,
  amount,
}: {
  imageUrl: string;
  /** "₹117.00": named in the heading, so the QR reads as the way to pay. */
  amount?: string;
  /** Unix seconds. */
  closesAt: number | null;
  onOther?: () => void;
  onCancel?: () => void;
}) {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = closesAt == null ? null : Math.max(0, Math.round(closesAt - now / 1000));
  const clock =
    left == null ? null : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return (
    <div data-upi-qr className="flex flex-col items-center gap-3 text-center">
      <p className="text-sm font-medium">
        {amount
          ? `Scan to pay ${amount} with any UPI app`
          : "Scan the QR code with a UPI app on your phone"}
      </p>
      <div className="relative aspect-460/602 w-56 overflow-hidden rounded-xl border border-border bg-white">
        {/* eslint-disable-next-line @next/next/no-img-element -- the gateway's own image, sized per payment; next/image would proxy a single-use QR. */}
        <img
          src={imageUrl}
          alt="UPI QR code for this payment"
          className="absolute top-1/2 left-1/2 w-[146.5%] max-w-none -translate-x-1/2 -translate-y-1/2"
        />
      </div>
      <p className="text-sm text-muted-foreground">
        Approve the payment in the app. This page completes by itself.
        {clock ? ` The code stops working in ${clock}.` : ""}
      </p>
      {onOther || onCancel ? (
        <div className="flex w-full flex-col gap-2">
          {onOther ? (
            <Button variant="outline" className="w-full" onClick={onOther}>
              Pay with a card or another method
            </Button>
          ) : null}
          {onCancel ? (
            <Button variant="ghost" className="w-full" onClick={onCancel}>
              Cancel
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Where the UPI QR will be, shown before it can exist: same frame and size as `UpiQrPanel`, so
 * the buyer sees UPI on load and nothing moves when the real code replaces it. A QR is a
 * charge for an exact amount, so the real one waits for the details that set the amount.
 */
export function UpiQrPlaceholder({ creating }: { creating?: boolean }) {
  return (
    <div data-upi-qr-placeholder className="flex flex-col items-center gap-3 text-center">
      <p className="text-sm font-medium">Your UPI QR code</p>
      <div className="flex aspect-460/602 w-56 flex-col items-center justify-center gap-4 overflow-hidden rounded-xl border border-border bg-white px-6">
        <QrCode
          aria-hidden
          className="size-24 text-muted-foreground opacity-30 blur-[2px]"
          strokeWidth={1.25}
        />
        <p className="text-sm font-medium text-foreground">
          {creating
            ? "We are making your QR code."
            : "Enter your details above to see your QR code."}
        </p>
      </div>
    </div>
  );
}
