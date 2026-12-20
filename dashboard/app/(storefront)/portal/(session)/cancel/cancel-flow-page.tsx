"use client";

import * as React from "react";
import { Check } from "lucide-react";
import Link from "next/link";
import { embedNotify, useEmbed } from "@/components/embed-bridge";
import { Button } from "@/components/ui/button";
import { withPortalSession } from "@/lib/portal-path";
import { usePortalSession } from "../portal-session-context";
import { CancelFlowDialog } from "../portal-lifecycle";
import { HeroIcon, RetentionSurface } from "../retention-modal";

type Outcome = "offer_accepted" | "cancelled" | "kept";

/** In a preview the same steps run, and the end says what WOULD have happened. */
const PREVIEW_DONE: Record<Outcome, string> = {
  offer_accepted: "Preview: the customer takes the offer here. Nothing changed.",
  cancelled: "Preview: the subscription is cancelled here. Nothing changed.",
  kept: "Preview: the customer keeps the subscription. Nothing changed.",
};

const DONE: Record<Outcome, string> = {
  offer_accepted: "Your subscription continues with the option you selected.",
  cancelled: "Your subscription is cancelled.",
  kept: "Your subscription continues. Nothing changed.",
};

/** The cancel flow as a page; at the end it says what happened and tells the framing page. */
export function CancelFlowPage({
  subscription,
  until,
  timing,
  preview = false,
}: {
  subscription: string;
  until: string;
  timing: "immediately" | "end_of_term";
  /** A dashboard preview: nothing changes. */
  preview?: boolean;
}) {
  const session = usePortalSession();
  const embed = useEmbed();
  const [outcome, setOutcome] = React.useState<Outcome | null>(null);
  if (outcome)
    return (
      <CancelFlowNotice
        done
        title={(preview ? PREVIEW_DONE : DONE)[outcome]}
        subtitle={
          !preview && outcome === "cancelled" && timing === "end_of_term"
            ? `Your subscription stays active${until}.`
            : null
        }
        session={session}
        // In a frame the business's page decides what comes next.
        showBack={!embed.origin && !preview}
      />
    );
  return (
    <CancelFlowDialog
      asPage
      preview={preview}
      subscription={subscription}
      until={until}
      timing={timing}
      onClose={() => {
        embedNotify("cancel_flow", { outcome: "kept", subscription });
        setOutcome("kept");
      }}
      onDone={(o) => setOutcome(o)}
    />
  );
}

/** A finished or dead-end state, on the same modal surface as the flow. */
export function CancelFlowNotice({
  title,
  subtitle = null,
  session,
  showBack = true,
  done = false,
}: {
  title: string;
  subtitle?: string | null;
  session: string;
  showBack?: boolean;
  /** A success: a check on top. */
  done?: boolean;
}) {
  const framed = useEmbed().origin != null;
  return (
    <RetentionSurface framed={framed}>
      <div className="flex flex-col items-center gap-3 px-6 pt-10 pb-8 text-center">
        {done ? (
          <HeroIcon tone="success">
            <Check className="size-6" />
          </HeroIcon>
        ) : null}
        <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
        {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
        {showBack ? (
          <Button asChild variant="outline" size="sm" className="mt-1">
            <Link href={withPortalSession("/portal", session)}>View your billing</Link>
          </Button>
        ) : null}
      </div>
    </RetentionSurface>
  );
}
