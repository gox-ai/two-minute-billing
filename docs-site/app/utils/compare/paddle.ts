/** The paddle comparison page. Allowlisted by path like compare.ts. */
import type { Comparison } from "../compare";
import {
  SRC,
  US,
  FAQ_SELF_HOST,
  movingMor,
  CON_MOR_TAX,
  CON_MOR_GATEWAY,
  HOSTED,
  usd,
  dollars,
} from "./shared";
export const paddle: Comparison = {
  slug: "paddle-alternative",
  hero: {
    ill: "IllCmpSellerHero",
    alt: "Your customer pays you, the seller, and the money lands in your own gateway account, with Two Minute Billing running the plans, invoices and tax.",
    motion: "float",
    block: { kind: "none" },
  },
  name: "Paddle",
  keyword: "paddle alternative",
  title: "Paddle alternative on your own gateway",
  h1: "A Paddle alternative where you stay the seller",
  eyebrow: "Paddle alternative",
  description:
    "Paddle charges 5% + 50¢ per sale as merchant of record. Two Minute Billing keeps you the seller on your own payment gateway, for a fixed monthly fee.",
  audience:
    "Our comparison is for sellers who want to own the sale on their own payment gateway. If you want a merchant of record to sell for you and file your tax, Paddle already is one.",
  intro:
    "Paddle is a merchant of record: it sells to your customers, handles the tax and takes a fee on every sale. Two Minute Billing keeps you the seller on [your own payment gateway](/integrations), for a fixed monthly fee. Paddle is the better fit if you want someone else to file your sales tax and VAT.",
  summary: "Be the seller on your own gateway, without a fee on every sale.",
  difference:
    "Paddle is the merchant of record and charges 5% + 50¢ per sale. With us you are the seller, on your own gateway, for a fixed monthly fee.",
  og: {
    headline: "Paddle alternative",
    title: "Your gateway. Your customers.",
    description: "A fixed monthly fee. No fee per sale to us.",
  },
  glance: [
    { label: "Price", us: "Fixed monthly fee", them: "5% + 50¢ per transaction" },
    { label: "Seller", us: "You", them: "Paddle, as merchant of record" },
    { label: "Tax filing", us: "You, from our figures", them: "Paddle" },
  ],
  rows: [
    {
      label: "Price",
      us: US.price,
      them: "5% + 50¢ per checkout transaction. No monthly fee. Custom pricing for high volume.",
      sources: [SRC.pdPricing],
    },
    {
      label: "Fee on your revenue",
      us: US.fee,
      them: "Yes. 5% of each checkout transaction, plus 50¢.",
      sources: [SRC.pdPricing],
    },
    {
      label: "Other costs",
      us: US.other,
      them: "Its pricing page lists no monthly fees, migration fees or extras. The fee covers payments, tax, fraud protection and chargebacks.",
      sources: [SRC.pdPricing],
    },
    {
      label: "Who is the seller",
      us: US.seller,
      them: "Paddle, as merchant of record.",
      sources: [SRC.pdPricing],
    },
    {
      label: "Payment gateways",
      us: US.gateways,
      them: "Payments run through Paddle, as the seller.",
      sources: [SRC.pdPricing],
    },
    {
      label: "Sales tax and VAT",
      us: US.tax,
      them: "Paddle collects the tax, tracks the filing deadlines and files the returns.",
      sources: [SRC.pdPricing],
    },
    {
      label: "India GST",
      us: US.gst,
      them: "Paddle sells to your customer as merchant of record and handles the tax itself.",
      sources: [SRC.pdPricing],
    },
    {
      label: "Self-hosting and open source",
      us: US.hosting,
      them: HOSTED("pricing page"),
      sources: [SRC.pdPricing],
    },
    {
      label: "Subscription analytics",
      us: US.analytics,
      them: "Payment and revenue analytics, and a free subscription analytics product.",
      sources: [SRC.pdPricing],
    },
  ],
  cost: {
    label: "Paddle, at a $30 average payment",
    at: (v) => usd(0.05 * v + 0.5 * (v / 30)),
    none: "",
    basis: "5% of volume plus 50¢ for each payment, at an average payment of $30.",
    also: `At a $100 average payment: ${[10_000, 50_000, 250_000].map((v) => dollars(usd(0.055 * v))).join(", ")}.`,
    covers:
      "Paddle's fee includes payments, tax filing, fraud protection and chargebacks. Ours does not: add your gateway's processing fees and whoever files your sales tax.",
    source: SRC.pdPricing,
  },
  costs: [
    { text: "A fee on each checkout transaction, with no monthly fee.", source: SRC.pdPricing },
    {
      text: "No monthly fees, migration fees or extras, per its pricing page.",
      source: SRC.pdPricing,
    },
    {
      text: "The fee covers payments, tax compliance, fraud protection, chargebacks and buyer support.",
      source: SRC.pdPricing,
    },
    { text: "Custom pricing for high-volume businesses.", source: SRC.pdPricing },
  ],
  fit: {
    us: [
      "You want to be the seller, with the customer and the payment account in your name.",
      "You want no share of each sale to go to your billing tool.",
      "You can register for [sales tax and VAT](/product/tax) where you sell, or have an adviser who does.",
    ],
    them: [
      "You want a merchant of record to collect and file sales tax and VAT for you.",
      "You do not want a payment gateway account of your own.",
      "You want one fee that covers payments, tax, fraud protection and chargebacks.",
    ],
  },
  cons: [CON_MOR_TAX, CON_MOR_GATEWAY],
  moving: movingMor("Paddle"),
  hub: {
    price: "5% + 50¢ per transaction",
    fee: "Yes, 5% + 50¢",
    seller: "Paddle",
    gateways: "Through Paddle",
    source: SRC.pdPricing,
  },
  kind: "mor",
  verdict:
    "Select Two Minute Billing to be the seller and pay a fixed monthly fee. Stay with Paddle if you want someone else to file your sales tax and VAT.",
  faq: [
    {
      label: "Does Paddle's fee cover tax?",
      content:
        "Yes. As merchant of record, Paddle collects the tax, tracks the filing deadlines and files the returns, and its fee per transaction covers that work.",
    },
    {
      label: "How is a merchant of record different from Two Minute Billing?",
      content:
        "A merchant of record sells your product to your customer and handles the payment and the tax. With us you stay the seller: payments go to your own gateway account, and we work out the tax on each invoice for you to file.",
      link: { text: "your own gateway account", to: "/integrations" },
    },
    {
      label: "Who files my sales tax and VAT?",
      content:
        "You do, as the seller. We work out US sales tax, VAT and GST on every invoice line and report what you charged, so your filing starts from the right figures.",
      link: { text: "on every invoice line", to: "/product/tax" },
    },
    {
      label: "How do the costs compare?",
      content:
        "Paddle charges 5% + 50¢ per checkout transaction, which covers payments and tax. With us you pay a fixed monthly fee, your gateway's processing fees, and any tax adviser or service you use. Compare the three at your own volume.",
    },
    FAQ_SELF_HOST,
  ],
  trademark: "Paddle is a trademark of its owner and is named here only to compare.",
};
