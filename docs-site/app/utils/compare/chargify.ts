/** The chargify comparison page. Allowlisted by path like compare.ts. */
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
  FIT_OPEN,
  FIT_FREE,
} from "./shared";
export const chargify: Comparison = {
  slug: "chargify-alternative",
  hero: {
    ill: "IllCmpTwoWaysHero",
    alt: "One billing engine with every feature runs on our Cloud with a Free plan, or on your own servers as open source; you can start today.",
    motion: "assemble",
    block: {
      kind: "callout",
      text: "No demo first: sign up today, or [self-host the engine](/open-source) on your own servers.",
    },
  },
  name: "Chargify (Maxio)",
  keyword: "chargify alternative",
  title: "Chargify and Maxio alternative, no demo",
  h1: "A Chargify and Maxio alternative you can start today",
  eyebrow: "Chargify (Maxio) alternative",
  description:
    "Maxio, formerly Chargify, starts with a demo and $599 a month. Two Minute Billing has a Free plan, a fixed monthly fee and an open-source engine.",
  intro:
    "Chargify is now part of Maxio. Maxio's Grow plan is a flat monthly price up to a billing limit, and you start with a demo. Two Minute Billing has a [Free plan](/pricing), then a fixed monthly fee, and you can sign up today. Maxio connects to more gateways and tax services.",
  summary: "Start free without a demo, or self-host the open-source engine.",
  difference:
    "Maxio starts with a demo, and its plans are a flat monthly price. You can sign up for our Free plan today, or self-host the engine.",
  og: {
    headline: "Chargify and Maxio alternative",
    title: "Start today. No demo.",
    description: "A Free plan, then a fixed monthly fee.",
  },
  glance: [
    { label: "Getting started", us: "Sign up free", them: "Book a demo" },
    { label: "Price", us: "Fixed monthly fee", them: "$599 a month, up to $100K" },
    { label: "Self-hosting", us: "Free, every feature", them: "Hosted service" },
  ],
  rows: [
    {
      label: "Getting started",
      us: US.start,
      them: "Book a demo or get a demo. Its homepage shows no self-serve sign-up.",
      sources: [SRC.mxHome],
    },
    {
      label: "Price",
      us: US.price,
      them: "Grow: $599 a month, up to $100K in monthly billings. Scale: get a quote, over $100K.",
      sources: [SRC.mxPricing],
    },
    {
      label: "Fee on your revenue",
      us: US.fee,
      them: "No percentage fee on its pricing page.",
      sources: [SRC.mxPricing],
    },
    {
      label: "Other costs",
      us: US.other,
      them: "Above $100K in monthly billings, the price is by quote.",
      sources: [SRC.mxPricing],
    },
    {
      label: "Payment gateways",
      us: US.gateways,
      them: "20+ payment gateways.",
      sources: [SRC.mxPricing],
    },
    {
      label: "Sales tax and VAT",
      us: US.tax,
      them: "Tax rules you define yourself, or a connected service such as your own Avalara AvaTax account. Its TaxJar connection is in beta. Its Managed Sales Tax was retired from November 20, 2026.",
      sources: [SRC.mxTax],
    },
    {
      label: "India GST",
      us: US.gst,
      them: "Tax rules you define yourself, or a connected tax service.",
      sources: [SRC.mxTax],
    },
    {
      label: "Self-hosting and open source",
      us: US.hosting,
      them: "Hosted service. Its homepage and pricing page list no self-hosted or open-source edition.",
      sources: [SRC.mxHome, SRC.mxPricing],
    },
    {
      label: "Subscription analytics",
      us: US.analytics,
      them: "Subscription momentum, cohorts and renewal rate, with churn, retention and lifetime value.",
      sources: [SRC.mxPricing],
    },
  ],
  cost: {
    label: "Maxio Grow",
    at: (v) => (v <= 100_000 ? 599 : null),
    none: "By quote (Scale)",
    basis:
      "Grow is $599 a month for up to $100K in monthly billings. Above that, Scale is priced by quote.",
    source: SRC.mxPricing,
  },
  costs: [
    { text: "Grow: one monthly price, up to a limit on monthly billings.", source: SRC.mxPricing },
    { text: "Scale: get a quote, above that limit.", source: SRC.mxPricing },
    { text: "No percentage fee is listed on its pricing page.", source: SRC.mxPricing },
  ],
  fit: {
    us: ["You want to start today, without a demo or a sales call.", FIT_FREE, FIT_OPEN],
    them: [
      "Your gateway is not one of our 12. Maxio lists 20+.",
      "You want a connected tax service such as Avalara AvaTax to find the rates.",
      "You want its subscription momentum report and cohort reporting.",
    ],
  },
  cons: [CON_GATEWAYS, CON_RATES],
  moving: movingGateway("Maxio"),
  hub: {
    price: "$599 a month, up to $100K",
    fee: "None listed",
    seller: "You",
    gateways: "20+",
    source: SRC.mxPricing,
  },
  kind: "flat",
  verdict:
    "Select Two Minute Billing to start today on a Free plan, or to self-host. Stay with Maxio if you need a gateway or tax service we do not connect to.",
  faq: [
    {
      label: "How much does Maxio cost?",
      content:
        "Its Grow plan is $599 a month for up to $100K in monthly billings, with no percentage fee on its pricing page. Above $100K, its Scale plan is priced by quote, and you start with a demo.",
    },
    {
      label: "What are some alternatives to Maxio?",
      content:
        "The right alternative depends on why you would move. Two Minute Billing fits if you want to start today on a Free plan, pay a fixed monthly fee or self-host. Stay with Maxio if your gateway or tax service is one we do not connect to.",
    },
    {
      label: "Is Chargify the same as Maxio?",
      content:
        "Chargify and SaaSOptics merged in April 2022 and relaunched as Maxio. This page compares Two Minute Billing with Maxio's billing as it is sold today.",
    },
    FAQ_GATEWAY,
    gatewaysFaq("Maxio", "20+ payment gateways"),
    FAQ_SELF_HOST,
  ],
  trademark: "Chargify and Maxio are trademarks of their owner and are named here only to compare.",
};
