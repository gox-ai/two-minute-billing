"use client";

// The subscription's checkout links a buyer can still pay on. A link keeps the lines it was
// created with, so one made before a currency change still bills the old currency: it shows
// here, flagged, with Revoke.

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/patterns/chip";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useDisplayTz } from "@/components/business-tz";
import { fmtDateTime } from "@/lib/format-date";
import type { OpenCheckoutLink } from "@/lib/api/subscriptions";
import { revokeCheckoutLinkAction } from "@/app/(dashboard)/businesses/[biz]/subscriptions/actions";

const kindOf = (l: OpenCheckoutLink) =>
  l.reactivate
    ? "Restart"
    : l.mode === "change"
      ? "Change"
      : l.mode === "purchase"
        ? "Purchase"
        : "Sign-up";

export function OpenCheckoutLinks({
  biz,
  sub,
  links,
  currency,
  priceNames,
  canRevoke,
}: {
  biz: string;
  sub: string;
  links: OpenCheckoutLink[];
  /** The subscription's currency: a link in another one is flagged. */
  currency: string;
  /** Price id → a readable name. */
  priceNames: Record<string, string>;
  canRevoke: boolean;
}) {
  const tz = useDisplayTz();
  const [confirm, setConfirm] = React.useState<OpenCheckoutLink | null>(null);
  const [pending, startTransition] = React.useTransition();

  const revoke = (l: OpenCheckoutLink) =>
    new Promise<void>((resolve) =>
      startTransition(async () => {
        const res = await revokeCheckoutLinkAction(biz, sub, l.id);
        if (res.ok) toast.success("Link revoked.");
        else toast.error(res.error);
        setConfirm(null);
        resolve();
      }),
    );

  return (
    <>
      <Table phone="stack">
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">Link</TableHead>
            <TableHead>Line items</TableHead>
            <TableHead>Expires</TableHead>
            <TableHead phone="aside" className="pr-5 text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {links.map((l) => {
            const currencies = [...new Set(l.items.map((i) => i.currency))];
            const other = currencies.find((c) => c !== currency);
            return (
              <TableRow key={l.id}>
                <TableCell className="pl-5">
                  <span className="font-medium">{kindOf(l)}</span>
                  <div className="text-xs text-muted-foreground">
                    Created {fmtDateTime(l.created_at, tz)}
                  </div>
                </TableCell>
                <TableCell>
                  {l.items.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span>
                        {l.items
                          .map((i) => `${priceNames[i.price] ?? i.price} × ${i.quantity}`)
                          .join(", ")}
                      </span>
                      {other ? <Chip tone="red">{other}</Chip> : null}
                    </div>
                  ) : (
                    <span className="text-muted-foreground">
                      The subscription&rsquo;s line items
                    </span>
                  )}
                  {other ? (
                    <div className="text-xs text-muted-foreground">
                      Bills in {other}. The subscription is in {currency}.
                    </div>
                  ) : null}
                  {l.coupons.length > 0 ? (
                    <div className="text-xs text-muted-foreground">
                      Coupons: {l.coupons.join(", ")}
                    </div>
                  ) : null}
                </TableCell>
                <TableCell>{fmtDateTime(l.expires_at, tz)}</TableCell>
                <TableCell className="pr-5 text-right">
                  {canRevoke ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={pending}
                      onClick={() => setConfirm(l)}
                    >
                      Revoke
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => {
          if (!o) setConfirm(null);
        }}
        title="Revoke this link?"
        description="The customer can no longer pay on this link. You cannot undo this."
        confirmLabel="Revoke link"
        destructive
        onConfirm={() => (confirm ? revoke(confirm) : undefined)}
      />
    </>
  );
}
