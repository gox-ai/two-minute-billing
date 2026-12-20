<script setup lang="ts">
/**
 * The product landing page. Its existence is load-bearing: Docus stops defining the `/` route
 * when `app/pages/index.vue` exists, so this file owns the root of the site.
 *
 * Every claim is something the product does today. No logos or customer numbers until a
 * customer agrees to be named; no vanity counts either. Gateways are named in one place only (the hub): the copy says
 * "your payment gateway", because the list will grow.
 */
import MkByline from "~/components/marketing/MkByline.vue";
import MkCtaButton from "~/components/marketing/MkCtaButton.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkGatewayPicker from "~/components/marketing/MkGatewayPicker.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkLink from "~/components/marketing/MkLink.vue";
import MkHomeCta from "~/components/marketing/MkHomeCta.vue";
import MkHomeTour from "~/components/marketing/MkHomeTour.vue";
import MkIllustration from "~/components/marketing/MkIllustration.vue";
import type { SchemaOffer } from "~/composables/useMarketingSeo";
import gatewayData from "../../data/gateways.json";

definePageMeta({ layout: "marketing", header: false, footer: false });

const repo = useRepoUrl();
const modifiers = useShotModifiers();

/** The Free plan from the same catalogue read as /pricing, so the two pages never disagree. */
const { data: plans } = await useFetch("/api/plans", { key: "plans" });
const freePlans = computed(() => plans.value?.free ?? []);
const freeBand = await useFreeBand();
const steps = await useStepPrices();
/** The Free plan in each catalogue currency. Paid prices are left to /pricing. */
const offers = computed<SchemaOffer[]>(() =>
  freePlans.value.length
    ? freePlans.value.map((p) => ({
        name: "Free plan",
        price: "0",
        priceCurrency: p.currency,
        description: p.description ?? "Every feature in live mode. No credit card required.",
      }))
    : [
        {
          name: "Free plan",
          price: "0",
          priceCurrency: plans.value?.preferred ?? "USD",
          description: "Every feature in live mode. No credit card required.",
        },
      ],
);

/** The offer every main button carries, and the dialogs' points (MkKit). */
const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);
const points = [
  "Every feature, in live mode",
  "Your own payment gateway account, so the money goes straight to you",
  "Your monthly price varies by billing range. We never take a share of revenue.",
];
/** What each fold is about, for the exit offer's "You read the most about ...". */
const topics = {
  payments: "how payments work",
  pricing: "pricing and moving from your current tool",
  "ai-billing": "AI billing",
  solutions: "billing by business type",
  how: "getting started",
  developers: "the API",
  faq: "the common questions",
};
/** The page's last change (the byline's date), as the check date of its table. */
const pageDates = useState<{ path: string; m?: string } | null>("tm-page-seo");
const checked = computed(() => pageDates.value?.m?.slice(0, 10));

const gatewayCount = gatewayData.gateways.length;

/** The plan prices, read from the catalogue at build time, with the date they were read. */
const catChecked = useState("hp-cat-checked", () => new Date().toISOString().slice(0, 10));
const catCheckedText = computed(() =>
  new Date(`${catChecked.value}T00:00:00Z`).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }),
);
const planRows = computed(() => {
  const cur = plans.value?.preferred ?? "USD";
  const f = (m: number) =>
    new Intl.NumberFormat(moneyLocale(cur), {
      style: "currency",
      currency: cur,
      maximumFractionDigits: 0,
    }).format(m / 100);
  const free = freePlans.value.find((p) => p.currency === cur);
  const paid = (plans.value?.plans ?? [])
    .filter((p) => p.currency === cur && p.interval === "month" && p.amountMinor > 0)
    .sort((a, b) => a.amountMinor - b.amountMinor)
    .map((p) => {
      const band = bandOf(p);
      return {
        bills: band ? `Up to ${f(band)} a month` : "",
        price: `${f(p.amountMinor)} a month`,
      };
    });
  return [
    ...(free?.bandMinor ? [{ bills: `Under ${f(free.bandMinor)} a month`, price: f(0) }] : []),
    ...paid,
  ];
});

/** The developer band's spec list: what an integration can rely on. */
const devSpecs = [
  { k: "Testing", v: "Test cards for declines, expired cards and 3-D Secure" },
  { k: "Events", v: "Signed webhooks for billing events, retried on failure" },
  { k: "Runs on", v: "Node.js and PostgreSQL" },
];

/** The AI billing band: what the margin story rests on. Each claim is on /solutions/ai-billing. */
const aiPoints = [
  {
    title: "Model prices that keep up",
    body: "A dated price list, checked every hour. Your markup follows it: at 20%, a $2.50 list price per 1M tokens is $3.00, and $0.05 per image is $0.06.",
  },
  {
    title: "Credits checked before each call",
    body: "Prepaid credits collect the money first. Your app checks the balance before each call.",
  },
  {
    title: "Margin per customer",
    body: "Price, model cost and margin by customer, model and meter.",
  },
];

const solutions = [
  {
    title: "SaaS billing",
    body: "Seats, add-ons, monthly and yearly plans.",
    link: "SaaS billing software",
    to: "/solutions/saas",
  },
  {
    title: "Usage-based billing",
    body: "Meters and rate cards, billed with the plan fee.",
    link: "Metered billing",
    to: "/solutions/usage",
  },
  {
    title: "AI billing",
    body: "Model prices, prepaid credits and spend limits, with margin per customer.",
    link: "AI billing software",
    to: "/solutions/ai-billing",
  },
  {
    title: "Ecommerce and D2C",
    body: "One-time and repeat orders from one checkout, with skips and pauses.",
    link: "Billing for ecommerce",
    to: "/solutions/ecommerce",
  },
];

/** The lifecycle, one line each; the product cards these replace said the same at length. */
const lifecycle = [
  {
    title: "Subscriptions",
    body: "Trials, upgrades, pauses and proration, calculated for you.",
    to: "/product/subscriptions",
  },
  {
    title: "Recurring invoices",
    body: "Invoices on schedule, with tax and discounts, as a branded PDF.",
    to: "/product/invoicing",
  },
  {
    title: "Failed payment recovery",
    body: "Retries on your schedule, backup cards and one-click payment links.",
    to: "/product/recovery",
  },
  {
    title: "Tax on each line",
    body: "VAT, GST, US sales tax by state and EU VAT reverse charge.",
    to: "/product/tax",
  },
  {
    title: "Checkout and portal",
    body: "Hosted checkout, buy links and a self-serve customer portal.",
    to: "/product/checkout-portal",
  },
  {
    title: "MRR and churn",
    body: "MRR, churn, cohorts and receivables, in each currency.",
    to: "/product/reporting",
  },
];

/** What the billing layer does, and what stays with the merchant (we are not a merchant of record). */
const split = [
  {
    we: "Decide what to charge and when: renewals, plan changes and retries",
    you: "Your gateway account, its pricing and your payouts",
  },
  {
    we: "Raise invoices with the tax on each line, and keep the records",
    you: "Filing your tax returns, with your accountant",
  },
  {
    we: "Run checkout, the customer portal and billing emails",
    you: "The sale itself: you are the seller, not us",
  },
];

/** Three steps, one line each. */
const how = [
  { n: 1, title: "Connect", body: "Connect the gateway account you already have." },
  { n: 2, title: "Set up", body: "Add your plans, prices and tax." },
  { n: 3, title: "Bill", body: "Invoices, charges and retries run on schedule." },
];

const faq = computed(() => [
  {
    label: "What is subscription billing software?",
    content:
      "Subscription billing software charges your customers on a schedule and keeps the records. It raises recurring invoices with tax, bills usage and AI tokens, retries failed payments (dunning) and gives customers a portal to manage their plan. Two Minute Billing does this through your own payment gateway account.",
  },
  {
    label: "Do I need my own payment gateway?",
    content:
      "Yes. Two Minute Billing connects to your own payment gateway account, and the money goes straight to it. We never hold your funds, and you keep your gateway pricing.",
  },
  {
    label: "Are you a merchant of record?",
    content:
      "No. You stay the seller, on your own payment gateway account. Two Minute Billing raises the invoices and keeps the tax records, and filing stays with you or your accountant. If you want a company to sell for you and file sales tax and VAT, use a merchant of record.",
  },
  {
    label: "Is there a free subscription billing plan?",
    content: `Yes. Two Minute Billing Cloud is free while you bill less than ${freeBand.value} a month. Then you pay a fixed monthly fee based on your billing range, never a share of your revenue. You do not need a credit card to start.`,
  },
  {
    label: "How is a fixed monthly fee different from a percentage fee?",
    content:
      "A percentage fee grows with every sale you bill. Two Minute Billing charges a fixed monthly fee that rises only when you move into a higher billing range. Every feature is included, even when you pay nothing.",
  },
  {
    label: "Is Two Minute Billing open source?",
    content:
      "Yes. The Two Minute Billing engine is open source under the AGPL-3.0. Self-host it on your own servers with all features, or let us run it on our Cloud.",
  },
  {
    label: "Can I move from my current billing tool?",
    content:
      "Yes. The importer brings your plans, customers, saved cards and subscriptions, and each subscription renews from the end of its current term, so nobody pays twice. On Cloud we move you, free. When you self-host, the importer is open source.",
  },
  {
    label: "Do you store card numbers?",
    content:
      "No. Your payment gateway stores the cards. We keep only the reference that the gateway gives us, so Two Minute Billing stays in PCI DSS SAQ-A scope.",
    link: { text: "PCI DSS SAQ-A scope", to: "/security" },
  },
]);

useMarketingSeo({
  fullTitle: "Subscription billing software | Two Minute Billing",
  title: "Subscription billing software",
  description:
    "Subscription billing software on your own payment gateway: recurring invoices with tax, usage and AI billing, dunning and MRR reports. Free to start.",
  og: {
    headline: "Subscription billing software",
    title: "Subscription billing on your own payment gateway",
    description:
      "Recurring invoices with tax, payment recovery and MRR reports. Cloud or self-hosted.",
  },
  offers,
  faq: faq.value,
});
</script>

<template>
  <div class="hp">
    <!-- 1. Hero: the words and one action left, the demo right (user decisions 2026-11-11: these three names and logos are allowed here) -->
    <MkFold name="hero" surface="plain" job="hook" still class="mk-hero hp-hero">
      <UContainer class="hp-hero-grid">
        <div class="hp-hero-text">
          <h1 class="mk-h1 text-highlighted">
            Subscription billing software on your own payment gateway
          </h1>
          <p class="hp-lede mt-5">
            Payments go to you through your own payment gateway account, and your
            <MkLink to="/pricing">fixed monthly fee</MkLink> depends on your billing range. We never
            take a share of revenue.
          </p>
          <MkCtaButton place="hero" :reason="reason" class="mt-8 items-start" />
        </div>
        <div class="hp-hero-side">
          <MkHomeTour />
        </div>
      </UContainer>
    </MkFold>

    <!-- 2. Your gateway, your money: the gateway picker, then what we do and what stays with you -->
    <MkFold id="why" name="payments" surface="tint" job="prove" :data-checked="checked">
      <UContainer>
        <div class="hp-intro">
          <h2 class="mk-h2 text-highlighted">
            Subscription billing for SaaS, AI and ecommerce businesses
          </h2>
          <p class="hp-body mt-5 max-w-[44rem]">
            Two Minute Billing charges customers on schedule, handles plan changes, recovers failed
            payments and reports MRR and churn. It creates recurring invoices and calculates sales
            tax, VAT and GST on every invoice.
          </p>
        </div>
        <div class="hp-proof" data-md="skip">
          <p id="proof-title" class="hp-proof-label">Businesses that bill with us</p>
          <ul class="hp-logos" aria-labelledby="proof-title">
            <li>
              <img
                src="/customers/twominutereports.svg"
                alt="Two Minute Reports logo"
                width="1688"
                height="1708"
                style="--h: 36px"
              />
            </li>
            <li>
              <img
                src="/customers/makepassportphoto.png"
                alt="Make Passport Photo logo"
                width="316"
                height="54"
                style="--h: 22px"
              />
            </li>
            <li>
              <img
                src="/customers/illustrationsai.png"
                alt="Illustrations AI logo"
                width="248"
                height="39"
                style="--h: 19px"
              />
            </li>
          </ul>
        </div>
        <MkGatewayPicker>
          <template #text>
            <span class="mk-kicker mb-4">Payments</span>
            <h2 class="mk-h2 text-highlighted">
              Your gateway collects the money.
              <span class="mk-tone">We run the billing.</span>
            </h2>
            <p class="hp-body mt-5 max-w-[30rem]">
              Connect the gateway accounts you already have.
              <MkLink to="/product/payments">The money goes straight to your account</MkLink>, and
              we never hold it. You keep your gateway's pricing, and you stay the seller: Two Minute
              Billing is not a merchant of record.
            </p>
            <ul class="hp-pay-ticks mt-6">
              <li>
                <UIcon name="i-lucide-check" class="hp-tick" />
                <span
                  >{{ gatewayCount }} payment gateways,
                  <MkLink to="/integrations">one billing engine</MkLink></span
                >
              </li>
              <li>
                <UIcon name="i-lucide-check" class="hp-tick" />
                <span
                  >Card numbers stay with your gateway:
                  <MkLink to="/security">PCI DSS SAQ-A</MkLink></span
                >
              </li>
            </ul>
          </template>
          <template #visual>
            <div class="hp-ill-frame">
              <MkIllustration
                name="IllHomeHub"
                :width="600"
                :height="420"
                alt="Your gateway accounts connect to the billing engine, which sends email and webhooks and runs the portal and checkout."
              />
            </div>
          </template>
        </MkGatewayPicker>
        <div
          class="hp-table-wrap mt-12"
          role="region"
          aria-label="What we do and what stays with you"
          tabindex="0"
        >
          <table :data-checked="checked" data-source="/product/payments" class="hp-table">
            <caption class="hp-table-cap">
              What Two Minute Billing does, and what stays with you
            </caption>
            <thead>
              <tr>
                <th scope="col" class="mk-label">We do</th>
                <th scope="col" class="mk-label">You keep</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in split" :key="r.we">
                <td>{{ r.we }}</td>
                <td>{{ r.you }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </UContainer>
    </MkFold>

    <!-- 3. What it costs, beside moving from another tool; the fee model under both -->
    <MkFold id="pricing" name="pricing" surface="plain" job="relief" :data-checked="catChecked">
      <UContainer>
        <div class="hp-duo">
          <div>
            <span class="mk-kicker mb-4">Pricing</span>
            <h2 class="mk-h2 hp-h2s text-highlighted">A fixed monthly fee, never a percentage</h2>
            <p class="hp-body mt-5">
              Two Minute Billing Cloud is free while you bill less than {{ freeBand }} a month.
              Start the paid plan when you need it. Your billing range sets your fixed monthly fee,
              from {{ steps.step0 }} to {{ steps.top }} a month. You get every feature. We never
              take a share of your revenue.
            </p>
            <div
              v-if="planRows.length"
              class="hp-table-wrap hp-plans mt-5"
              role="region"
              aria-label="Plan prices"
              tabindex="0"
            >
              <table :data-checked="catChecked" data-source="/api/plans" class="hp-table">
                <caption class="hp-table-cap">
                  Monthly price by billing volume
                </caption>
                <thead>
                  <tr>
                    <th scope="col" class="mk-label">You bill</th>
                    <th scope="col" class="mk-label">Price</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="r in planRows" :key="r.bills">
                    <th scope="row">{{ r.bills }}</th>
                    <td>{{ r.price }}</td>
                  </tr>
                </tbody>
              </table>
              <p class="hp-src">
                From our plan catalog, checked
                <time :datetime="catChecked">{{ catCheckedText }}</time
                >. <MkLink to="/pricing">See prices in your currency</MkLink>.
              </p>
              <p class="hp-src">
                Bill over {{ steps.topBand }} a month? The price stays {{ steps.top }}. We offer an
                agreement.
              </p>
            </div>
          </div>
          <div id="migration">
            <span class="mk-kicker mb-4">Migration</span>
            <h2 class="mk-h2 hp-h2s text-highlighted">
              Move your subscriptions without billing anyone twice
            </h2>
            <p class="hp-body mt-5">
              The importer brings your plans, coupons, customers with their saved cards, and
              subscriptions, and keeps their ids. Each subscription renews from the end of its
              current term, so nobody pays again for a period they already paid for. A reconcile
              check then lists every difference from the old system, down to the cent.
            </p>
            <div class="hp-two mt-8">
              <div class="hp-ruled pt-6">
                <h3 class="mk-h3 text-highlighted">On our Cloud</h3>
                <p class="mt-1.5 text-[0.9375rem] leading-relaxed text-muted">
                  We move you, free: plans, customers, saved cards and subscriptions, with invoice
                  history, coupons and add-ons.
                </p>
              </div>
              <div class="hp-ruled pt-6">
                <h3 class="mk-h3 text-highlighted">Self-hosted</h3>
                <p class="mt-1.5 text-[0.9375rem] leading-relaxed text-muted">
                  The importer is open source. Export your data to one JSON file and run it, or
                  upload CSV files in the dashboard.
                  <MkLink to="/help/developers/recipes/import-from-a-json-file"
                    >Read the import guide</MkLink
                  >.
                </p>
              </div>
            </div>
            <UButton :to="DEMO_CTA.to" color="neutral" variant="ghost" class="mt-4 -ml-2.5">{{
              DEMO_CTA.label
            }}</UButton>
          </div>
        </div>
        <div
          class="hp-table-wrap mt-10"
          role="region"
          aria-label="Two ways billing software is priced"
          tabindex="0"
        >
          <table :data-checked="checked" data-source="/pricing" class="hp-table">
            <caption class="hp-table-cap">
              Two ways billing software is priced
            </caption>
            <thead>
              <tr>
                <th scope="col" class="mk-label">Fee model</th>
                <th scope="col" class="mk-label">As your revenue grows</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">A percentage of billing volume</th>
                <td>Your cost grows with every sale you bill</td>
              </tr>
              <tr>
                <th scope="row">A fixed monthly fee</th>
                <td>You pay more only when you enter a higher billing range</td>
              </tr>
            </tbody>
          </table>
        </div>
      </UContainer>
    </MkFold>

    <!-- 4. AI billing: the statement and its three points, then two example cards -->
    <MkFold id="ai-billing" name="ai-billing" surface="tint" job="show">
      <UContainer>
        <div class="hp-pair">
          <div class="hp-pair-text">
            <span class="mk-kicker mb-4">AI billing</span>
            <h2 class="mk-h2 text-highlighted">
              AI billing that keeps your margin when model prices change
            </h2>
            <p class="hp-body mt-5 max-w-[30rem]">
              Price each model from its list price plus your markup. Sell prepaid credits, check
              them before each call, and
              <MkLink to="/product/reporting">see what each customer earns you</MkLink> after model
              cost.
            </p>
            <ul class="hp-points mt-6">
              <li v-for="p in aiPoints" :key="p.title">
                <h3 class="text-base font-medium text-highlighted">{{ p.title }}</h3>
                <p class="mt-0.5 text-[0.9375rem] leading-relaxed text-muted">{{ p.body }}</p>
              </li>
            </ul>
            <UButton to="/solutions/ai-billing" size="xl" class="hp-btn mt-8">
              How AI billing works
            </UButton>
          </div>
          <figure
            class="hp-aifig"
            aria-label="Example: the model's list price drops from $3.00 to $2.50 per 1M tokens, and your price follows from $3.60 to $3.00 at a 20% markup. A margin card shows $18,420 revenue, $15,350 model cost and $3,070 margin, about 17%."
          >
            <span class="hp-eg" aria-hidden="true">Example</span>
            <div class="hp-card" aria-hidden="true">
              <div class="hp-card-top">
                <div>
                  <span class="hp-card-who">small-v1 · input tokens · per 1M</span>
                  <b class="hp-card-title">The list price changes</b>
                </div>
                <span class="hp-chip">Markup 20%</span>
              </div>
              <div class="hp-chg">
                <span /><span class="mk-label">Before</span><span class="mk-label">After</span>
                <span>Model list price</span><span>$3.00</span><span>$2.50</span>
                <span>Your price</span><b>$3.60</b><b>$3.00</b>
              </div>
              <p class="hp-card-note">Your price follows the list price. The 20% markup stays.</p>
            </div>
            <div class="hp-card" aria-hidden="true">
              <div class="hp-card-top">
                <div>
                  <span class="hp-card-who">Usage margin · one month</span>
                  <b class="hp-card-title">Margin per customer</b>
                </div>
                <span class="hp-chip hp-chip-ok">About 17%</span>
              </div>
              <div class="hp-card-rows">
                <div class="hp-r"><span>Revenue</span><span>$18,420</span></div>
                <div class="hp-r"><span>Model cost at list price</span><span>$15,350</span></div>
                <div class="hp-r hp-r-tot"><span>Margin</span><b>$3,070</b></div>
              </div>
            </div>
          </figure>
        </div>
      </UContainer>
    </MkFold>

    <!-- 5. Who it is for, beside what it does; the assistant row under both -->
    <MkFold
      id="solutions"
      name="solutions"
      surface="plain"
      job="compare"
      :data-checked="checked"
      data-source="/solutions"
    >
      <UContainer>
        <div class="hp-duo">
          <div>
            <h2 class="mk-h2 hp-h2s text-highlighted">
              Subscription billing for SaaS, usage&#8209;based, AI and ecommerce businesses
            </h2>
            <ul class="hp-sol-list mt-6">
              <li v-for="x in solutions" :key="x.to">
                <NuxtLink :to="x.to" class="hp-life-link">
                  <h3 class="hp-life-title">
                    {{ x.title }}<UIcon name="i-lucide-arrow-right" class="size-4 text-primary" />
                  </h3>
                  <p class="mt-1 text-[0.9375rem] leading-relaxed text-muted">{{ x.body }}</p>
                </NuxtLink>
              </li>
            </ul>
            <p class="hp-note mt-5">
              Not the right fit if you want a merchant of record: a company that sells to your
              customers and files sales tax and VAT for you.
            </p>
          </div>
          <div id="product">
            <h2 class="mk-h2 hp-h2s text-highlighted">
              Subscription management software, from sign-up to paid invoice.
              <span class="mk-tone">Each step on one record.</span>
            </h2>
            <UButton
              to="/product"
              color="neutral"
              variant="outline"
              size="lg"
              class="mt-5 bg-default"
            >
              Explore all features
            </UButton>
            <ul class="hp-life hp-life-2 hp-shelf mt-7">
              <li v-for="l in lifecycle" :key="l.to">
                <NuxtLink :to="l.to" class="hp-life-link">
                  <h3 class="hp-life-title">
                    {{ l.title }}<UIcon name="i-lucide-arrow-right" class="size-4 text-primary" />
                  </h3>
                  <p class="mt-1 text-[0.9375rem] leading-relaxed text-muted">{{ l.body }}</p>
                </NuxtLink>
              </li>
            </ul>
          </div>
        </div>
        <NuxtLink to="/product/ai-assistant" class="hp-life-ai mt-8">
          <span class="mk-kicker">AI assistant</span>
          <span class="min-w-0 text-[0.9375rem] leading-relaxed text-muted">
            Billy answers from your billing data, checks every figure, and changes nothing until you
            select Confirm.
          </span>
          <span class="hp-row-link"
            >How Billy works<UIcon name="i-lucide-arrow-right" class="size-4"
          /></span>
        </NuxtLink>
      </UContainer>
    </MkFold>

    <!-- 6. Setup in three steps -->
    <MkFold id="how" name="how" surface="tint" job="show">
      <UContainer>
        <div class="hp-how">
          <div>
            <h2 class="mk-h2 hp-h2s text-highlighted">
              Connect your own payment gateway, add your plans, then send the first invoice
            </h2>
            <div class="hp-how-act mt-6">
              <div class="flex flex-wrap items-center gap-6">
                <MkCtaButton place="how" />
                <ULink
                  to="/help/getting-started"
                  class="inline-flex items-center gap-2 text-[0.9375rem] font-medium text-primary"
                >
                  Read the getting-started guide<UIcon name="i-lucide-arrow-right" class="size-4" />
                </ULink>
              </div>
              <p class="mk-cta-reason">{{ reason }}</p>
            </div>
          </div>
          <ol class="hp-steps">
            <li v-for="h in how" :key="h.n">
              <span class="hp-step-n" data-md="skip">{{ h.n }}</span>
              <div>
                <h3 class="mk-h3 text-highlighted">{{ h.title }}</h3>
                <p class="text-[0.9375rem] leading-relaxed text-muted">{{ h.body }}</p>
              </div>
            </li>
          </ol>
        </div>
      </UContainer>
    </MkFold>

    <!-- 7. Developers and open source: the one dark band -->
    <MkFold id="developers" name="developers" surface="dark" job="prove" class="hp-dev">
      <UContainer class="relative">
        <div class="hp-dev-top">
          <div class="hp-dev-intro min-w-0">
            <span class="mk-kicker hp-dev-label">Developers</span>
            <h2 class="mk-h2 mt-4 text-white">
              A subscription billing API for every action in the dashboard
            </h2>
            <p class="mt-4 text-[1.0625rem] leading-relaxed text-[#a7b4c9]">
              The engine is
              <MkLink to="/open-source" class="hp-dev-link">open source under the AGPL-3.0</MkLink>,
              with every feature. Run it on your own servers, or use our Cloud.
            </p>
            <div class="mt-5 flex flex-wrap gap-x-6 gap-y-2">
              <ULink
                v-if="repo"
                :to="repo"
                target="_blank"
                class="inline-flex items-center gap-2 font-medium text-[#9393f3] hover:text-white"
              >
                <UIcon name="i-simple-icons-github" class="size-4" />View the source on GitHub
              </ULink>
              <ULink to="/integrations" class="font-medium text-[#9393f3] hover:text-white"
                >Billing integrations</ULink
              >
            </div>
            <ul class="hp-specs mt-7">
              <li v-for="d in devSpecs" :key="d.k">
                <span class="mk-label hp-dev-label">{{ d.k }}</span
                ><span>{{ d.v }}</span>
              </li>
            </ul>
            <div class="mt-7 flex flex-wrap gap-3">
              <UButton
                to="/help/developers/getting-started/quickstart"
                size="xl"
                class="h-12 px-5.5"
              >
                Quickstart
              </UButton>
              <UButton
                to="/help/developers/api-reference"
                size="xl"
                color="neutral"
                variant="ghost"
                class="mk-band-btn h-12 px-5.5"
              >
                API reference
              </UButton>
            </div>
          </div>
          <div class="hp-composite">
            <div class="hp-composite-shot">
              <UColorModeImage
                light="/product/invoice-detail-2026-11-11-light.webp"
                dark="/product/invoice-detail-2026-11-11-dark.webp"
                alt="An invoice in the dashboard, with its lines, tax and payments"
                :width="1920"
                :height="1080"
                :modifiers="modifiers"
                loading="lazy"
                class="hp-composite-img"
              />
            </div>
            <div class="hp-json">
              <div class="hp-json-bar">
                <span class="mk-label hp-dev-label">API response</span>
              </div>
              <pre
                class="mk-code hp-json-code"
              ><span class="m">GET</span> /v1/businesses/biz_4HQ8TZ2WM6KP01/invoices/inv_7Q2M9KD4XR01

{
  <span class="k">"object"</span>: <span class="s">"invoice"</span>,
  <span class="k">"number"</span>: <span class="s">"INV-10559"</span>,
  <span class="k">"status"</span>: <span class="s">"paid"</span>,
  <span class="k">"currency"</span>: <span class="s">"USD"</span>,
  <span class="k">"total_minor"</span>: 76582,
  <span class="k">"amount_due_minor"</span>: 0,
  …
}</pre>
            </div>
          </div>
        </div>
      </UContainer>
    </MkFold>

    <!-- 8. FAQ: the numbered box at full width, then the ask card -->
    <UContainer class="pt-10"><MkByline /></UContainer>
    <MkFaq
      id="faq"
      box
      wide
      :items="faq"
      title="Questions about subscription billing"
      data-fold="faq"
      data-surface="tint"
      data-job="answer"
    />

    <!-- 9. Call to action -->
    <MkHomeCta data-fold="close" data-surface="plain" data-job="act" />

    <!-- The kit: sticky bar, call dialog, exit offer, link previews. -->
    <MkKit
      title="Start billing on your own gateway"
      :reason="reason"
      :points="points"
      :topics="topics"
    />
  </div>
</template>

<style scoped src="../assets/css/pages/index.css"></style>
