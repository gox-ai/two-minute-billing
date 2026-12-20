"use client";

import * as React from "react";
import { Gift } from "lucide-react";
import { embedNotify } from "@/components/embed-bridge";
import type { PortalWinbackOffer } from "@/lib/portal-api";
import { usePortalSession } from "../portal-session-context";
import { portalClaimWinbackAction } from "../actions";
import { CancelFlowNotice } from "../cancel/cancel-flow-page";
import { HeroIcon, ModalBody, ModalHeader, RetentionSurface } from "../retention-modal";
import {
  WinbackBody,
  WinbackCheckoutLink,
  WinbackFooter,
  useWinbackClaim,
  winbackCopy,
} from "../winback-offer";

/** The win-back offer as a page; at the end it says what happened and tells the framing page. */
export function WinbackPage({
  offer,
  preview = false,
  framed,
}: {
  offer: PortalWinbackOffer;
  /** A dashboard preview: nothing changes. */
  preview?: boolean;
  framed: boolean;
}) {
  const session = usePortalSession();
  const [done, setDone] = React.useState<null | "claimed" | "declined">(null);
  const claim = React.useCallback(async () => {
    if (preview) return { ok: true as const, url: null };
    return portalClaimWinbackAction(session, window.location.origin, "/portal/winback");
  }, [preview, session]);
  const { busy, error, run, link } = useWinbackClaim(offer, claim, () => setDone("claimed"));
  const c = winbackCopy(offer);
  if (done)
    return (
      <CancelFlowNotice
        done={done === "claimed"}
        title={
          preview
            ? done === "claimed"
              ? "Preview: the customer claims the offer here. Nothing changed."
              : "Preview: the customer declines the offer. Nothing changed."
            : done === "claimed"
              ? "Your plan continues with the discount."
              : "No changes. You can come back to this offer until it ends."
        }
        session={session}
        showBack={!framed && !preview}
      />
    );
  return (
    <RetentionSurface framed={framed}>
      <ModalHeader framed={framed} center>
        <HeroIcon tone="brand">
          <Gift className="size-6" />
        </HeroIcon>
        <h1 className="mt-2 text-xl font-semibold tracking-tight">{c.title}</h1>
        {c.subtitle ? <p className="text-sm text-muted-foreground">{c.subtitle}</p> : null}
      </ModalHeader>
      <ModalBody>
        <WinbackBody offer={offer} busy={busy} onClaim={() => void run()} />
        <WinbackCheckoutLink url={link} />
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </ModalBody>
      <footer className="shrink-0 px-6 pt-1 pb-5">
        <WinbackFooter
          offer={offer}
          busy={busy}
          onDecline={() => {
            embedNotify("winback", { outcome: "declined", subscription: offer.subscription });
            setDone("declined");
          }}
        />
      </footer>
    </RetentionSurface>
  );
}
