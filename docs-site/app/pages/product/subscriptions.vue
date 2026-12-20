<script setup lang="ts">
/**
 * Product: catalog, subscription lifecycle, proration, discounts, credits and entitlements.
 * Brief: tmbilling-growth deliverables/product-subscriptions (approved J0360). Example figures are
 * labelled as examples; our own prices come from the catalogue only.
 */
import MkCta from "~/components/marketing/MkCta.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkIllustration from "~/components/marketing/MkIllustration.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkLoop from "~/components/marketing/MkLoop.vue";
import MkProductHero from "~/components/marketing/MkProductHero.vue";
import MkProductMove from "~/components/marketing/MkProductMove.vue";
import MkProductPoints from "~/components/marketing/MkProductPoints.vue";
import MkProductProration from "~/components/marketing/MkProductProration.vue";
import MkProductRow from "~/components/marketing/MkProductRow.vue";
import MkProductShelf from "~/components/marketing/MkProductShelf.vue";
import MkProductSteps from "~/components/marketing/MkProductSteps.vue";
import MkProductTrust from "~/components/marketing/MkProductTrust.vue";
import MkProductWhy from "~/components/marketing/MkProductWhy.vue";
import MkProse from "~/components/marketing/MkProse.vue";
import MkShot from "~/components/marketing/MkShot.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

const freeBand = await useFreeBand();
const offers = await useCatalogOffers();
const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);

const models = [
  { title: "Flat", body: "The same amount every period." },
  { title: "Per unit", body: "Amount times quantity, for seats and users." },
  { title: "Tiered", body: "Each tier's units at that tier's rate." },
  { title: "Volume", body: "The whole quantity at the rate of its tier." },
  { title: "Stairstep", body: "A flat amount per band of units." },
  { title: "Package", body: "Blocks of units, such as a pack of credits." },
  { title: "Usage", body: "What was consumed, billed after the period." },
  { title: "Percentage", body: "A share of a value you report." },
  { title: "Graduated percentage", body: "A percent up to a bound, a lower one above it." },
];

const lifecycle = [
  {
    icon: "i-lucide-hourglass",
    title: "Trials",
    body: "Nothing is charged until the trial ends. Then the subscription bills on its normal schedule.",
  },
  {
    icon: "i-lucide-arrow-up-down",
    title: "Upgrades and downgrades",
    body: "Unused time is credited and the new item is charged for the rest of the period.",
  },
  {
    icon: "i-lucide-calendar-clock",
    title: "Scheduled changes",
    body: "Put a downgrade at the end of the term. It shows on the subscription until it happens.",
  },
  {
    icon: "i-lucide-pause",
    title: "Pause and resume",
    body: "Resume inside the paid term and nothing new is charged. Resume after it and a new term starts.",
  },
  {
    icon: "i-lucide-circle-x",
    title: "Cancel and reactivate",
    body: "Cancel now or at the end of the term, with a reason. Clear a cancellation you scheduled.",
  },
  {
    icon: "i-lucide-receipt",
    title: "One-off charges",
    body: "Add a setup fee or an extra and invoice it now, or add it to the next renewal.",
  },
];

const extras = [
  {
    title: "Coupons",
    body: "Percentage or fixed, once, forever or for a number of periods. Several can stack on one subscription.",
  },
  {
    title: "Single-use codes",
    body: "A set of codes for a campaign. Each code redeems once; voiding the invoice gives it back.",
  },
  {
    title: "Account credit",
    body: "Money left over from a downgrade comes off the next invoice before the card is charged.",
  },
  {
    title: "Entitlements",
    body: "Features and limits per plan, overridden for one subscription and checked from your app.",
  },
];

const why = [
  {
    term: "Nine pricing models",
    body: "Flat, per unit, tiered, volume, stairstep, package, usage, percentage and graduated percentage, on one catalog.",
  },
  {
    term: "One renewal date per subscription",
    body: "A plan, its add-ons and a metered line renew together, on one invoice.",
  },
  {
    term: "Every change priced first",
    body: "Upgrades, downgrades and mid-period changes show their proration and tax before you confirm.",
  },
];

const steps = [
  {
    icon: "i-lucide-hourglass",
    title: "Trial",
    body: "Nothing is charged until the trial ends. A reminder goes out before it does.",
  },
  {
    icon: "i-lucide-repeat",
    title: "Renew",
    body: "Each period, the invoice is raised and collected on the renewal date.",
  },
  {
    icon: "i-lucide-arrow-up-down",
    title: "Change",
    body: "Upgrade now with proration, or schedule a downgrade for the end of the term.",
  },
  {
    icon: "i-lucide-pause",
    title: "Pause or cancel",
    body: "Pause and resume later, or cancel now or at the term end, with a reason.",
  },
];

const faq = [
  {
    label: "How does proration work on an upgrade?",
    content:
      "Unused time on the old item is credited, and the new item is charged for the rest of the period. The renewal date stays put. You see the amounts, with tax, before you confirm.",
  },
  {
    label: "Does it support free trials, and when is the card charged?",
    content:
      "Yes. Nothing is charged during the trial. The first charge is on the day the trial ends, and the customer gets a reminder before it does.",
  },
  {
    label: "Can customers change plan themselves?",
    content:
      "Yes, if you allow it. Plan changes, pauses and cancellations are each a switch you set for the customer portal, so you decide what customers can do on their own.",
    link: { text: "customer portal", to: "/product/checkout-portal" },
  },
  {
    label: "Can one subscription hold several items?",
    content: "Yes. A plan, two add-ons and a metered line share one renewal date and one invoice.",
  },
  {
    label: "What happens to existing customers when I change a price?",
    content:
      "Existing customers keep their price, because editing a price affects new subscriptions only. To move existing customers, create the new price and change their subscriptions onto it, with the notice you owe them.",
  },
  {
    label: "Does a downgrade refund the card?",
    content:
      "No. The difference becomes credit on the customer's account and comes off their next invoice. To put money back on the card, issue a refund from a credit note.",
  },
  {
    label: "Can I sell the same plan in several currencies?",
    content:
      "Yes. Add a price per currency to the same product. Each customer is billed in their own currency, so a subscription never mixes two.",
  },
];

useMarketingSeo({
  title: "Subscription management software",
  crumb: "Subscriptions",
  parents: [{ name: "Product", path: "/product" }],
  description:
    "Subscription management software for plans, add-ons, trials, upgrades and pauses in every currency, with proration and tax shown before you confirm.",
  og: {
    headline: "Subscription management",
    title: "Subscription management software, every change priced first",
    description: "Trials, proration, pauses and scheduled changes.",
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
  why: "why pricing every change matters",
  models: "pricing models",
  lifecycle: "upgrades, downgrades and pauses",
  example: "how proration works",
  discounts: "coupons, credit and entitlements",
  how: "the subscription lifecycle",
  moving: "moving your subscriptions over",
  faq: "the subscription questions",
};
</script>

<template>
  <div>
    <!-- 1. Hero -->
    <MkProductHero
      h1="Subscription management software that prices every change before you confirm"
      lede="Two Minute Billing is subscription management software for plans, add-ons, free trials, upgrades, downgrades, pauses and scheduled changes, in every currency you sell in. Proration is worked out and shown with tax before anything is charged, and [every plan](/pricing) includes it."
      :reason="reason"
    >
      <template #proof>
        <ul class="mk-ticks sub-ticks" aria-label="On every subscription">
          <li>Nine pricing models on one catalog</li>
          <li>One renewal date for the plan and its add-ons</li>
          <li>Proration and tax shown before you confirm</li>
        </ul>
      </template>
      <MkIllustration
        name="IllSubscriptionsHero"
        :width="600"
        :height="460"
        alt="Example: a change from Team to Business, priced with the unused-time credit and the amount due today before you confirm."
        eager
      />
    </MkProductHero>

    <!-- 2. Why it matters -->
    <MkProductWhy
      title="Change plans in the dashboard, with the price shown first"
      text="Every new plan, discount or mid-month upgrade is revenue. When the billing system cannot price it, the deal waits or the invoice goes out wrong. Two Minute Billing prices each change, with its [sales tax, VAT or GST](/product/tax), before you confirm it."
      :items="why"
    />

    <!-- 3. Pricing models -->
    <MkProductRow
      name="models"
      surface="plain"
      job="show"
      kicker="Pricing models"
      title="Nine pricing models, one catalog"
      text="One product can carry many prices: Pro monthly and yearly, in USD and EUR, is one product with four. Archive what you stop selling; old invoices still point at it. [Build your catalog](/help/getting-started/build-your-catalogue) in the dashboard or through the API."
    >
      <template #visual>
        <MkLoop
          name="create-subscription"
          label="Creating a subscription: select a customer and a plan, and the first invoice preview fills in"
          :width="1280"
          :height="720"
        />
      </template>
      <template #below>
        <ul class="sub-models">
          <li v-for="m in models" :key="m.title">
            <b>{{ m.title }}</b>
            <span>{{ m.body }}</span>
          </li>
        </ul>
        <p class="sub-more">
          <MkProse
            text="Selling seats? Read [seats and add-ons for SaaS](/solutions/saas). Metering what customers use? Read [usage-based billing](/solutions/usage)."
          />
        </p>
      </template>
    </MkProductRow>

    <!-- 4. Lifecycle -->
    <MkProductRow
      :shot="{
        src: '/product/subscription-detail-2026-11-11',
        alt: 'A subscription in the dashboard: its plan and add-on, MRR, the next billing date and the payment method',
        scale: 1.45,
      }"
      name="lifecycle"
      surface="tint"
      job="show"
      flip
      kicker="Lifecycle"
      title="Upgrades, downgrades and pauses, with proration calculated"
      text="Each action asks what should happen to open invoices, unbilled charges and credit, and records a reason your churn reports can use. The [customers and subscriptions guide](/help/guides/customers-and-subscriptions) walks through each one."
    >
      <MkProductPoints :items="lifecycle" />
    </MkProductRow>

    <!-- 5. Worked example: the page's own tool -->
    <MkFold id="example" name="example" surface="plain" job="answer">
      <UContainer class="sub-example">
        <div>
          <p class="mk-kicker mb-3">Worked example</p>
          <h2 class="mk-h2 text-highlighted">What an upgrade or a downgrade costs on the day</h2>
          <p class="sub-p">
            <MkProse
              text="Select the direction and the day of the change. The example uses two plans at $60 and $150 a month. On an upgrade the difference is due today. On a downgrade it becomes account credit for the next invoice. The [plan changes recipe](/help/developers/recipes/plan-changes) shows the same estimate through the API. For the arithmetic, read the [prorated billing guide](/guides/prorated-billing)."
            />
          </p>
          <p class="sub-p">
            In the dashboard the estimate adds the tax for the customer's address and shows any
            coupons and credit, so the figure you confirm is the figure on the invoice.
          </p>
        </div>
        <MkProductProration />
      </UContainer>
    </MkFold>

    <!-- 6. Discounts and access -->
    <MkProductRow
      name="discounts"
      surface="tint"
      job="show"
      kicker="Discounts and access"
      title="Coupons, credit and entitlements on the subscription"
      text="The commercial details that usually live in a spreadsheet live on the subscription instead. The [coupons recipe](/help/developers/recipes/coupons) covers codes, stacking and limits, and [credits for AI products](/solutions/ai-billing) work the same way."
    >
      <MkProductPoints :items="extras" as="terms" />
      <template #visual>
        <MkShot
          src="/product/fragments/subscription-items-2026-11-11"
          alt="A subscription with a plan and an Extra Seats add-on, and the tax on the next renewal"
          :width="1339"
          :height="1134"
        />
      </template>
    </MkProductRow>

    <!-- 7. How it works -->
    <MkProductSteps
      title="The subscription lifecycle, end to end"
      text="Each renewal is [raised as an invoice](/product/invoicing) with its tax, then charged to the saved card. When a charge fails, [payment retries](/product/recovery) take over."
      :steps="steps"
    />

    <!-- 8. Moving over -->
    <MkProductMove
      what="your plans, customers and subscriptions"
      lead="Bring every subscription with its current term, items, coupons and trial, so each customer renews on the day they expect. Saved cards stay at your gateway, so renewals charge them as before."
    />

    <!-- 9. Trust -->
    <MkProductTrust
      lead="Every plan change, credit and refund is a ledger entry with a reason, so a subscription's history reads in order. [How we keep billing safe](/security) has the detail."
    />

    <!-- 10. FAQ -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="Subscription management questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 11. Close -->
    <MkCta
      place="close"
      title="Start billing your subscriptions"
      accent="subscriptions"
      description="Create your plans, add a customer and change their plan mid-period: the estimate shows the proration and tax before you confirm."
      shot="/product/subscriptions-2026-11-11"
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
.sub-ticks {
  margin-top: 1.5rem;
  color: var(--ui-text-toned);
}
.sub-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.65;
  color: var(--ui-text-muted);
}
.sub-models {
  display: grid;
  gap: 1.25rem 1.5rem;
  padding-top: 1.75rem;
  border-top: 1px solid var(--ui-border-muted);
}
/* Nine models: three columns, so no row is left with one. */
@media (min-width: 640px) {
  .sub-models {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
.sub-models li {
  display: grid;
  gap: 0.25rem;
  min-width: 0;
}
.sub-models b {
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.sub-models span {
  font-size: 0.875rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.sub-more {
  margin-top: 1.5rem;
  font-size: 0.9375rem;
  color: var(--ui-text-muted);
}
.sub-example {
  display: grid;
  gap: 2.5rem;
}
@media (min-width: 1024px) {
  .sub-example {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 4rem;
    align-items: center;
  }
}
</style>
