/** The stripe-billing comparison page. Allowlisted by path like compare.ts. */
import type { Comparison, CostAtSize } from "../compare";
import { SRC, US, movingGateway, FIT_FLAT, FIT_OPEN, usd, dollars } from "./shared";
const stripeCost: CostAtSize = {
  label: "Stripe Billing",
  at: (v) => usd(Math.min(0.007 * v, v <= 100_000 ? 620 : 620 + 0.0067 * (v - 100_000))),
  none: "",
  basis:
    "The lower of its two published options: pay as you go at 0.7% of Billing volume, or Pay monthly at $620 for up to $100,000 and 0.67% above that.",
  also: "Stripe Tax is priced on its own, per transaction, on both options.",
  source: SRC.sbPricing,
};

export const stripeBilling: Comparison = {
  slug: "stripe-billing-alternative",
  hero: {
    ill: "IllCmpKeepStripeHero",
    alt: "One Stripe account stays connected. A fee on billing volume grows with revenue. Two Minute Billing charges a fixed monthly fee on the same account.",
    motion: "zoom",
    block: {
      kind: "ticks",
      items: [
        "Your Stripe account stays connected",
        "Stripe still charges the cards",
        "Add a second gateway beside Stripe",
      ],
    },
  },
  name: "Stripe Billing",
  keyword: "stripe billing alternative",
  title: "Stripe Billing alternative: keep Stripe",
  h1: "A Stripe Billing alternative that keeps your Stripe account",
  eyebrow: "Stripe Billing alternative",
  description:
    "Keep your Stripe account and drop the 0.7% Billing fee. Two Minute Billing charges a fixed monthly fee, takes 0% of revenue and adds 11 more payment gateways.",
  intro:
    "Stripe Billing charges a fee on your Billing volume, on top of payment fees. Two Minute Billing bills through the same Stripe account for a [fixed monthly fee](/pricing), never a share of your revenue, and can add 11 more gateways. Stripe Billing is the simpler choice if you want billing, payments and tax from one company.",
  summary: "Keep your Stripe account, without a percentage of billing volume.",
  difference:
    "Stripe Billing charges a fee on your Billing volume. We bill through the same Stripe account for a fixed monthly fee, and add 11 more gateways.",
  og: {
    headline: "Stripe Billing alternative",
    title: "Keep Stripe. Change the billing.",
    description: "A fixed monthly fee. 0% of revenue.",
  },
  glance: [
    {
      label: "Price",
      us: "Fixed monthly fee",
      them: "0.7% of Billing volume, or $620 a month up to $100,000",
    },
    { label: "Gateways", us: "Stripe and 11 more", them: "Stripe" },
    { label: "Self-hosting", us: "Free, every feature", them: "Hosted, part of Stripe" },
  ],
  rows: [
    {
      label: "Price",
      us: US.price,
      them: "Pay as you go: 0.7% of Billing volume, with no recurring fees. Pay monthly: $620 a month on an annual subscription, for up to $100,000 of Billing volume a month, then 0.67%. Above $1,000,000 a month: contact sales.",
      sources: [SRC.sbPricing],
    },
    {
      label: "Fee on your revenue",
      us: US.fee,
      them: "Yes. Pay as you go: 0.7% of Billing volume. Pay monthly: $620 a month for up to $100,000, then 0.67% of the rest.",
      sources: [SRC.sbPricing],
    },
    {
      label: "Other costs",
      us: US.other,
      them: "Card processing, Invoicing, usage-based billing, Stripe Tax and Revenue Recognition are each priced on their own pages. Stripe Tax: 0.5% per transaction (no-code) or 50¢ per transaction (API), where you are registered.",
      sources: [SRC.sbPricing, SRC.stTaxPricing],
    },
    {
      label: "Who is the seller",
      us: US.seller,
      them: "You, on your Stripe account.",
      sources: [SRC.sbPricing],
    },
    {
      label: "Payment gateways",
      us: US.gateways,
      them: "Stripe payments, priced on their own page.",
      sources: [SRC.sbPricing],
    },
    {
      label: "Sales tax and VAT",
      us: US.tax,
      them: "Stripe Tax calculates sales tax, VAT and GST, and helps you manage registrations and filings. It has its own fee.",
      sources: [SRC.stTax, SRC.stTaxPricing],
    },
    {
      label: "India GST",
      us: US.gst,
      them: "Stripe Tax collects only IGST in India, on digital products, and only for remote sellers with no presence there.",
      sources: [SRC.stTaxIndia],
    },
    {
      label: "Self-hosting and open source",
      us: US.hosting,
      them: "Hosted, as part of Stripe.",
      sources: [SRC.sbPricing],
    },
    {
      label: "Subscription analytics",
      us: US.analytics,
      them: "MRR, ARPU, lifetime value, trial conversion, churn and retention by cohort.",
      sources: [SRC.sbAnalytics],
    },
  ],
  cost: stripeCost,
  costs: [
    {
      text: "Pay as you go: no recurring fees, a percentage of Billing volume.",
      source: SRC.sbPricing,
    },
    {
      text: "Pay monthly: an annual subscription, paid monthly, with a set amount of Billing volume included.",
      source: SRC.sbPricing,
    },
    {
      text: "Card processing, Invoicing, usage-based billing and Revenue Recognition each have their own price.",
      source: SRC.sbPricing,
    },
    {
      text: "Stripe Tax: a fee per transaction where you are registered.",
      source: SRC.stTaxPricing,
    },
  ],
  block: {
    kicker: "Build or buy",
    title: "Should I build billing myself on Stripe?",
    lead: "Building is the right choice when the billing logic is your product. When it is not, answer these questions first. Each yes is work that a billing layer does for you, on the same Stripe account.",
    items: [
      {
        q: "Do customers change plans in the middle of a term?",
        a: "Then you need proration: a credit for the unused days and a charge for the new plan, on one invoice.",
      },
      {
        q: "Do some payments fail?",
        a: "Then you need retries on a schedule, a backup card and emails that ask the customer to [update the card](/product/recovery).",
      },
      {
        q: "Do you sell in more than one US state or country?",
        a: "Then you need tax on each invoice line by place of supply, and invoices and credit notes that show it.",
      },
      {
        q: "Do you bill for usage?",
        a: "Then you need usage records that bill in the right period, also when a record arrives late.",
      },
      {
        q: "Is a percentage worth it at $40,000 a month?",
        a: `From Stripe's published rates, Stripe Billing costs ${dollars(stripeCost.at(40_000))} a month at $40,000 billed, and the fee grows with each sale. To see our fixed monthly fee for your billing range, [compare the plans](/pricing).`,
      },
    ],
  },
  fit: {
    us: [
      FIT_FLAT,
      "You want a second gateway beside Stripe, such as Adyen or PayPal, for the currencies you select.",
      FIT_OPEN,
    ],
    them: [
      "You want Stripe Tax to find your rates and help you register and file.",
      "You want billing, payments and tax from one company, in one dashboard.",
      "You do not want a second system beside your Stripe account.",
    ],
  },
  cons: [
    "You enter [tax rates](/product/tax) yourself. Stripe Tax finds them for you.",
    "A second system to run beside your Stripe account.",
  ],
  moving: [
    "Your Stripe account stays connected, and Stripe still charges the cards.",
    ...movingGateway("Stripe Billing"),
  ],
  hub: {
    price: "0.7%, or $620 a month up to $100,000",
    fee: "Yes",
    seller: "You",
    gateways: "Stripe",
    source: SRC.sbPricing,
  },
  kind: "percent",
  verdict:
    "Select Two Minute Billing to keep Stripe and drop the percentage. Stay with Stripe Billing if you want Stripe Tax to handle tax for you.",
  faq: [
    {
      label: "Is Stripe Billing worth 0.7% of revenue?",
      content: `The answer depends on your volume. At $40,000 billed a month, pay as you go comes to ${dollars(stripeCost.at(40_000))} a month, and the fee grows with every sale. Two Minute Billing charges a fixed monthly fee for your billing range on the same Stripe account.`,
      link: { text: "a fixed monthly fee for your billing range", to: "/pricing" },
    },
    {
      label: "Can I keep using Stripe?",
      content:
        "Yes. Stripe still charges the cards and pays you out, at Stripe's own fees. We replace the billing layer: plans, invoices, tax, retries and reports.",
    },
    {
      label: "Is there a fee on top of Stripe's?",
      content:
        "Not a percentage. Cloud has a fixed monthly fee for your billing range, and the self-hosted edition is free. Stripe's payment fees stay as they are.",
    },
    {
      label: "Who works out the sales tax?",
      content:
        "We do, on every invoice line, from the rates you enter for each state or country. Stripe Tax finds the rates for you and helps you file, for its own fee per transaction.",
      link: { text: "on every invoice line", to: "/product/tax" },
    },
    {
      label: "Can I bill for usage?",
      content:
        "Yes. Record usage as it happens and bill it in arrears with the subscription fee. A late record still bills in the period it happened.",
      link: { text: "bill it in arrears", to: "/solutions/usage" },
    },
  ],
  trademark:
    "Stripe and Stripe Billing are trademarks of their owner and are named here only to compare.",
};
