/** The chargebee comparison page. Allowlisted by path like compare.ts. */
import type { Comparison, CostAtSize } from "../compare";
import {
  SRC,
  US,
  FAQ_GATEWAY,
  FAQ_SELF_HOST,
  gatewaysFaq,
  movingGateway,
  CON_GATEWAYS,
  CON_RATES,
  FIT_FLAT,
  FIT_OPEN,
  HOSTED,
  usd,
  dollars,
} from "./shared";
const chargebeeCost: CostAtSize = {
  label: "Chargebee Flow",
  at: (v) => usd(Math.min(0.008 * v, 99 + 0.0065 * v)),
  none: "",
  basis:
    "The lower of the two lines on its pricing page: 0.80% of invoicing volume, or $99 plus 0.65%. The page does not say which plan each line belongs to.",
  source: SRC.cbPricing,
};

export const chargebee: Comparison = {
  slug: "chargebee-alternative",
  hero: {
    ill: "IllCmpPercentHero",
    alt: "At $250,000 billed in a month, a fee that is a percentage of volume grows with every sale, while Two Minute Billing charges a fixed monthly fee for your billing range and takes 0% of revenue.",
    motion: "slide",
    block: { kind: "figures", size: 10_000 },
  },
  name: "Chargebee",
  keyword: "chargebee alternative",
  title: "Chargebee alternative: no revenue share",
  h1: "A Chargebee alternative with a fixed monthly fee",
  eyebrow: "Chargebee alternative",
  description:
    "Compare Chargebee with Two Minute Billing: a fixed monthly fee and 0% of revenue, open source and self-hostable, on your own payment gateway.",
  intro:
    "Chargebee and Two Minute Billing both bill subscriptions through your own payment gateway. Chargebee's Flow plans take a percentage of invoicing volume and connect to more gateways. Two Minute Billing charges a [fixed monthly fee](/pricing), never a share of your revenue, and you can self-host the open-source engine.",
  summary: "A fixed monthly fee instead of a percentage of invoicing volume.",
  difference:
    "Chargebee charges a percentage of monthly invoicing volume and lists 40+ gateways. We charge a fixed monthly fee, and you can self-host.",
  og: {
    headline: "Chargebee alternative",
    title: "A fixed monthly fee. 0% of revenue.",
    description: "Open source, on your own payment gateway.",
  },
  glance: [
    { label: "Price", us: "Fixed monthly fee", them: "Percentage of invoicing volume" },
    { label: "Self-hosting", us: "Free, every feature", them: "Hosted service" },
    { label: "Gateway", us: "Your own account", them: "Your own account" },
  ],
  rows: [
    {
      label: "Price",
      us: US.price,
      them: "Flow: priced on monthly invoicing volume. The pricing page shows $0 + 0.80% and $99 + 0.65%, with 100M usage events a month included. Enterprise: schedule a demo.",
      sources: [SRC.cbPricing],
    },
    {
      label: "Fee on your revenue",
      us: US.fee,
      them: "Yes. A percentage of monthly invoicing volume.",
      sources: [SRC.cbPricing],
    },
    {
      label: "Other costs",
      us: US.other,
      them: "Enterprise has no listed price. Quoting (CPQ) and revenue recognition are priced on their own. Data export to cloud storage and Snowflake is a paid add-on on Enterprise.",
      sources: [SRC.cbPricing],
    },
    {
      label: "Who is the seller",
      us: US.seller,
      them: "You, through one of its connected gateways.",
      sources: [SRC.cbPricing],
    },
    {
      label: "Payment gateways",
      us: US.gateways,
      them: "40+ gateway integrations.",
      sources: [SRC.cbPricing],
    },
    {
      label: "Sales tax and VAT",
      us: US.tax,
      them: "US sales tax from rates you enter or upload, or from Avalara or TaxJar. EU VAT with reverse charge and VIES checks.",
      sources: [SRC.cbSalesTax, SRC.cbVat],
    },
    {
      label: "India GST",
      us: US.gst,
      them: "Supported: CGST and SGST in your own region, IGST otherwise, and a GSTIN in the customer's billing info.",
      sources: [SRC.cbGst],
    },
    {
      label: "Self-hosting and open source",
      us: US.hosting,
      them: HOSTED("pricing page"),
      sources: [SRC.cbPricing],
    },
    {
      label: "Subscription analytics",
      us: US.analytics,
      them: "RevenueStory analytics, usage analytics and a basic report builder.",
      sources: [SRC.cbPricing],
    },
  ],
  cost: chargebeeCost,
  sizes: [2_000],
  costs: [
    {
      text: "Flow: a percentage of monthly invoicing volume, with a $66K breakeven between its two lines.",
      source: SRC.cbPricing,
    },
    { text: "Enterprise has no listed price. You schedule a demo.", source: SRC.cbPricing },
    {
      text: "Quoting (CPQ) and revenue recognition are separate products, each with its own price.",
      source: SRC.cbPricing,
    },
    {
      text: "Data export to cloud storage and Snowflake: a paid add-on, on Enterprise only.",
      source: SRC.cbPricing,
    },
  ],
  fit: {
    us: [FIT_FLAT, FIT_OPEN, "One of our 12 gateways already collects your payments."],
    them: [
      "Your gateway is not one of our 12. Chargebee lists 40+ gateway integrations.",
      "You want Avalara or TaxJar to find your US sales tax rates.",
      "You want quoting (CPQ) and revenue recognition from the same vendor.",
    ],
  },
  cons: [CON_GATEWAYS, CON_RATES],
  moving: movingGateway("Chargebee"),
  hub: {
    price: "Percentage of invoicing volume",
    fee: "Yes",
    seller: "You",
    gateways: "40+",
    source: SRC.cbPricing,
  },
  kind: "percent",
  verdict:
    "Select Two Minute Billing for a fixed monthly fee and an engine you can run yourself. Stay with Chargebee if your gateway is not on our list.",
  faq: [
    {
      label: "How much does Chargebee cost at $50,000 a month?",
      content: `${dollars(chargebeeCost.at(50_000))} a month, from the lower of the two lines on its pricing page: 0.80% of $50,000. The other line, $99 plus 0.65%, comes to more. Your gateway's processing fees are on top.`,
    },
    {
      label: "Does Chargebee charge on top of the payment gateway?",
      content:
        "Yes. Chargebee bills through your own gateway account, so the gateway charges its own processing fees, and Chargebee's fee on invoicing volume comes on top.",
    },
    {
      label: "Is Chargebee like Stripe?",
      content:
        "Both bill subscriptions. Chargebee is billing software that charges through one of its 40+ connected gateways, Stripe among them. Stripe Billing is part of Stripe and charges through Stripe's own payments.",
    },
    FAQ_GATEWAY,
    gatewaysFaq("Chargebee", "40+ gateway integrations"),
    FAQ_SELF_HOST,
  ],
  trademark: "Chargebee is a trademark of its owner and is named here only to compare.",
};
