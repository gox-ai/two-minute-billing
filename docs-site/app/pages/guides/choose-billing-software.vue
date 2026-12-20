<script setup lang="ts">
/**
 * Guide: how to choose subscription billing software, with a tick-box checklist the reader can
 * copy. No other product is named; named options live on /compare. Every claim about our product
 * is checked against the repo and the product pages. Brief: tmbilling-growth deliverables/
 * guide-choose-billing-software (approved 2026-12-13).
 */
import type { ChecklistGroup } from "~/components/marketing/MkBuyerChecklist.vue";
import MkBuyerChecklist from "~/components/marketing/MkBuyerChecklist.vue";
import MkCta from "~/components/marketing/MkCta.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkGuideCards from "~/components/marketing/MkGuideCards.vue";
import MkGuideHero from "~/components/marketing/MkGuideHero.vue";
import MkGuideSection from "~/components/marketing/MkGuideSection.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkLink from "~/components/marketing/MkLink.vue";
import MkGuideMore from "~/components/marketing/MkGuideMore.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

const freeBand = await useFreeBand();
const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);
const site = useSiteConfig();
const url = `${String(site.url ?? "").replace(/\/+$/, "")}/guides/choose-billing-software`;

const toc = [
  { id: "what-it-does", label: "What it does that a gateway does not" },
  { id: "pricing-models", label: "Criterion 1: pricing models" },
  { id: "gateway", label: "Criterion 2: your payment gateway" },
  { id: "tax", label: "Criterion 3: tax and invoices" },
  { id: "criteria-4-7", label: "Criteria 4 to 7: recovery, customers, cost, exit" },
  { id: "checklist", label: "The buyer checklist" },
  { id: "fit", label: "When not to switch yet" },
  { id: "faq", label: "Questions and answers" },
];

const sell = [
  ["A flat monthly or yearly plan", "Monthly and yearly prices, several currencies, free trials"],
  ["Seats", "Quantity changes mid-period, with proration"],
  ["Usage: API calls, storage, messages", "Metering, billing in arrears, a clear usage record"],
  [
    "Prepaid credits or AI usage",
    "Credit packs that draw down, spend limits, your margin on model costs",
  ],
  ["A plan, add-ons and usage together", "One renewal date and one invoice for all of it"],
];

const checklist: ChecklistGroup[] = [
  {
    id: "pricing",
    title: "Pricing models",
    items: [
      {
        id: "flat",
        label: "Flat monthly and yearly plans",
        ask: "Can I sell one plan monthly and yearly, in more than one currency?",
      },
      {
        id: "seats",
        label: "Per-seat or per-unit pricing",
        ask: "Can a customer add or remove seats mid-period, and how is that charged?",
      },
      {
        id: "usage",
        label: "Usage-based or metered pricing",
        ask: "How is usage reported, and when is it billed?",
      },
      {
        id: "credits",
        label: "Prepaid credits or AI usage",
        ask: "Can customers buy credits that draw down as they use the product?",
      },
      {
        id: "hybrid",
        label: "A plan, add-ons and usage on one invoice",
        ask: "Do they share one renewal date and one invoice?",
      },
    ],
  },
  {
    id: "gateway",
    title: "Your payment gateway",
    items: [
      {
        id: "own",
        label: "Payments go straight to my own gateway account",
        ask: "Whose merchant account takes the payment, and when do I get paid?",
      },
      {
        id: "gateways",
        label: "A specific gateway, or several",
        ask: "Which gateways does it connect, and can I route by currency?",
      },
      {
        id: "cards",
        label: "Card details never reach my servers",
        ask: "Who stores card details, and what is my PCI scope?",
      },
    ],
  },
  {
    id: "tax",
    title: "Tax and invoices",
    items: [
      {
        id: "salestax",
        label: "US sales tax by state",
        ask: "Does it calculate sales tax on each line, and who files and remits?",
      },
      {
        id: "vat",
        label: "VAT or GST for customers abroad",
        ask: "Does it handle reverse charge and customer tax IDs?",
      },
      {
        id: "invoices",
        label: "Branded invoices and credit notes",
        ask: "Can I issue credit notes and PDFs with my branding?",
      },
    ],
  },
  {
    id: "recovery",
    title: "Failed payments",
    items: [
      {
        id: "retries",
        label: "Smart retries for failed cards",
        ask: "How does it time retries, and can I change them?",
      },
      {
        id: "emails",
        label: "Emails that ask for a new card",
        ask: "Are recovery emails included, and can I edit them?",
      },
      {
        id: "backup",
        label: "A backup payment method",
        ask: "Can a customer store a second card that is tried when the first fails?",
      },
    ],
  },
  {
    id: "customers",
    title: "Customers, reports and API",
    items: [
      {
        id: "checkout",
        label: "Hosted checkout and buy links",
        ask: "Do I need to build a checkout page myself?",
      },
      {
        id: "portal",
        label: "A portal where customers manage their plan",
        ask: "Can customers change plan, update a card and get invoices without me?",
      },
      {
        id: "changes",
        label: "Upgrades with proration",
        ask: "Does it show the prorated amount and tax before a change is confirmed?",
      },
      {
        id: "metrics",
        label: "MRR, churn and cohort reports",
        ask: "Can I open a figure and see the records behind it?",
      },
      {
        id: "api",
        label: "A full API and webhooks",
        ask: "Is every dashboard action also in the API?",
      },
      {
        id: "accounting",
        label: "Sync with my accounting software",
        ask: "Which accounting systems does it sync with, and how often?",
      },
    ],
  },
  {
    id: "exit",
    title: "Cost, hosting and exit",
    items: [
      {
        id: "predict",
        label: "A price I can predict",
        ask: "What is the most I could pay at three times my volume?",
      },
      {
        id: "selfhost",
        label: "The option to self-host",
        ask: "Is there an open-source edition, and under which license?",
      },
      {
        id: "import",
        label: "Import of my current subscriptions",
        ask: "Does each subscription renew on its current date, with no double charge?",
      },
      {
        id: "leave",
        label: "A way to take my data with me",
        ask: "How do I get all my data out, and in what format?",
      },
    ],
  },
];

const cards = [
  {
    id: "recovery",
    kicker: "Criterion 4",
    title: "Failed payments and recovery",
    asks: [
      "How does it time retries, and can I change them?",
      "Does it email the customer to update a card?",
      "Can a customer store a backup card?",
    ],
    ours: "Two Minute Billing has smart retries, a backup card and recovery emails on every plan.",
    link: { to: "/product/recovery", label: "How recovery works" },
  },
  {
    id: "customers",
    kicker: "Criterion 5",
    title: "Checkout, portal and plan changes",
    asks: [
      "Is checkout hosted for me, or do I build it?",
      "Can customers change plan and update a card alone?",
      "Does a plan change show the prorated amount first?",
    ],
    ours: "Hosted checkout, buy links and a customer portal are included, and a plan change shows its amounts before you confirm.",
    link: { to: "/guides/prorated-billing", label: "How proration works" },
  },
  {
    id: "price",
    kicker: "Criterion 6",
    title: "What the software itself costs",
    asks: [
      "Is the price flat, a percentage of billing, or per event?",
      "What is the most I could pay at three times my volume?",
      "Is there a minimum, a setup fee or an annual commitment?",
    ],
    ours: "Two Minute Billing is free below a monthly billing limit. Then you pay a fixed monthly fee.",
    link: { to: "/guides/billing-software-cost", label: "The cost guide and calculator" },
  },
  {
    id: "hosting",
    kicker: "Criterion 7",
    title: "Hosting and exit",
    asks: [
      "Can I run it on my own servers, and under which license?",
      "How do I get all my data out, and in what format?",
      "Can it import my current subscriptions without double charges?",
    ],
    ours: "The engine is open source under the AGPL-3.0, Cloud is the hosted option, and every dashboard screen is also in the API.",
    link: { to: "/open-source", label: "About open source" },
  },
];

const faq = [
  {
    label: "What is subscription billing software?",
    content:
      "Subscription billing software keeps track of who is subscribed to what, raises invoices on schedule, works out proration and tax, retries failed payments and reports revenue. Your payment gateway charges the card. The billing software decides what to charge and when.",
  },
  {
    label: "Do I need billing software if I use a payment gateway?",
    content:
      "You need billing software once your pricing or your customers' plans change often. With a few hundred subscribers on one flat plan, your gateway's own subscription tool may be enough. Add billing software when you add seats, usage or credits, sell in several currencies, need tax on invoices, or lose time to plan changes and failed payments.",
  },
  {
    label: "What are the key features of billing software?",
    content:
      "Seven features matter most: pricing models, a gateway connection, tax and invoices, failed-payment recovery, checkout and portal, reports, and an API. The checklist on this page turns each into a question.",
  },
  {
    label: "How does subscription billing work?",
    content:
      "A customer subscribes to a plan. Each period, the software raises an invoice, adds tax and asks the payment gateway to charge the saved card. If the charge fails, it retries and emails the customer. A plan change in the middle of a period is prorated.",
  },
  {
    label: "Can I make my own billing software?",
    content:
      "Yes, and many teams start that way. The cost comes later: proration, tax rules, retries, credit notes and audit trails all need an owner. Build it yourself only if billing is your product. Otherwise, price the upkeep before you start.",
    link: { text: "price the upkeep", to: "/guides/billing-software-cost" },
  },
  {
    label: "What are the different types of billing systems?",
    content:
      "Three kinds of billing tools are common: invoicing, subscription billing and merchant of record. Invoicing tools send one-off invoices. Merchant-of-record platforms sell in their own name and handle tax. This guide is about subscription billing software, which runs recurring charges.",
  },
  {
    label: "Is there any free, open-source billing software available?",
    content:
      "Yes. Two Minute Billing is open source under the AGPL-3.0, with the engine, dashboard and docs, and no limits when you self-host. Cloud is free while you bill less than the Free band. Other open-source engines exist: check each one's license and what it leaves to you.",
    link: { text: "open source", to: "/open-source" },
  },
  {
    label: "What software should I use for B2B billing?",
    content:
      "Look for invoices with credit notes, customer tax IDs and VAT reverse charge, and both card and bank payment. Two Minute Billing covers those and runs on your own gateway account. To see named options side by side, read the comparisons.",
    link: { text: "the comparisons", to: "/compare" },
  },
  {
    label: "How long does switching billing software take?",
    content:
      "Switching time depends on how much you have to move. The importer brings your plans, customers, saved cards and subscriptions, and each subscription renews from the end of its current term, so nobody pays twice. On Cloud we move you, free.",
    link: { text: "The importer", to: "/help/guides/import-your-data" },
  },
];

useMarketingSeo({
  title: "How to choose subscription billing software",
  crumb: "Choose billing software",
  parents: [{ name: "Guides", path: "/guides" }],
  description:
    "Seven criteria for choosing subscription billing software, what each means, and a checklist you can tick and copy to ask every vendor the same questions.",
  og: {
    headline: "Guide",
    title: "How to choose subscription billing software",
    description: "Seven criteria and a checklist.",
  },
  faq,
});

const points = [
  "Every feature is available in live mode, even when you pay nothing.",
  "Your own payment gateway account, so the money goes straight to you",
  "Your monthly price varies by billing range. We never take a share of revenue.",
];
const topics = {
  "what-it-does": "what billing software does",
  "pricing-models": "pricing models",
  gateway: "your payment gateway",
  tax: "tax and invoices",
  "criteria-4-7": "recovery, checkout, cost and exit",
  checklist: "the buyer checklist",
  fit: "when not to switch yet",
  faq: "the buying questions",
};
const more = GUIDES.filter((g) => g.to !== "/guides/choose-billing-software");
</script>

<template>
  <div>
    <MkGuideHero
      h1="How to choose subscription billing software"
      lede="The Two Minute Billing buyer checklist covers seven things to check when you choose subscription billing software: pricing models, your payment gateway, tax and invoices, failed-payment recovery, what customers see at checkout, what it costs, and whether you can self-host or leave. The checklist below turns them into questions."
      :reason="reason"
      :toc="toc"
    />

    <MkGuideSection
      id="what-it-does"
      kicker="The basics"
      title="What billing software does that your gateway does not"
      answer="A payment gateway moves money: it charges a card and reports the result. Billing software decides what to charge and when. It keeps the subscription, raises invoices, prorates changes, retries failed payments and reports revenue. You need it when your pricing, or your customers' plans, change over time."
      surface="tint"
      job="read"
    >
      <ul class="mk-ticks">
        <li>State: who is subscribed to what, and until when.</li>
        <li>Invoices and credit notes, with tax on each line.</li>
        <li>Proration when a plan changes in the middle of a period.</li>
        <li>Retries and emails when a payment fails.</li>
        <li>Reports on revenue, churn and growth.</li>
      </ul>
      <p>
        In Two Minute Billing the engine keeps the subscription state. Your gateway only charges
        cards and stores them.
      </p>
    </MkGuideSection>

    <MkGuideSection
      id="pricing-models"
      kicker="Criterion 1"
      title="Pricing models you need now and in 18 months"
      answer="Check the pricing models you sell today and the ones you may add within 18 months. A tool that handles flat plans only forces workarounds once you add seats, usage or credits. List what you sell now, add what is likely next, and check that the tool supports both, on one invoice."
      wide
      job="compare"
    >
      <div
        class="mk-table-box gs-table"
        role="region"
        aria-labelledby="gb-sell-cap"
        tabindex="0"
        data-checked="2026-12-13"
        data-source="/product/subscriptions"
      >
        <table>
          <caption id="gb-sell-cap">
            If you sell this, check this
          </caption>
          <thead>
            <tr>
              <th scope="col">If you sell</th>
              <th scope="col">Check that the tool handles</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in sell" :key="s[0]">
              <td data-label="If you sell">{{ s[0] }}</td>
              <td data-label="Check that the tool handles">{{ s[1] }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        Two Minute Billing has nine pricing models in one catalog. See
        <MkLink to="/product/subscriptions">subscription management</MkLink>.
      </p>
    </MkGuideSection>

    <MkGuideSection
      id="gateway"
      kicker="Criterion 2"
      title="Your payment gateway"
      answer="Billing software connects to payments in one of three ways. It can use your own gateway account, take payments through its own account, or act as merchant of record and sell in its own name. The model decides who holds your money, who owns the customer's card and how hard it is to leave."
      surface="tint"
      job="compare"
    >
      <h3>Your own gateway account</h3>
      <p>
        You keep your merchant account and the money goes straight to you. You handle the gateway's
        fees and disputes. Two Minute Billing works this way, with 12 payment gateways on
        <MkLink to="/integrations">the integrations page</MkLink>.
      </p>
      <h3>Payments through the tool's account</h3>
      <p>
        Setup is faster, but the vendor holds the funds and the card relationship. Moving later can
        mean moving saved cards, so ask how it works.
      </p>
      <h3>Merchant of record</h3>
      <p>
        The vendor sells to your customer in its own name, collects the tax and pays you. It wins
        for a small team that sells digital products worldwide and wants no tax registrations. It
        costs a share of each sale, and you do not own the sale.
      </p>
    </MkGuideSection>

    <MkGuideSection
      id="tax"
      kicker="Criterion 3"
      title="Tax and invoices"
      answer="Ask three things about tax: whether the tool calculates it on each invoice line, which taxes it covers, and who files and remits. Most billing software calculates tax. Few file it for you. Know the answer before you sell in a new state or country, because it decides who carries the risk."
      job="read"
    >
      <ul class="mk-ticks">
        <li>Which taxes does it cover: US sales tax, VAT, GST?</li>
        <li>Is tax calculated on each invoice line?</li>
        <li>Can it mark a customer tax-exempt, or check a tax ID?</li>
        <li>Who files and who remits?</li>
      </ul>
      <p>
        Two Minute Billing calculates US sales tax by state at the rates you set, VAT with reverse
        charge, and GST, on each invoice line. You or your accountant file and remit it; we do not.
        See <MkLink to="/product/tax">how tax works</MkLink>.
      </p>
    </MkGuideSection>

    <MkGuideSection
      id="criteria-4-7"
      kicker="Criteria 4 to 7"
      title="Recovery, customers, cost and exit"
      surface="tint"
      answer="Four more checks finish the list: how the tool recovers failed payments, what customers see at checkout and in the portal, what the software itself costs, and whether you can host it yourself or leave. Each card gives the questions to ask any vendor and how Two Minute Billing answers them."
      wide
      job="compare"
    >
      <MkGuideCards :items="cards" />
    </MkGuideSection>

    <MkGuideSection
      id="checklist"
      kicker="Tool"
      class="gs-tight"
      surface="dark"
      title="The buyer checklist"
      answer="Tick what your business needs. Each tick becomes a question to ask any billing tool, grouped by the seven criteria above. The list lives in the page address, so you can send it to a colleague, and you can copy it as a Markdown checklist. It does not score any product."
      wide
      job="act"
    >
      <MkBuyerChecklist :groups="checklist" :url="url" />
    </MkGuideSection>

    <MkGuideSection
      id="fit"
      kicker="Honest fit"
      surface="tint"
      title="When to build it yourself, and when not to switch yet"
      answer="Not every business needs billing software yet. With a few hundred subscribers on one flat plan, your payment gateway's own subscription tool may be enough. Switch when you add seats, usage or credits, sell in several currencies, need tax on invoices, or spend real time on failed payments and plan changes."
      job="read"
    >
      <div class="gs-pair">
        <div>
          <h3>Stay where you are if</h3>
          <ul class="mk-ticks">
            <li>You have a few hundred subscribers.</li>
            <li>You sell one flat plan in one currency.</li>
            <li>You need no tax on invoices.</li>
          </ul>
        </div>
        <div>
          <h3>Switch when</h3>
          <ul class="mk-ticks">
            <li>You add seats, usage or credits.</li>
            <li>You sell in several currencies.</li>
            <li>Failed payments or plan changes take real time.</li>
          </ul>
        </div>
      </div>
      <p>
        Build it yourself only if billing is your product. For everyone else, the upkeep outlasts
        the first version.
      </p>
      <p>
        Buyers who need full revenue recognition or several legal entities should look further.
        Compare enterprise tools on <MkLink to="/compare">the comparison pages</MkLink>.
      </p>
    </MkGuideSection>

    <MkFaq
      id="faq"
      box
      wide
      :items="faq"
      title="Billing software questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <MkCta
      place="close"
      title="Start billing on your own gateway"
      accent="your own gateway"
      description="No credit card to start. Then a fixed monthly fee, never a share of your revenue."
      shot="/product/business-home-2026-11-11"
      :zoom="1.6"
      data-fold="close"
      data-surface="tint"
      data-job="act"
    />

    <MkGuideMore :links="more" />

    <MkKit
      title="Start billing on your own gateway"
      :reason="reason"
      :points="points"
      :topics="topics"
    />
  </div>
</template>
