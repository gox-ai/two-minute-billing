<script setup lang="ts">
/**
 * Product: subscription analytics: MRR and its movements, churn, NRR and GRR, cohorts,
 * receivables, drill-through, the analytics API and exports. Brief: tmbilling-growth
 * deliverables/product-reporting (approved J0360). Figures in pictures are labelled examples.
 */
import MkCta from "~/components/marketing/MkCta.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkIllustration from "~/components/marketing/MkIllustration.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkProductHero from "~/components/marketing/MkProductHero.vue";
import MkProductMove from "~/components/marketing/MkProductMove.vue";
import MkProductMrr from "~/components/marketing/MkProductMrr.vue";
import MkProductPoints from "~/components/marketing/MkProductPoints.vue";
import MkProductRow from "~/components/marketing/MkProductRow.vue";
import MkProductShelf from "~/components/marketing/MkProductShelf.vue";
import MkProductSteps from "~/components/marketing/MkProductSteps.vue";
import MkProductWhy from "~/components/marketing/MkProductWhy.vue";
import MkProse from "~/components/marketing/MkProse.vue";
import MkShot from "~/components/marketing/MkShot.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

const freeBand = await useFreeBand();
const offers = await useCatalogOffers();
const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);

const metrics = [
  {
    icon: "i-lucide-trending-up",
    title: "MRR and ARR",
    body: "Committed recurring revenue, per currency, kept apart from usage and one-off charges.",
  },
  {
    icon: "i-lucide-users",
    title: "Subscribers and ARPU",
    body: "Active, paying and in trial, with ARPU across active subscribers.",
  },
  {
    icon: "i-lucide-user-minus",
    title: "Churn",
    body: "Logo churn by count, and MRR lost to cancellation.",
  },
  {
    icon: "i-lucide-percent",
    title: "NRR and GRR",
    body: "Net and gross revenue retention, from the same movements as MRR.",
  },
  {
    icon: "i-lucide-grid-3x3",
    title: "Cohorts",
    body: "MRR and subscription retention by the month customers joined.",
  },
  {
    icon: "i-lucide-circle-dollar-sign",
    title: "Receivables",
    body: "What is owed, what is past due, and the cash you can expect.",
  },
  {
    icon: "i-lucide-message-square-x",
    title: "Cancellations",
    body: "MRR lost, why paying customers left, how long they stayed.",
  },
  {
    icon: "i-lucide-pause",
    title: "Paused MRR",
    body: "Subscriptions on pause, reported apart from churn.",
  },
];

const defs = [
  { title: "Yearly plans", body: "Count one twelfth of their price each month." },
  { title: "Discounts", body: "Come off MRR, as they come off the invoice." },
  { title: "Trials", body: "Count zero until the subscription starts to pay." },
  {
    title: "Usage and one-off charges",
    body: "Stay out of MRR. Invoices show the total collected.",
  },
  { title: "A pause", body: "Is reported apart from churn, as paused MRR." },
];

const movements = [
  {
    icon: "i-lucide-building-2",
    title: "Every business side by side",
    body: "The organization view puts each business's MRR, customers and cash next to the others.",
  },
  {
    icon: "i-lucide-coins",
    title: "Per currency, never mixed",
    body: "Each currency is reported on its own. Set reporting exchange rates for one roll-up figure.",
  },
  {
    icon: "i-lucide-layers",
    title: "By plan",
    body: "Each movement records the plan it happened on, so you see which plans grow and which lose.",
  },
];

const trace = [
  {
    title: "Drill through",
    body: "Figures on the metrics screens link to the subscriptions, invoices and payments behind them.",
  },
  {
    title: "Analytics API",
    body: "Ask for a measure over a window, cut by plan, country, currency or business.",
  },
  {
    title: "Export the rows",
    body: "Export the rows behind a figure for your own spreadsheet or warehouse.",
  },
];

const why = [
  {
    term: "Five MRR movements",
    body: "New, expansion, reactivation, contraction and churn, so you see why MRR moved, not only that it did.",
  },
  {
    term: "From a figure to its rows",
    body: "When a number looks wrong, open the records behind it instead of rebuilding it in a spreadsheet.",
  },
  {
    term: "Currencies kept apart",
    body: "Rupees and dollars are never summed by accident. A roll-up uses the exchange rates you set.",
  },
];

const steps = [
  {
    icon: "i-lucide-book-lock",
    title: "Money is recorded",
    body: "Each invoice, payment, refund and credit note goes on the ledger as it happens.",
  },
  {
    icon: "i-lucide-ruler",
    title: "Measures are defined once",
    body: "MRR, churn and the rest are calculated the same way on every screen and in the API.",
  },
  {
    icon: "i-lucide-chart-line",
    title: "Reports per currency",
    body: "Trends, movements, cohorts and receivables, per business and per currency.",
  },
  {
    icon: "i-lucide-mouse-pointer-click",
    title: "Open the rows",
    body: "Select a figure to read the records, or pull it through the API or an export.",
  },
];

const faq = [
  {
    label: "What counts as MRR?",
    content:
      "Committed recurring revenue: the plans and add-ons customers have agreed to pay each month, per currency, after discounts. A yearly plan counts as one twelfth of its price each month.",
  },
  {
    label: "Why is usage not in MRR?",
    content:
      "MRR is what customers are committed to pay each month. Usage and one-off charges are real revenue, but counting them would make MRR move with consumption. Invoices and transactions show the total collected.",
  },
  {
    label: "How is churn measured?",
    content:
      "Logo churn counts the customers who left. MRR churn is the recurring revenue lost to cancellation. A paused subscription is reported apart from churn.",
  },
  {
    label: "Is there NRR?",
    content:
      "Yes. Net revenue retention and gross revenue retention are in the report catalog, worked out from the same five MRR movements as the MRR trend.",
  },
  {
    label: "How are several currencies shown?",
    content:
      "Per currency, never added together. For one roll-up figure, set reporting exchange rates. They change reports only, never what a customer is charged.",
  },
  {
    label: "Can Billy answer metric questions?",
    content:
      "Yes. Ask the AI assistant about MRR, churn or a customer's invoices in plain words, and it answers from the same figures as the reports, with links to the records.",
    link: { text: "AI assistant", to: "/product/ai-assistant" },
  },
  {
    label: "Can I get the data out?",
    content:
      "Yes. Export the rows behind a figure, or read any measure through the analytics API, with its unit, currency and window stated on every answer.",
  },
];

useMarketingSeo({
  title: "Subscription analytics: MRR and churn",
  crumb: "Reporting",
  parents: [{ name: "Product", path: "/product" }],
  description:
    "Subscription analytics: MRR and its five movements, ARR, churn, NRR, cohorts and receivables per currency. Select a figure to see the records behind it.",
  og: {
    headline: "Subscription analytics",
    title: "MRR and churn your finance team can trace to the row",
    description: "MRR, churn, cohorts and receivables.",
  },
  faq,
  offers,
});

const points = [
  "Every feature is available in live mode, even when you pay nothing.",
  "Your own payment gateway account, so the money goes straight to you",
  "Your monthly price varies by billing range. We never take a share of revenue.",
];
const topics = {
  why: "why these numbers hold up",
  metrics: "the SaaS metrics",
  definition: "how MRR is defined",
  movements: "MRR movements",
  trace: "tracing a figure",
  moving: "bringing your history",
  how: "from ledger to report",
  faq: "the reporting questions",
};
</script>

<template>
  <div>
    <!-- 1. Hero -->
    <MkProductHero
      h1="Subscription analytics: MRR and churn your finance team can trace to the row"
      lede="Two Minute Billing is subscription analytics built on your billing records. It reports MRR and its five movements, ARR, churn, NRR, cohorts and receivables, per currency and per business. Select any figure to read the invoices, payments and credit notes behind it, or [read your numbers](/help/guides/read-your-numbers) in the guide."
      :reason="reason"
    >
      <template #proof>
        <ul class="rp-moves" aria-label="The five MRR movements">
          <li data-m="new">New</li>
          <li data-m="exp">Expansion</li>
          <li data-m="react">Reactivation</li>
          <li data-m="contr">Contraction</li>
          <li data-m="churn">Churn</li>
        </ul>
      </template>
      <MkIllustration
        name="IllReportingHero"
        :width="600"
        :height="460"
        alt="Example: a month's MRR split into its five movements, with the new MRR opened to the subscriptions behind it."
        eager
      />
    </MkProductHero>

    <!-- 2. Why it matters -->
    <MkProductWhy
      title="Five MRR movements, figures you can open, and each currency kept apart"
      text="Board decks, budgets and pricing calls all start from MRR and churn. When the number and the invoices disagree, the meeting is about the number, so every figure here comes from [the same invoices](/product/invoicing) your customers receive."
      :items="why"
    />

    <!-- 3. SaaS metrics -->
    <MkProductRow
      :shot="{
        src: '/product/business-home-2026-11-11',
        alt: 'The business home screen: MRR, paying customers, churn and the MRR trend',
        scale: 1.45,
      }"
      name="metrics"
      surface="plain"
      job="show"
      kicker="SaaS metrics"
      title="SaaS metrics: MRR, ARR, churn, retention, cohorts and receivables"
      text="Defined once, calculated the same way on every screen and in the API. Our guide to [net revenue retention](/blog/net-revenue-retention) explains NRR and GRR from the start."
    >
      <template #below>
        <MkProductPoints :items="metrics" wide class="mt-0!" />
      </template>
    </MkProductRow>

    <!-- 4. How MRR is defined: the page's own tool -->
    <MkFold id="definition" name="definition" surface="tint" job="answer">
      <UContainer class="rp-split">
        <div>
          <p class="mk-kicker mb-3">Definitions</p>
          <h2 class="mk-h2 text-highlighted">How MRR is defined, and what stays out</h2>
          <p class="rp-p">
            <MkProse
              text="Change the example to see how one subscription counts. The same rules apply on every screen and in the API, and [monthly recurring revenue](/blog/monthly-recurring-revenue) on our blog explains the calculation step by step."
            />
          </p>
          <MkProductPoints :items="defs" as="terms" one />
        </div>
        <MkProductMrr />
      </UContainer>
    </MkFold>

    <!-- 5. MRR movements -->
    <MkProductRow
      name="movements"
      surface="plain"
      job="show"
      flip
      kicker="MRR movements"
      title="MRR, and every movement behind it"
      text="The trend for any window, split into new, expansion, reactivation, contraction and churn. Seats and add-ons show up as expansion, as in [billing for SaaS](/solutions/saas)."
    >
      <MkProductPoints :items="movements" one />
      <template #visual>
        <MkShot
          src="/product/fragments/mrr-chart-2026-11-11"
          alt="The MRR trend over 30 days, with the change against the previous period"
          :width="1344"
          :height="1247"
        />
      </template>
    </MkProductRow>

    <!-- 6. Traceable -->
    <MkProductRow
      name="trace"
      surface="tint"
      job="prove"
      kicker="Traceable"
      title="From a figure to the records behind it"
      text="When a number looks wrong, select it and read the invoices, payments and credit notes behind it. The same measures come through the [analytics API](/help/developers/concepts/analytics), and the rows through [a CSV export](/help/guides/export-your-data)."
    >
      <MkProductPoints :items="trace" as="terms" one />
      <template #visual>
        <MkIllustration
          name="IllLedger"
          :width="600"
          :height="420"
          alt="Example: the records behind a balance, two invoices, a payment and a credit note, leave the amount owed."
        />
      </template>
    </MkProductRow>

    <!-- 7. Bring your history -->
    <MkProductMove
      title="Bring your history, so reports start from your past"
      what="your subscriptions, invoices and payments"
      lead="Reports read the records, so imported history counts like any other: your MRR trend, churn and cohorts start from your real past, not from the day you switched."
    />

    <!-- 8. How it works -->
    <MkProductSteps
      title="From a ledger record to a report in each currency"
      text="Every figure starts as a record on [the append-only ledger](/security), so a report and the records always agree."
      :steps="steps"
    />

    <!-- 9. FAQ -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="Subscription analytics questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 10. Close -->
    <MkCta
      place="close"
      title="See your own numbers"
      accent="numbers"
      description="Connect your gateway and bring your subscriptions over. MRR, churn, retention and cohorts fill in from your own records, per currency and per business."
      shot="/product/business-home-2026-11-11"
      :zoom="1.6"
      data-fold="close"
      data-surface="tint"
      data-job="act"
    />

    <MkProductShelf />

    <MkKit
      title="Start billing on your own gateway"
      :reason="reason"
      :points="points"
      :topics="topics"
    />
  </div>
</template>

<style scoped>
.rp-moves {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
  margin-top: 1.5rem;
}
.rp-moves li {
  display: inline-flex;
  align-items: center;
  gap: 0.4375rem;
  font-size: 0.9375rem;
  font-weight: 500;
  color: var(--ui-text-toned);
}
.rp-moves li::before {
  content: "";
  width: 0.625rem;
  height: 0.625rem;
  border-radius: 999px;
  background: var(--ui-success);
}
.rp-moves li[data-m="exp"]::before {
  background: color-mix(in oklab, var(--ui-success) 55%, var(--ui-bg));
}
.rp-moves li[data-m="react"]::before {
  background: var(--ui-info);
}
.rp-moves li[data-m="contr"]::before {
  background: var(--ui-warning);
}
.rp-moves li[data-m="churn"]::before {
  background: var(--ui-error);
}
.rp-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.65;
  color: var(--ui-text-muted);
}
.rp-split {
  display: grid;
  gap: 2.5rem;
}
@media (min-width: 1024px) {
  .rp-split {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 4rem;
    align-items: start;
  }
}
</style>
