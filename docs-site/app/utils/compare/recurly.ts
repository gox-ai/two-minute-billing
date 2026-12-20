/** The recurly comparison page. Allowlisted by path like compare.ts. */
import type { Comparison } from "../compare";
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
} from "./shared";
export const recurly: Comparison = {
  slug: "recurly-alternative",
  hero: {
    ill: "IllCmpFlatLineHero",
    alt: "As billing grows, the fixed monthly fee rises only when you move into a higher billing range. Two Minute Billing takes 0% of revenue.",
    motion: "reveal",
    block: { kind: "fee", size: 250_000 },
  },
  name: "Recurly",
  keyword: "recurly alternative",
  title: "Recurly alternative with a fixed monthly fee",
  h1: "A Recurly alternative with a fixed monthly fee",
  eyebrow: "Recurly alternative",
  description:
    "Compare Recurly with Two Minute Billing: a fixed monthly fee and 0% of revenue instead of $249 + 0.9%, open source, on your own payment gateway.",
  intro:
    "Recurly and Two Minute Billing both bill through your own payment gateway. Recurly's Starter plan charges a monthly fee plus a percentage of billing volume above an included amount. Two Minute Billing charges a [fixed monthly fee](/pricing), and the engine is open source. Recurly has built-in US sales tax rates and more gateways.",
  summary: "A fixed monthly fee instead of a fee plus a percentage of billing.",
  difference:
    "Recurly charges a monthly fee plus a percentage of billing volume. We charge a fixed monthly fee, and the engine is open source.",
  og: {
    headline: "Recurly alternative",
    title: "A fixed monthly fee. 0% of revenue.",
    description: "Open source, on your own payment gateway.",
  },
  glance: [
    { label: "Price", us: "Fixed monthly fee", them: "$249 a month + 0.9%" },
    { label: "Self-hosting", us: "Free, every feature", them: "Hosted service" },
    { label: "Gateway", us: "Your own account", them: "Your own account" },
  ],
  rows: [
    {
      label: "Price",
      us: US.price,
      them: "Starter: $249 a month + 0.9% of billing volume, with the first $40K each month included. All-Access: as low as under 1%, billed annually.",
      sources: [SRC.rcPricing],
    },
    {
      label: "Fee on your revenue",
      us: US.fee,
      them: "Yes. A percentage of billing volume on both plans.",
      sources: [SRC.rcPricing],
    },
    {
      label: "Other costs",
      us: US.other,
      them: "All-Access has a $1M billing volume minimum. All-Access for Shopify: 0.65% + $0.19 per subscription order. Engage from $1,600 a month and RevRec from $850 a month, both billed annually.",
      sources: [SRC.rcPricing],
    },
    {
      label: "Who is the seller",
      us: US.seller,
      them: "You, through one of its gateways.",
      sources: [SRC.rcPricing],
    },
    {
      label: "Payment gateways",
      us: US.gateways,
      them: "20+ payment gateways on Starter.",
      sources: [SRC.rcPricing],
    },
    {
      label: "Sales tax and VAT",
      us: US.tax,
      them: "Built-in US sales tax, powered by Avalara, on all plans. UK and EU VAT. Your own Avalara or Vertex account for more.",
      sources: [SRC.rcTax, SRC.rcVat],
    },
    {
      label: "India GST",
      us: US.gst,
      them: "Its VAT and GST page names several countries. India is not one of them.",
      sources: [SRC.rcVat],
    },
    {
      label: "Self-hosting and open source",
      us: US.hosting,
      them: HOSTED("pricing page"),
      sources: [SRC.rcPricing],
    },
    {
      label: "Subscription analytics",
      us: US.analytics,
      them: "Custom reporting, more analytics and automated exports on All-Access.",
      sources: [SRC.rcPricing],
    },
  ],
  cost: {
    label: "Recurly Starter",
    at: (v) => usd(249 + 0.009 * Math.max(0, v - 40_000)),
    none: "",
    basis: "$249 a month, plus 0.9% of billing volume above the first $40,000 each month.",
    also: "All-Access is billed annually, with a minimum billing volume.",
    source: SRC.rcPricing,
  },
  costs: [
    {
      text: "Starter: a monthly fee plus a percentage of billing volume, with an amount each month included.",
      source: SRC.rcPricing,
    },
    {
      text: "All-Access: a lower percentage, billed annually, with a minimum billing volume.",
      source: SRC.rcPricing,
    },
    {
      text: "All-Access for Shopify, Engage and RevRec are priced on their own.",
      source: SRC.rcPricing,
    },
    {
      text: "Custom reporting, more analytics and automated exports are on All-Access.",
      source: SRC.rcPricing,
    },
  ],
  fit: {
    us: [
      FIT_FLAT,
      FIT_OPEN,
      "You want every metric, including cohorts and net revenue retention, on every plan.",
    ],
    them: [
      "Your gateway is not one of our 12. Recurly lists 20+.",
      "You want US sales tax rates found for you. Recurly's built-in tax does that on all plans.",
      "You bill enough for its All-Access plan and want an annual contract at a lower rate.",
    ],
  },
  cons: [CON_GATEWAYS, CON_RATES],
  moving: movingGateway("Recurly"),
  hub: {
    price: "$249 a month + 0.9%",
    fee: "Yes",
    seller: "You",
    gateways: "20+",
    source: SRC.rcPricing,
  },
  kind: "percent",
  verdict:
    "Select Two Minute Billing for a fixed monthly fee and an engine you can run yourself. Stay with Recurly if your gateway is not on our list or you want tax rates found for you.",
  faq: [
    {
      label: "How much does Recurly cost?",
      content:
        "Its Starter plan is $249 a month plus 0.9% of billing volume above the first $40K each month. All-Access is as low as under 1%, billed annually, with a $1M billing volume minimum. Engage and RevRec are priced on their own.",
    },
    FAQ_GATEWAY,
    gatewaysFaq("Recurly", "20+ payment gateways"),
    FAQ_SELF_HOST,
  ],
  trademark: "Recurly is a trademark of its owner and is named here only to compare.",
};
