import { cn } from "@/lib/utils";

/**
 * The look of every "select how to pay" list, in checkout and the portal: one box, hairline
 * rows, the selected row tinted in the brand colour. No ring: a ring per row read as a stack of
 * buttons. Pair with `RadioGroup` + `RadioOption`.
 *
 * A plain module, not `"use client"`, so server components can import the strings.
 */
export const OPTION_LIST = "flex flex-col gap-0 overflow-hidden rounded-md border bg-card";

export function optionRow(selected: boolean, className?: string) {
  return cn(
    "border-t px-4 py-3 transition-colors first:border-t-0",
    selected ? "bg-primary/5" : "hover:bg-muted/40",
    className,
  );
}
