import Link from "next/link";
import { RecordCard } from "@/components/patterns/record-page";
import { StatusChip } from "@/components/patterns/chip";
import { money } from "@/lib/format";
import type { BusinessSetup } from "@/lib/setup-readiness";
import { TryCheckoutButton } from "./try-checkout-button";

/**
 * "See it work", in test mode: pay a hosted checkout for the sample plan as a customer, then
 * see what it made. Every line here is a record the engine returned; nothing is assumed.
 */
export function SeeItWorkCard({
  biz,
  checkout,
  canTry,
}: {
  biz: string;
  checkout: NonNullable<BusinessSetup["test_checkout"]> | null;
  canTry: boolean;
}) {
  const base = `/businesses/${biz}`;
  if (!checkout)
    return (
      <RecordCard title="See it work" meta="About 2 minutes">
        <p className="text-sm text-muted-foreground">
          Pay a checkout as a customer, with the test gateway. We add a sample plan if this business
          does not have one. Nothing here bills a real customer.
        </p>
        <div className="mt-3">
          {canTry ? (
            <TryCheckoutButton biz={biz} />
          ) : (
            <p className="text-sm text-muted-foreground">
              An admin can run this. It needs permission to manage test tools and checkout sessions.
            </p>
          )}
        </div>
      </RecordCard>
    );

  const rows: Array<{ label: string; href: string; text: string; status?: string | null }> = [];
  if (checkout.customer)
    rows.push({
      label: "Customer",
      href: `${base}/customers/${checkout.customer}`,
      text: "View customer",
    });
  if (checkout.subscription)
    rows.push({
      label: "Subscription",
      href: `${base}/subscriptions/${checkout.subscription}`,
      text: "View subscription",
    });
  if (checkout.invoice)
    rows.push({
      label: "First invoice",
      href: `${base}/invoices/${checkout.invoice}`,
      text: [
        checkout.invoice_number ?? "View invoice",
        checkout.total_minor != null && checkout.currency
          ? money(checkout.total_minor, checkout.currency)
          : null,
      ]
        .filter(Boolean)
        .join(" · "),
      status: checkout.invoice_status,
    });
  return (
    <RecordCard title="See it work" meta="A test checkout was paid">
      <p className="text-sm text-muted-foreground">
        The checkout made these records. Open them to see the invoice, the payment and what happens
        at renewal.
      </p>
      <dl className="mt-3 divide-y rounded-md border">
        {rows.map((r) => (
          <div key={r.label} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
            <dt className="w-32 shrink-0 text-sm text-muted-foreground">{r.label}</dt>
            <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm">
              <Link href={r.href} className="text-primary hover:underline">
                {r.text}
              </Link>
              {r.status ? <StatusChip status={r.status} /> : null}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex flex-wrap gap-2">
        {canTry ? <TryCheckoutButton biz={biz} again /> : null}
        <Link href={`${base}/emails`} className="self-center text-sm text-primary hover:underline">
          View emails
        </Link>
        <Link href={`${base}/events`} className="self-center text-sm text-primary hover:underline">
          View events
        </Link>
      </div>
    </RecordCard>
  );
}
