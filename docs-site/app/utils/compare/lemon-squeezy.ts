/** The lemon-squeezy comparison page. Allowlisted by path like compare.ts. */
import type { Comparison } from "../compare";
import {
  SRC,
  US,
  movingMor,
  CON_MOR_TAX,
  CON_MOR_GATEWAY,
  FIT_OPEN,
  HOSTED,
  usd,
  dollars,
} from "./shared";
export const lemonSqueezy: Comparison = {
  slug: "lemon-squeezy-alternative",
  hero: {
    ill: "IllCmpMoveHero",
    alt: "Before March 31, 2027, three subscriptions move and stay active, and the next payment lands in your own gateway account.",
    motion: "stagger",
    block: { kind: "none" },
  },
  name: "Lemon Squeezy",
  keyword: "lemon squeezy alternative",
  title: "Lemon Squeezy alternative: it's closing",
  h1: "Lemon Squeezy is closing. Move to your own payment gateway.",
  eyebrow: "Lemon Squeezy alternative",
  description:
    "Lemon Squeezy stops taking payments on March 31, 2027. Compare its suggested move with billing on your own gateway, for a fixed monthly fee and 0% of revenue.",
  intro:
    "Lemon Squeezy stops processing payments, renewals included, on March 31, 2027, and suggests Stripe Managed Payments, another merchant of record. The other path is to become the seller on your own payment gateway: Two Minute Billing runs your subscriptions there for a [fixed monthly fee](/pricing).",
  summary: "Lemon Squeezy is closing. Your own gateway and a fixed monthly fee instead.",
  difference:
    "Lemon Squeezy stops payments on March 31, 2027. With us you are the seller on your own gateway for a fixed monthly fee.",
  og: {
    headline: "Lemon Squeezy alternative",
    title: "Lemon Squeezy is closing.",
    description: "Move to your own payment gateway before March 31, 2027.",
  },
  notice: {
    title: "Payments stop on March 31, 2027",
    body: "Read [what to do before Lemon Squeezy shuts down](/blog/lemon-squeezy-shutting-down).",
  },
  themFitTitle: "When a merchant of record is the better fit",
  glance: [
    { label: "Status", us: "Open to new businesses", them: "Stops payments March 31, 2027" },
    { label: "Price", us: "Fixed monthly fee", them: "5% + 50¢, plus surcharges" },
    { label: "Seller", us: "You", them: "Lemon Squeezy" },
  ],
  rows: [
    {
      label: "Status",
      us: "Open to new businesses, on our Cloud or self-hosted.",
      them: "Closed to new stores since November 16, 2026. Stops processing payments, subscription renewals included, on March 31, 2027.",
      sources: [SRC.lsGoodbye, SRC.lsMigration],
    },
    {
      label: "Price",
      us: US.price,
      them: "5% + 50¢ per transaction until it closes. Its suggested move, Stripe Managed Payments, is 3.5% per transaction plus Stripe's processing fees, or 1.5% for merchants who move from Lemon Squeezy, through December 1, 2027.",
      sources: [SRC.lsPricing, SRC.lsMigrationFaq],
    },
    {
      label: "Fee on your revenue",
      us: US.fee,
      them: "Yes. 5% + 50¢, plus 0.5% on subscription payments, 1.5% outside the US and 1.5% on PayPal. Sales from merchant affiliate referrals add 3%.",
      sources: [SRC.lsFees],
    },
    {
      label: "Who is the seller",
      us: US.seller,
      them: "Lemon Squeezy, as merchant of record. Stripe Managed Payments is also a merchant of record.",
      sources: [SRC.lsPricing, SRC.lsMigration],
    },
    {
      label: "Where your business can be",
      us: "Wherever your own payment gateway accepts your business: Stripe, PayPal, Braintree, Square, Authorize.net, Adyen, Checkout.com, Mollie or GoCardless.",
      them: "Stripe Managed Payments takes businesses in a list of supported locations: the US, Canada, much of Europe, Australia, Hong Kong, Japan and Singapore. A business outside them can form a legal entity in a supported location and apply, or move to another provider.",
      sources: [SRC.smpEligibility, SRC.lsMigrationFaq],
    },
    {
      label: "What you sell",
      us: "Software, services, usage and one-time charges, on subscriptions you define.",
      them: "Stripe Managed Payments sells digital products only. Professional services such as consulting, design or development are not supported, and neither are physical goods.",
      sources: [SRC.smpEligibility],
    },
    {
      label: "PayPal",
      us: "PayPal is one of the 12 gateways, on your own PayPal account.",
      them: "Lemon Squeezy takes PayPal until it closes. Stripe Managed Payments does not support PayPal, so PayPal subscriptions cannot move there.",
      sources: [SRC.lsMigrationFaq],
    },
    {
      label: "Sales tax and VAT",
      us: US.tax,
      them: "It takes on tax calculation and collection liability in all jurisdictions.",
      sources: [SRC.lsPricing],
    },
    {
      label: "License keys and file delivery",
      us: "Not built. Connect your own license or download service.",
      them: "Lemon Squeezy has them until it closes. Stripe Managed Payments does not deliver files, links or license keys.",
      sources: [SRC.lsMigration],
    },
    {
      label: "Self-hosting and open source",
      us: US.hosting,
      them: HOSTED("pricing page"),
      sources: [SRC.lsPricing],
    },
    {
      label: "Businesses in India",
      us: "Razorpay, Cashfree or PayU, with GST invoices by place of supply.",
      them: "India is not on Stripe Managed Payments' list of supported business locations. Cards issued in India must be authorized again to move.",
      sources: [SRC.smpEligibility, SRC.lsMigration],
    },
  ],
  cost: {
    label: "Managed Payments, after Lemon Squeezy",
    at: (v) => usd(0.035 * v),
    none: "",
    basis: "3.5% per transaction, before Stripe's processing fees.",
    also: `Merchants who move from Lemon Squeezy pay 1.5% through December 1, 2027: ${[10_000, 50_000, 250_000].map((v) => dollars(usd(0.015 * v))).join(", ")}.`,
    covers:
      "As a merchant of record, it files your sales tax and VAT. We do not: add your gateway's processing fees and your own tax filing.",
    source: SRC.lsMigrationFaq,
  },
  costs: [
    {
      text: "5% + 50¢ per transaction, until payments stop.",
      source: SRC.lsPricing,
    },
    { text: "Plus 0.5% on subscription payments.", source: SRC.lsFees },
    {
      text: "Plus 1.5% on transactions outside the US, and 1.5% on PayPal transactions.",
      source: SRC.lsFees,
    },
    { text: "Plus 5% on payments recovered by abandoned-cart emails.", source: SRC.lsFees },
    { text: "Plus 3% on sales from merchant affiliate referrals.", source: SRC.lsFees },
    {
      text: "Payouts through Stripe: free to US bank accounts, 1% to bank accounts outside the US. Through PayPal: 50¢ to a US account, 3% up to $30 outside the US.",
      source: SRC.lsFees,
    },
  ],
  block: {
    kicker: "Your decision",
    title: "Three questions before you select a new home",
    lead: "Managed Payments, the move Lemon Squeezy suggests, fits some businesses and not others. Answer these three questions before you plan the move.",
    items: [
      {
        q: "Is your business in a location Managed Payments supports?",
        a: "Its list names the US and Canada, most of Europe, and Australia, Hong Kong, Japan and Singapore. For a business elsewhere, Lemon Squeezy's post suggests Stripe Atlas. Or you bill on your own gateway.",
      },
      {
        q: "Do you sell digital products only?",
        a: "Managed Payments sells software, games, media and online courses. Consulting, design and other professional services are out, and so are physical goods.",
      },
      {
        q: "Do you need tax handled for you?",
        a: "A merchant of record files sales tax and VAT for you. On your own gateway you are the seller: Two Minute Billing works out [the tax on each invoice line](/product/tax), and you or your accountant file it.",
      },
    ],
  },
  fit: {
    us: [
      "Your subscribers pay with PayPal.",
      "You sell services, such as consulting or design, that Managed Payments does not support.",
      "You want to be the seller on your own gateway, with no share of each sale going to your billing tool.",
      "Your business is in a location Managed Payments does not support, India included.",
      FIT_OPEN,
    ],
    them: [
      "You want a merchant of record to take on sales tax and VAT for you.",
      "Your business is in a supported location and you sell eligible digital products.",
      "You want Lemon Squeezy's own tooling to move your card subscriptions, without customers entering their cards again.",
    ],
  },
  cons: [
    CON_MOR_TAX,
    CON_MOR_GATEWAY,
    "No license keys, file delivery or affiliate program. Connect your own tools for those.",
  ],
  moving: [
    "Lemon Squeezy says subscriptions paid by card can move to another provider: ask through the migration form in its dashboard well before March 31, 2027. PayPal subscriptions cannot move to Managed Payments.",
    ...movingMor("Lemon Squeezy"),
  ],
  hub: {
    price: "5% + 50¢, plus surcharges; closing",
    fee: "Yes, 5% + 50¢ and more",
    seller: "Lemon Squeezy, until March 31, 2027",
    gateways: "Through Lemon Squeezy",
    source: SRC.lsGoodbye,
  },
  kind: "mor",
  verdict:
    "Lemon Squeezy is closing, so the choice is another merchant of record or your own gateway. Select Two Minute Billing to be the seller on your own gateway for a fixed monthly fee.",
  faq: [
    {
      label: "When does Lemon Squeezy shut down?",
      content:
        "Lemon Squeezy closed new store sign-ups on November 16, 2026. It stops processing payments, subscription renewals included, on March 31, 2027, and says it cannot extend that date. It suggests starting a move by mid-January 2027. Its migration tooling opened on December 2, 2026. Our shutdown guide has the dates and the steps.",
      link: { text: "shutdown guide", to: "/blog/lemon-squeezy-shutting-down" },
    },
    {
      label: "Is Lemon Squeezy free to use?",
      content:
        "No. It charges 5% + 50¢ per transaction, plus surcharges, and no monthly fee for its ecommerce features. It no longer takes new sign-ups.",
    },
    {
      label: "Who owns Lemon Squeezy?",
      content:
        "Stripe owns Lemon Squeezy. Lemon Squeezy's own post says Stripe acquired it in 2024.",
    },
    {
      label: "Can my subscribers keep their saved cards?",
      content:
        "Lemon Squeezy says most card subscriptions move to Stripe Managed Payments without customers entering their card again. Cards issued in India must be authorized again, and PayPal subscriptions cannot move to Managed Payments. Only subscriptions paid by card can move to another provider, through its migration form.",
    },
    {
      label: "Who files my sales tax and VAT?",
      content:
        "You do, as the seller. We work out US sales tax, VAT and GST on every invoice line and report what you charged, so your filing starts from the right figures.",
      link: { text: "on every invoice line", to: "/product/tax" },
    },
    {
      label: "Is Stripe Managed Payments available in India?",
      content:
        "Not for businesses based in India: India is not on Stripe's list of supported business locations for Managed Payments. With Two Minute Billing, a business in India bills on its own Razorpay, Cashfree or PayU account, with GST invoices by place of supply.",
      link: { text: "GST invoices by place of supply", to: "/solutions/india" },
    },
  ],
  trademark:
    "Lemon Squeezy and Stripe are trademarks of their owners and are named here only to compare.",
};
