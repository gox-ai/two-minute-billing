/** The zuora comparison page. Allowlisted by path like compare.ts. */
import type { Comparison } from "../compare";
import {
  SRC,
  US,
  FAQ_GATEWAY,
  FAQ_SELF_HOST,
  movingGateway,
  CON_GATEWAYS,
  CON_RATES,
  FIT_OPEN,
  FIT_FREE,
  HOSTED,
} from "./shared";
export const zuora: Comparison = {
  slug: "zuora-alternative",
  hero: {
    ill: "IllCmpPriceSheetHero",
    alt: "A published pricing sheet with one plan picked, and a sign-up with no sales call.",
    motion: "draw",
    block: {
      kind: "quote",
      text: "Zuora publishes no list prices. Every price of ours is on [our pricing page](/pricing).",
    },
  },
  name: "Zuora",
  keyword: "zuora alternative",
  title: "Zuora alternative with published prices",
  h1: "A Zuora alternative with prices you can read",
  eyebrow: "Zuora alternative",
  description:
    "Zuora publishes no list prices. Two Minute Billing shows its prices, has a Free plan, and bills through your own payment gateway, on our Cloud or yours.",
  intro:
    "Zuora publishes no list prices: you speak to an expert first. Two Minute Billing shows [its prices](/pricing), has a Free plan, and bills through your own payment gateway. Zuora connects to tax engines such as Avalara and reports deferred revenue, for finance teams that need them.",
  summary: "Published prices, and a free start without a sales call.",
  difference:
    "Zuora publishes no list prices and starts with an expert call. Our prices are on our pricing page, and you can start free today.",
  og: {
    headline: "Zuora alternative",
    title: "Prices you can read.",
    description: "Start free today. No sales call.",
  },
  glance: [
    { label: "Prices", us: "Published", them: "By quote" },
    { label: "Getting started", us: "Sign up free", them: "Speak to an expert" },
    { label: "Self-hosting", us: "Free, every feature", them: "Hosted service" },
  ],
  rows: [
    {
      label: "Getting started",
      us: US.start,
      them: "Speak to an expert, or watch a demo.",
      sources: [SRC.zuPricing],
    },
    {
      label: "Price",
      us: US.price,
      them: "Not publicly available. Its old pricing address now opens a product page with no list prices.",
      sources: [SRC.zuPricing],
    },
    {
      label: "Fee on your revenue",
      us: US.fee,
      them: "Not publicly available.",
      sources: [SRC.zuPricing],
    },
    {
      label: "Sales tax and VAT",
      us: US.tax,
      them: "Zuora Tax applies rates you load from CSV files, matched by address. Or a tax engine such as Avalara.",
      sources: [SRC.zuTax],
    },
    {
      label: "India GST",
      us: US.gst,
      them: "Not named on the tax pages we checked.",
      sources: [SRC.zuTax],
    },
    {
      label: "Self-hosting and open source",
      us: US.hosting,
      them: HOSTED("product page"),
      sources: [SRC.zuPricing],
    },
    {
      label: "Subscription analytics",
      us: US.analytics,
      them: "Zuora Reporting: reports for MRR, churn, usage and deferred revenue, at no extra cost.",
      sources: [SRC.zuReporting],
    },
  ],
  cost: {
    label: "Zuora",
    at: () => null,
    none: "Not published",
    basis:
      "Zuora publishes no list prices, so we cannot work out a figure, and Zuora does not either. Ask Zuora for a quote at your volume.",
    source: SRC.zuPricing,
  },
  costs: [
    { text: "No list prices. You speak to an expert for a price.", source: SRC.zuPricing },
    {
      text: "No self-serve trial: its product page offers a demo and an expert call.",
      source: SRC.zuPricing,
    },
    { text: "Zuora Reporting is included at no extra cost.", source: SRC.zuReporting },
  ],
  fit: {
    us: ["You want published prices and a start without a sales call.", FIT_FREE, FIT_OPEN],
    them: [
      "You use a tax engine such as Avalara through Zuora's connectors.",
      "You want standard reports for deferred revenue beside MRR and churn.",
      "Your gateway is not one of our 12. Check Zuora's own gateway list.",
    ],
  },
  cons: [
    CON_GATEWAYS,
    CON_RATES,
    "We make no compliance certification claim on this page. Read how we [protect your data](/security).",
  ],
  moving: movingGateway("Zuora"),
  hub: {
    price: "By quote",
    fee: "Not published",
    seller: "You",
    gateways: "Not quoted",
    source: SRC.zuPricing,
  },
  kind: "quote",
  verdict:
    "Select Two Minute Billing for published prices and a start without a sales call. Stay with Zuora if you depend on a tax engine or report we do not offer.",
  faq: [
    {
      label: "How much does Zuora cost?",
      content:
        "Zuora publishes no list prices. Its old pricing address now opens a product page that asks you to speak to an expert or watch a demo, so the price comes with a quote at your volume.",
    },
    FAQ_GATEWAY,
    {
      label: "Can one account run several businesses?",
      content:
        "Yes. An organization holds many businesses, each with its own catalog, currency, tax settings and payment gateway, and its own test mode.",
    },
    {
      label: "Which payment gateways can I use?",
      content:
        "Stripe, PayPal, Braintree, Square, Adyen, Checkout.com, Authorize.net, Mollie, GoCardless, Razorpay, Cashfree and PayU, on your own accounts. Check that your gateway is on our list before you switch.",
      link: { text: "on your own accounts", to: "/integrations" },
    },
    FAQ_SELF_HOST,
  ],
  trademark: "Zuora is a trademark of its owner and is named here only to compare.",
};
