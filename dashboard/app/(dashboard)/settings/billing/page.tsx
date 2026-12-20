import Link from "next/link";
import { getMe } from "@/lib/api";
import { orgTz } from "@/lib/org-tz-server";
import { requirePermission } from "@/lib/session";
import {
  accountBillingEnabled,
  getAccountBilling,
  type AccountBilling,
} from "@/lib/account-billing";
import { money } from "@/lib/format";
import { fmtDate } from "@/lib/format-date";
import { cn } from "@/lib/utils";
import { BAR_GROW, barStyle, drawKey } from "@/lib/chart-draw";
import { SettingsCard, SettingsPage } from "@/components/settings/settings-layout";
import { ActionButton } from "@/components/action-button";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Chip } from "@/components/patterns/chip";
import { EmptyState, ErrorState } from "@/components/states";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { choosePlanAction } from "./actions";

export const dynamic = "force-dynamic";

const CRUMBS = [{ label: "Settings", href: "/settings" }, { label: "Billing" }];
/** The website's contact page (F1). */
const CONTACT_URL =
  process.env.ACCOUNT_BILLING_CONTACT_URL ?? "https://twominutebilling.com/contact";

/**
 * Our plan for this organization (F4). Cloud only: a self-hosted copy has no account billing,
 * so this route does not exist there.
 */
export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ done?: string; portal_error?: string }>;
}) {
  await requirePermission("settings:manage", "admin");
  if (!accountBillingEnabled()) {
    return (
      <SettingsPage title="Billing" crumbs={CRUMBS}>
        <SettingsCard title="Plan and billing">
          <EmptyState
            title="This setting is not available"
            description="This edition has no account billing, so there is no plan to manage. Return to the settings."
            action={
              <Button asChild size="sm" variant="outline">
                <Link href="/settings">Go to settings</Link>
              </Button>
            }
          />
        </SettingsCard>
      </SettingsPage>
    );
  }
  const { done, portal_error: portalError } = await searchParams;
  // An organization screen: no single business applies, so the organization's timezone.
  const tz = await orgTz();
  let account: AccountBilling;
  try {
    account = await getAccountBilling((await getMe()).id);
  } catch (e) {
    return (
      <SettingsPage title="Billing" crumbs={CRUMBS}>
        <ErrorState title="We could not load your plan" description={(e as Error).message} />
      </SettingsPage>
    );
  }

  const cloud = account.prices[0];
  const steps = cloud?.steps ?? [];
  const band = account.step ? account.step.up_to_minor : account.limit_minor;
  const used = account.usage.volume_minor;
  const over = account.over_limit;
  // The step this month's billing so far falls in: what the paid plan follows.
  const atNow =
    used == null || !steps.length
      ? null
      : (steps.find((s) => s.up_to_minor == null || used <= s.up_to_minor) ?? steps.at(-1)!);
  const top = steps.at(-2)?.up_to_minor ?? null;
  // Applied at checkout to the first paid plan; the page only says so.
  const offer = !account.plan && !account.agreement ? (account.offer ?? null) : null;
  const overLimitRestricted =
    account.status === "restricted" && account.restricted_reason === "over_limit";

  return (
    <SettingsPage
      title="Billing"
      description="Your Two Minute Billing plan. Every feature at every step. Your price follows how much you bill each month."
      crumbs={CRUMBS}
    >
      {portalError ? (
        <Alert tone="error" title="We could not open the billing portal">
          Try again. If it fails again, contact us.
        </Alert>
      ) : null}
      {overLimitRestricted ? (
        <Alert tone="error" title="Your organization is read-only">
          You billed more than your plan covers, so you cannot make changes. Your customers are
          still billed.{" "}
          {account.plan
            ? "Contact us about an agreement to make changes again."
            : "Start the paid plan to make changes again."}
        </Alert>
      ) : account.status === "restricted" ? (
        <Alert tone="error" title="Your organization is read-only">
          Your plan was not paid, so you cannot make changes. Your customers are still billed. Pay
          the open invoice to make changes again.
        </Alert>
      ) : done && account.plan ? (
        <Alert tone="success" title="Your paid plan is active">
          Your price now follows your billing each month.
        </Alert>
      ) : account.live_access === "locked" ? (
        <Alert tone="info" title="Live mode is off">
          Test mode has every feature. Contact us to turn live mode on.
        </Alert>
      ) : null}
      {offer && offer.intervals.includes("month") ? (
        <Alert tone="info" title={`${offer.name}: ${offer.percent_off}% off your first year`}>
          {`Start the paid plan to get this offer. You pay ${offer.percent_off}% less on your first 12 invoices.`}
          {offer.ends_at
            ? ` Start the paid plan on or before ${fmtDate(offer.ends_at, tz)} to get this offer.`
            : null}
        </Alert>
      ) : null}
      {over && !overLimitRestricted ? (
        account.plan ? (
          <Alert tone="warning" title="You billed more than the top step this month">
            Your billing carries on, and your price stays at the top step. Contact us about an
            agreement.
          </Alert>
        ) : (
          <Alert tone="warning" title="You billed more than the Free plan covers this month">
            Your billing carries on. Start the paid plan to cover it. If you stay above the limit,
            we can make your dashboard read-only until you start the paid plan.
          </Alert>
        )
      ) : null}

      <SettingsCard
        title="Current plan"
        actions={
          account.plan || account.restricted_reason === "unpaid" ? (
            // A plain link, not a client navigation: the portal link it opens is single-use.
            <Button asChild size="sm" variant="outline">
              <a data-document-link href="/settings/billing/portal">
                Invoices and payment method
              </a>
            </Button>
          ) : undefined
        }
      >
        <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
          <div>
            <div className="text-xs text-muted-foreground">Plan</div>
            <div className="mt-1 flex items-center gap-2 text-lg font-semibold">
              {account.plan ? account.plan.name : account.agreement ? "Custom agreement" : "Free"}
              {account.plan && account.step ? (
                <Chip>{`${whole(account.step.amount_minor, account.currency)} / month`}</Chip>
              ) : (
                <Chip tone="green">Live mode on</Chip>
              )}
            </div>
            {account.plan?.renews_at ? (
              <div className="mt-1 text-sm text-muted-foreground">
                Renews on {fmtDate(account.plan.renews_at, tz)}
              </div>
            ) : null}
            <div className="mt-1 text-sm text-muted-foreground">
              {account.plan
                ? "Each month you pay the step for your last full month of billing. Every feature."
                : account.agreement
                  ? "Your agreement sets your price."
                  : band != null
                    ? `Free while you bill less than ${money(band, account.currency)} a month. Every feature.`
                    : null}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Billed this month (live mode)</div>
            <div className="mt-1 text-lg font-semibold tabular-nums">
              {money(used, account.currency)}
              {band != null ? (
                <span className="text-sm font-normal text-muted-foreground">
                  {" "}
                  of {money(band, account.currency)}
                </span>
              ) : null}
            </div>
            {band != null && used != null ? (
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  key={drawKey([used, band])}
                  className={cn(
                    BAR_GROW,
                    "h-full rounded-full",
                    over ? "bg-warning" : "bg-primary",
                  )}
                  style={barStyle(Math.min(100, (used / band) * 100))}
                />
              </div>
            ) : null}
            <div className="mt-1 text-xs text-muted-foreground">
              {account.usage.note
                ? "We cannot calculate this yet: an exchange rate is missing."
                : "Payments you collected, less refunds. Updated every night."}
            </div>
          </div>
        </div>
      </SettingsCard>

      {account.agreement ? (
        <SettingsCard title="Prices">
          <p className="px-5 py-4 text-sm text-muted-foreground">
            Your organization is on a custom agreement, so there is no plan to start here.{" "}
            <a data-document-link href={CONTACT_URL} className="text-primary hover:underline">
              Contact us
            </a>{" "}
            to change it.
          </p>
        </SettingsCard>
      ) : cloud && steps.length ? (
        <SettingsCard
          title="Prices"
          meta={`Monthly, in ${account.currency}, before tax.`}
          actions={
            account.plan ? undefined : (
              <ActionButton
                resultAction={choosePlanAction}
                fields={{ price: cloud.id }}
                label="Start the paid plan"
                size="sm"
              />
            )
          }
        >
          <Table phone="stack">
            <TableHeader>
              <TableRow>
                <TableHead>You bill a month</TableHead>
                <TableHead phone="aside" className="text-right">
                  Price a month
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>
                  <span className="flex items-center gap-2">
                    Less than {money(account.free.volume_limit_minor, account.currency)}
                    {!account.plan ? <Chip tone="blue">Your plan</Chip> : null}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">Free</TableCell>
              </TableRow>
              {steps.map((s, i) => (
                <TableRow key={i}>
                  <TableCell>
                    <span className="flex flex-wrap items-center gap-2">
                      {s.up_to_minor != null
                        ? `Up to ${money(s.up_to_minor, account.currency)}`
                        : `More than ${money(top, account.currency)}`}
                      {account.step?.index === i ? <Chip tone="blue">Your step</Chip> : null}
                      {account.plan && atNow === s && account.step?.index !== i ? (
                        <Chip>This month so far</Chip>
                      ) : null}
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {whole(s.amount_minor, account.currency)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="px-5 py-4 text-sm text-muted-foreground">
            {account.plan
              ? "Your step changes by itself. Each month you pay the step for your last full month of billing."
              : "Start the paid plan when you bill more than the Free plan covers. Your first price is the step for this month's billing so far."}{" "}
            Bill more than {money(top, account.currency)} a month, or need a contract?{" "}
            <a data-document-link href={CONTACT_URL} className="text-primary hover:underline">
              Contact us about an agreement
            </a>
            .
          </p>
        </SettingsCard>
      ) : null}
    </SettingsPage>
  );
}

/** A price with no cents when the amount is whole ("$39", not "$39.00"). */
function whole(minor: number, currency: string): string {
  return minor % 100 === 0
    ? money(minor, currency).replace(/[.,]00(?=\D*$)/, "")
    : money(minor, currency);
}
