import { requirePermission } from "@/lib/session";
import { ErrorState } from "@/components/states";
import { SettingsPage } from "@/components/settings/settings-layout";
import { RetentionRules } from "@/components/settings/retention-rules";
import type { RuleOptions } from "@/components/settings/retention-rule-dialog";
import { listCoupons, listPrices, listProducts } from "@/lib/api";
import { getBusiness } from "@/lib/api/business-settings";
import { listOfferedReasons } from "@/lib/api/reason-codes";
import { listRetentionRules } from "@/lib/api/retention-rules";
import { money } from "@/lib/format";
import type { RuleOffers } from "@/lib/retention-rules";

export const dynamic = "force-dynamic";

/**
 * Settings → Retention rules. Which offers the portal cancel flow shows, by reason and by
 * who is cancelling. First enabled match wins; no match = the default offers, which live on
 * the Customer portal page.
 */
export default async function RetentionRuleSettings({
  params,
}: {
  params: Promise<{ biz: string }>;
}) {
  const { biz } = await params;
  await requirePermission("settings:manage", "admin");

  const base = `/businesses/${biz}/settings`;
  const crumbs = [{ label: "Settings", href: base }, { label: "Retention rules" }];

  let rules, b;
  try {
    [{ data: rules }, b] = await Promise.all([listRetentionRules(biz), getBusiness(biz)]);
  } catch (e) {
    return (
      <SettingsPage title="Retention rules" crumbs={crumbs}>
        <ErrorState
          description={<span className="font-mono text-xs">{(e as Error).message}</span>}
        />
      </SettingsPage>
    );
  }
  if (!b)
    return <ErrorState title="Not found" description={`We could not find the business ${biz}.`} />;

  // The pickers fail soft: a list that did not load leaves its control empty, not the page.
  const [reasons, priceList, productList, couponList] = await Promise.all([
    listOfferedReasons(biz, "subscription_cancellation").catch(() => null),
    listPrices(biz).catch(() => null),
    listProducts(biz).catch(() => null),
    listCoupons(biz).catch(() => null),
  ]);
  const plans = (productList?.data ?? []).filter((p) => p.kind === "plan");
  const planName = new Map(plans.map((p) => [p.id, p.name]));
  const currencies = [
    ...new Set([b.default_currency, ...(b.currencies ?? [])].filter((c): c is string => !!c)),
  ];

  const options: RuleOptions = {
    reasons: (reasons?.data ?? []).map((r) => ({ value: r.code, label: r.label })),
    plans: plans.map((p) => ({ value: p.id, label: p.name })),
    prices: (priceList?.data ?? [])
      .filter(
        (p) =>
          p.type === "recurring" &&
          p.active !== false &&
          planName.has(p.product) &&
          p.amount_minor != null,
      )
      .map((p) => ({
        value: p.id,
        label: `${planName.get(p.product)} · ${money(p.amount_minor, p.currency)} every ${
          (p.interval_count ?? 1) > 1 ? `${p.interval_count} ${p.interval}s` : p.interval
        }`,
      })),
    coupons: (couponList?.data ?? [])
      .filter((c) => c.active)
      .map((c) => ({ value: c.code, label: c.code })),
    currencies,
  };

  // The default offers, as the portal settings page stores them.
  const sc = b.storefront_config;
  const defaultOffers: RuleOffers = {};
  if (sc?.retention_pause === true) {
    const months = sc.retention_pause_months === null ? null : (sc.retention_pause_months ?? 3);
    defaultOffers.pause = {
      months,
      customer_chooses: sc.retention_pause_choice === true && months !== null,
    };
  }
  if (sc?.retention_downgrade_price)
    defaultOffers.downgrade = { price: sc.retention_downgrade_price };
  if (sc?.retention_coupon) defaultOffers.discount = { coupon: sc.retention_coupon };
  if (sc?.retention_contact_url) defaultOffers.contact = { url: sc.retention_contact_url };

  return (
    <SettingsPage
      title="Retention rules"
      crumbs={crumbs}
      description="The offers that a customer sees in the portal when they start to cancel. We check the rules from top to bottom, and the first enabled rule that applies decides the offers. If no rule applies, the customer sees the default offers from the Customer portal page."
    >
      <RetentionRules
        biz={biz}
        rules={rules}
        options={options}
        defaultOffers={defaultOffers}
        portalHref={`${base}/portal`}
      />
    </SettingsPage>
  );
}
