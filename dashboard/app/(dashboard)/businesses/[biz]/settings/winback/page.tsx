import { requirePermission } from "@/lib/session";
import { ErrorState } from "@/components/states";
import { SettingsPage } from "@/components/settings/settings-layout";
import { WinbackOffers } from "@/components/settings/winback-offers";
import type { RuleOptions } from "@/components/settings/retention-rule-dialog";
import { listCoupons, listProducts } from "@/lib/api";
import { listOfferedReasons } from "@/lib/api/reason-codes";
import { listWinbackOffers } from "@/lib/api/winback-offers";

export const dynamic = "force-dynamic";

/**
 * Settings → Win-back offers. A discount for customers who cancelled (plan still running) or
 * whose subscription ended, shown in the business's app and the portal. First enabled match wins.
 */
export default async function WinbackSettings({ params }: { params: Promise<{ biz: string }> }) {
  const { biz } = await params;
  await requirePermission("settings:manage", "admin");

  const base = `/businesses/${biz}/settings`;
  const crumbs = [{ label: "Settings", href: base }, { label: "Win-back offers" }];

  let offers;
  try {
    ({ data: offers } = await listWinbackOffers(biz));
  } catch (e) {
    return (
      <SettingsPage title="Win-back offers" crumbs={crumbs}>
        <ErrorState
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </SettingsPage>
    );
  }

  // The pickers fail soft: a list that did not load leaves its control empty, not the page.
  const [reasons, productList, couponList] = await Promise.all([
    listOfferedReasons(biz, "subscription_cancellation").catch(() => null),
    listProducts(biz).catch(() => null),
    listCoupons(biz).catch(() => null),
  ]);
  const options: RuleOptions = {
    reasons: (reasons?.data ?? []).map((r) => ({ value: r.code, label: r.label })),
    plans: (productList?.data ?? [])
      .filter((p) => p.kind === "plan")
      .map((p) => ({ value: p.id, label: p.name })),
    prices: [],
    coupons: (couponList?.data ?? [])
      .filter((c) => c.active)
      .map((c) => ({ value: c.code, label: c.code })),
    currencies: [],
  };

  return (
    <SettingsPage
      title="Win-back offers"
      crumbs={crumbs}
      description="A discount for customers who cancelled, while their plan still runs or after it ended. Your app shows the offer with TMB.winback, and the portal shows a banner. We check the offers from top to bottom, and the first enabled offer that applies is shown."
    >
      <WinbackOffers biz={biz} offers={offers} options={options} />
    </SettingsPage>
  );
}
