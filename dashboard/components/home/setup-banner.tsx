import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { SetupStep } from "@/lib/setup-readiness";

/**
 * One line on Home while setup is open: how far along, the next step and its own button.
 * The full list is on Get started. `null` = the steps could not be read.
 */
export function SetupBanner({ biz, steps }: { biz: string; steps: SetupStep[] | null }) {
  if (steps === null)
    return (
      <Alert tone="error" className="mb-6">
        We could not load the setup steps. Reload the page.
      </Alert>
    );
  const next = steps.find((s) => !s.done);
  if (!next) return null;
  const done = steps.filter((s) => s.done).length;
  return (
    <section
      aria-label="Setup"
      className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border bg-card px-5 py-3"
    >
      <div className="flex min-w-0 flex-[1_1_18rem] flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-sm font-medium">
          Setup: {done} of {steps.length} done
        </p>
        <div aria-hidden className="h-1.5 w-28 shrink-0 overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-primary" style={{ width: `${(done / steps.length) * 100}%` }} />
        </div>
        <p className="min-w-0 text-sm text-muted-foreground">
          Next: <span className="font-medium text-foreground">{next.label}</span>
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm">
          <Link href={next.href}>{next.cta}</Link>
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link href={`/businesses/${biz}/get-started`}>View all steps</Link>
        </Button>
      </div>
    </section>
  );
}
