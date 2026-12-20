"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

/**
 * The look shared by the retention pages (cancel flow, win-back): one modal surface. In the
 * business's frame the content IS the modal. It keeps its natural height, because the loader sizes
 * the frame to the page (a page capped at the frame's height could never grow past the loading
 * message); a long page scrolls in the frame and the sticky footer stays in view. On a hosted
 * page it is the same surface as a card.
 */
export function RetentionSurface({
  framed,
  children,
}: {
  framed: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      data-modal-page
      data-framed={framed ? "" : undefined}
      className={cn(
        "mx-auto flex w-full max-w-lg flex-col bg-card",
        !framed && "rounded-xl border",
      )}
    >
      {children}
    </section>
  );
}

/** The top of the modal. `framed` leaves room on the right for the loader's close button. */
export function ModalHeader({
  framed,
  center = false,
  children,
}: {
  framed: boolean;
  center?: boolean;
  children: React.ReactNode;
}) {
  return (
    <header
      className={cn(
        "flex shrink-0 flex-col gap-1 px-6 pt-5",
        framed && "pr-12",
        center && "items-center pt-8 pr-6 text-center",
      )}
    >
      {children}
    </header>
  );
}

/** The scrolling middle of the modal. */
export function ModalBody({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-6 py-4">{children}</div>
  );
}

/** The fixed bottom of the modal: a top border, the quiet action left, the main ones right. */
export function ModalFooter({ children }: { children: React.ReactNode }) {
  return (
    // A container: in a phone-wide frame the buttons stack full width, the main one on top.
    <footer className="@container/foot sticky bottom-0 shrink-0 border-t bg-card px-6 py-4">
      <div className="flex flex-col-reverse gap-2 @min-[26rem]/foot:flex-row @min-[26rem]/foot:items-center @min-[26rem]/foot:justify-between [&_button]:w-full @min-[26rem]/foot:[&_button]:w-auto">
        {children}
      </div>
    </footer>
  );
}

/** "Step 1 of 2", with one small bar per step in the business's colour. */
export function StepIndicator({ step, total }: { step: number; total: number }) {
  if (total < 2) return null;
  return (
    <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
      <span aria-hidden className="flex gap-1">
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={cn("h-1 w-4.5 rounded-full", i < step ? "bg-solid" : "bg-border")}
          />
        ))}
      </span>
      Step {step} of {total}
    </div>
  );
}

/** A real radio group, drawn as selectable rows. What `after` returns shows under its row. */
export function OptionRows({
  ariaLabel,
  value,
  onValueChange,
  options,
  after,
}: {
  ariaLabel: string;
  value: string;
  onValueChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
  after?: (value: string) => React.ReactNode;
}) {
  return (
    <RadioGroup
      aria-label={ariaLabel}
      value={value}
      onValueChange={onValueChange}
      className="gap-2"
    >
      {options.map((o) => (
        <React.Fragment key={o.value}>
          <OptionRow value={o.value} label={o.label} />
          {value === o.value ? after?.(o.value) : null}
        </React.Fragment>
      ))}
    </RadioGroup>
  );
}

function OptionRow({ value, label }: { value: string; label: string }) {
  const id = React.useId();
  return (
    <div className="relative flex items-center gap-3 rounded-xl border bg-card px-3.5 py-2.5 text-sm font-medium transition-colors hover:bg-muted/50 has-data-[state=checked]:border-(--solid) has-data-[state=checked]:bg-solid/10 has-data-[state=checked]:shadow-[inset_0_0_0_1px_var(--solid)]">
      <RadioGroupItem id={id} value={value} className="data-[state=checked]:border-(--solid)" />
      <label
        htmlFor={id}
        className="flex-1 cursor-pointer after:absolute after:inset-0 after:rounded-xl"
      >
        {label}
      </label>
    </div>
  );
}

/** The questions of a selected reason, in a muted well under its row. */
export function FollowUp({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-3 rounded-xl bg-muted/60 p-3.5">{children}</div>;
}

/** A radio group as a two-option segmented control (Yes / No). */
export function Segmented({
  ariaLabel,
  value,
  onValueChange,
  options,
}: {
  ariaLabel: string;
  value: string;
  onValueChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <RadioGroup
      aria-label={ariaLabel}
      value={value}
      onValueChange={onValueChange}
      className="inline-flex w-fit gap-0 overflow-hidden rounded-md border"
    >
      {options.map((o) => (
        <RadioGroupPrimitive.Item
          key={o.value}
          value={o.value}
          className="border-l bg-card px-4 py-1.5 text-sm font-medium outline-none first:border-l-0 focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=checked]:bg-foreground data-[state=checked]:text-background"
        >
          {o.label}
        </RadioGroupPrimitive.Item>
      ))}
    </RadioGroup>
  );
}

/**
 * The offer card, the same in the cancel flow and the win-back page: a pill, the price
 * with the old one struck through, and a checked list. `children` go between price and list.
 */
export function OfferCard({
  tag,
  price,
  ticks,
  children,
}: {
  tag?: string | null;
  price?: { was: string | null; now: string; per: string } | null;
  ticks: string[];
  children?: React.ReactNode;
}) {
  return (
    <div className="sf-offer-card flex flex-col items-center gap-3 rounded-xl p-5 text-center">
      {tag ? (
        <span className="inline-flex items-center rounded-full border bg-card px-2.5 py-0.5 text-xs font-semibold">
          {tag}
        </span>
      ) : null}
      {price ? (
        <p className="flex items-baseline justify-center gap-2">
          {price.was ? <s className="text-muted-foreground">{price.was}</s> : null}
          <strong className="text-2xl font-bold tracking-tight">{price.now}</strong>
          <span className="text-muted-foreground">{price.per}</span>
        </p>
      ) : null}
      {children}
      {ticks.length > 0 ? (
        <ul className="flex w-full flex-col gap-1.5 text-left text-sm">
          {ticks.map((t) => (
            <li key={t} className="flex items-start gap-2">
              <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
              <span>{t}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** A round icon on a soft tile: a check for a finished state, a gift for an offer. */
export function HeroIcon({
  tone,
  children,
}: {
  tone: "success" | "brand";
  children: React.ReactNode;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-12 items-center justify-center",
        tone === "success"
          ? "rounded-full bg-success-soft text-success"
          : "rounded-xl bg-solid/10 text-solid",
      )}
    >
      {children}
    </span>
  );
}
