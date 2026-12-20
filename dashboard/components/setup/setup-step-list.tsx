import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SetupStep } from "@/lib/setup-readiness";

/**
 * The setup steps, done ones struck through. With `lead`, the first open step gets the filled
 * button; a page passes it to one list only, so it keeps one filled action.
 */
export function SetupStepList({ steps, lead = false }: { steps: SetupStep[]; lead?: boolean }) {
  const next = lead ? steps.find((s) => !s.done) : undefined;
  return (
    // A narrow card puts each step's buttons under its text, so the text keeps the width.
    <ol className="@container space-y-3">
      {steps.map((step) => (
        <li key={step.id} className="flex flex-wrap items-start gap-x-3 gap-y-2">
          <span
            aria-hidden
            className={cn(
              "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border",
              step.done
                ? "border-transparent bg-success-soft text-success"
                : "border-input text-muted-foreground",
            )}
          >
            {step.done ? <Check className="size-3" /> : null}
          </span>
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                "text-sm font-medium",
                step.done && "text-muted-foreground line-through",
              )}
            >
              {step.label}
              {step.done ? <span className="sr-only"> (done)</span> : null}
            </p>
            {step.done ? null : (
              <p className="mt-0.5 text-sm text-muted-foreground">{step.detail}</p>
            )}
          </div>
          {step.done ? null : (
            <div className="flex shrink-0 flex-wrap justify-end gap-2 @max-[32rem]:basis-full @max-[32rem]:justify-start @max-[32rem]:pl-8">
              {step.alt ? (
                <Button asChild size="sm" variant="outline">
                  <Link href={step.alt.href}>{step.alt.cta}</Link>
                </Button>
              ) : null}
              <Button asChild size="sm" variant={step.id === next?.id ? "default" : "outline"}>
                <Link href={step.href}>{step.cta}</Link>
              </Button>
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
