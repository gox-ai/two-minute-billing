/**
 * Shared pieces of the comparison entries: the vendor source URLs, our side of every matrix,
 * and the lines and FAQ answers several pages reuse. Allowlisted by path like compare.ts.
 */
import type { FaqItem } from "../../types/seo";

// The vendor pages every fact comes from.
export const SRC = {
  cbPricing: "https://www.chargebee.com/pricing/",
  cbSalesTax: "https://www.chargebee.com/docs/billing/2.0/taxes/us-sales-tax",
  cbVat: "https://www.chargebee.com/docs/billing/2.0/taxes/eu-vat",
  cbGst: "https://www.chargebee.com/docs/billing/2.0/taxes/indian-gst",
  sbPricing: "https://stripe.com/billing/pricing",
  sbAnalytics: "https://docs.stripe.com/billing/subscriptions/analytics",
  stTax: "https://docs.stripe.com/tax",
  stTaxIndia: "https://docs.stripe.com/tax/supported-countries/asia-pacific/india",
  stTaxPricing: "https://stripe.com/tax/pricing",
  pdPricing: "https://www.paddle.com/pricing",
  rcPricing: "https://recurly.com/pricing/",
  rcTax: "https://docs.recurly.com/recurly-subscriptions/docs/tax",
  rcVat: "https://docs.recurly.com/recurly-subscriptions/docs/vat-gst-support",
  mxPricing: "https://www.maxio.com/pricing",
  mxHome: "https://www.maxio.com/",
  mxTax: "https://docs.maxio.com/billing/taxes/overview/understand-tax-options",
  mxMerger:
    "https://www.kmworld.com/Articles/News/News/SaaSOptics-and-Chargify-merge-relaunch-as-Maxio-152442.aspx",
  zuPricing: "https://www.zuora.com/solutions/intelligent-pricing-and-packaging/",
  zuTax:
    "https://docs.zuora.com/en/zuora-billing/set-up-zuora-billing/apply-taxes/overview-of-zuora-tax",
  zuReporting:
    "https://docs.zuora.com/en/zuora-platform/data/zuora-reporting/reporting-quick-reference/reporting-overview",
  lsPricing: "https://www.lemonsqueezy.com/pricing",
  lsFees: "https://docs.lemonsqueezy.com/help/getting-started/fees",
  lsUpdate: "https://www.lemonsqueezy.com/blog/2026-update",
  lsGoodbye: "https://www.lemonsqueezy.com/blog/saying-goodbye-to-lemon-squeezy",
  lsMigration: "https://docs.lemonsqueezy.com/migration",
  lsMigrationFaq: "https://docs.lemonsqueezy.com/migration/faq",
  smpEligibility: "https://docs.stripe.com/payments/managed-payments/eligibility",
};

// Our side of every matrix, said once. Checked against the code: COMPARISON_SOURCES.md.
export const US = {
  price:
    "Free plan while you bill less than {freeBand} a month. Then a fixed monthly fee for your billing range.",
  fee: "0%. No percentage of revenue and no fee per transaction to us.",
  other:
    "Your payment gateway's own processing fees. Self-hosting is free: you pay for your servers.",
  seller: "You. Payments go to your own payment gateway account.",
  gateways:
    "12 gateways on your own accounts: Stripe, PayPal, Braintree, Square, Adyen, Checkout.com, Authorize.net, Mollie, GoCardless, Razorpay, Cashfree and PayU.",
  tax: "US sales tax by state, VAT with reverse charge and VIES checks, and GST. You enter the rates. We do not look them up or file.",
  gst: "GST by place of supply (CGST and SGST, or IGST), GSTIN and HSN or SAC codes on invoices, and TDS recorded on the invoice.",
  hosting: "Open source under the AGPL-3.0. Self-host every feature, or use our Cloud.",
  analytics:
    "MRR, ARR, churn, net and gross revenue retention, quick ratio, lifetime value and cohorts, per currency.",
  start: "Sign up free, with no credit card. Every business has a test mode.",
};

export const FAQ_GATEWAY: FaqItem = {
  label: "Is Two Minute Billing a payment gateway?",
  content:
    "No. Your payment gateway charges the card and holds the money, in your own account. We decide what to charge and when, raise the invoices, retry failed payments and keep the records.",
  link: { text: "raise the invoices", to: "/product/invoicing" },
};

export const FAQ_SELF_HOST: FaqItem = {
  label: "Can I self-host Two Minute Billing?",
  content:
    "Yes. The engine is open source under the AGPL-3.0. The self-hosted edition has every feature and costs nothing. You run the servers and apply new releases.",
  link: { text: "open source under the AGPL-3.0", to: "/open-source" },
};

export const gatewaysFaq = (name: string, more: string): FaqItem => ({
  label: "Which payment gateways can I use?",
  content: `Stripe, PayPal, Braintree, Square, Adyen, Checkout.com, Authorize.net, Mollie, GoCardless, Razorpay, Cashfree and PayU, on your own accounts. ${name} lists ${more}, so check that your gateway is on our list before you switch.`,
  link: { text: "on your own accounts", to: "/integrations" },
});

/**
 * "Moving from <X>", for a product that charges through your own gateway: your cards stay there.
 * Cloud: we move you, free. Self-hosted: the open-source importer and the dashboard's CSV import.
 */
export const movingGateway = (name: string): string[] => [
  `On our Cloud, we move you from ${name}, free: plans, customers, their saved cards and subscriptions. Each subscription renews from the end of its current term, so nobody pays twice.`,
  "If you self-host, the importer is [open source](/open-source), and the dashboard [imports CSV files](/help/guides/import-your-data), past invoices and payments included. You check every row before anything changes.",
];

/** "Moving from <X>" for a merchant of record: you open your own gateway account first. */
export const movingMor = (name: string): string[] => [
  `You open your own payment gateway account first, because ${name} is the seller today. Then, on our Cloud, we move your plans, customers and subscriptions for you, free.`,
  "If you self-host, the importer is [open source](/open-source), and the dashboard [imports CSV files](/help/guides/import-your-data). You check every row before anything changes.",
];

// Lines that hold against every product on these pages.
export const CON_GATEWAYS =
  "[12 gateways](/integrations). We cannot charge through a gateway that is not one of them.";
export const CON_RATES =
  "You enter [tax rates](/product/tax) yourself. We do not look them up or file returns.";
export const CON_MOR_TAX =
  "You register for sales tax and VAT and file the returns. We work out the [tax on each invoice](/product/tax).";
export const CON_MOR_GATEWAY =
  "You open your own payment gateway account and pay its processing fees.";
export const FIT_FLAT =
  "Your billing fee grows with your revenue, and you want a fixed monthly fee.";
export const FIT_OPEN = "You want to self-host the billing engine or read its code.";
export const FIT_FREE = "You want to start on the Free plan, with every feature in live mode.";
export const HOSTED = (page: string) =>
  `Hosted service. Its ${page} lists no self-hosted or open-source edition.`;

/** Whole dollars, rounded half up. */
export const usd = (n: number) => Math.round(n);

export const dollars = (n: number | null) => (n == null ? "" : `$${n.toLocaleString("en-US")}`);
