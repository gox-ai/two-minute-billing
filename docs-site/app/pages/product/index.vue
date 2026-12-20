<script setup lang="ts">
/**
 * Product overview: the lifecycle in one page, linking each product page from the site map.
 * Brief: tmbilling-growth deliverables/product-index (approved J0360).
 */
import MkCta from "~/components/marketing/MkCta.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkIllustration from "~/components/marketing/MkIllustration.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkProductHero from "~/components/marketing/MkProductHero.vue";
import MkProductMove from "~/components/marketing/MkProductMove.vue";
import MkProductRow from "~/components/marketing/MkProductRow.vue";
import MkProductShelf from "~/components/marketing/MkProductShelf.vue";
import MkProductStart from "~/components/marketing/MkProductStart.vue";
import MkProse from "~/components/marketing/MkProse.vue";
import { toneClass } from "~/utils/tone";

definePageMeta({ layout: "marketing", header: false, footer: false });

const freeBand = await useFreeBand();
const offers = await useCatalogOffers();
const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);

/** The eight parts, in lifecycle order (the site map lists Integrations with them; it has its own page). */
const ORDER = [
  "/product/subscriptions",
  "/product/invoicing",
  "/product/payments",
  "/product/recovery",
  "/product/tax",
  "/product/checkout-portal",
  "/product/reporting",
  "/product/ai-assistant",
];
const parts = ORDER.map((to) => PRODUCT.find((p) => p.to === to)).filter((p): p is SiteLink => !!p);

const renewal = [
  {
    icon: "i-lucide-file-text",
    title: "The invoice is raised",
    body: "Plan, add-ons, last period's usage, discounts and credits, on one document.",
  },
  {
    icon: "i-lucide-landmark",
    title: "Tax is worked out",
    body: "Sales tax, VAT or GST per line, from the rates and registrations you set.",
  },
  {
    icon: "i-lucide-credit-card",
    title: "Your gateway is charged",
    body: "The default card first. If it declines, the backup cards are tried in the same attempt.",
  },
  {
    icon: "i-lucide-rotate-ccw",
    title: "If it fails, recovery starts",
    body: "Retries by the reason the bank gave, and an email with a link to pay.",
  },
  {
    icon: "i-lucide-book-lock",
    title: "It goes on the record",
    body: "A ledger entry for the money, and a webhook to your own systems.",
  },
];

const businesses = [
  {
    icon: "i-lucide-building-2",
    title: "One business per brand",
    body: "Each business has its own catalog, currencies, tax setup and gateways.",
  },
  {
    icon: "i-lucide-layout-grid",
    title: "Side by side",
    body: "The organization view puts MRR, customers and cash for every business next to each other.",
  },
  {
    icon: "i-lucide-users",
    title: "One team",
    body: "One login per person, with a role in each organization.",
  },
  {
    icon: "i-lucide-scroll-text",
    title: "One audit log",
    body: "Who changed what, across the organization and in each business.",
  },
];

const principles = [
  {
    title: "Your gateway, your money",
    body: "Payments land in your own gateway account. We never hold your funds.",
  },
  {
    title: "Every figure traces back",
    body: "Select a figure in a report to read the invoices, payments and credit notes behind it.",
  },
  {
    title: "A timeout is not a decline",
    body: "When a gateway answer is lost, the payment stays pending until the gateway confirms what happened.",
  },
];

const faq = computed(() => [
  {
    label: "What is a subscription management platform?",
    content:
      "Software that runs recurring billing from end to end: the catalog, each customer's subscription, the invoices, the charges, the follow-up when a charge fails, and the reports. Two Minute Billing does all of it on your own payment gateway.",
  },
  {
    label: "Do I have to change my payment gateway?",
    content: "No. Connect the gateway account you have. Payments keep going to it, at your rates.",
  },
  {
    label: "Can I run several brands or companies?",
    content:
      "Yes. One organization holds many businesses, each with its own catalog, currencies, tax setup and gateways, and one view of them all.",
  },
  {
    label: "What does it cost?",
    content: `Nothing while you bill less than ${freeBand.value} a month, with every feature. Then a fixed monthly fee for your billing range, never a share of your revenue. See the plans and prices.`,
    link: { text: "plans and prices", to: "/pricing" },
  },
  {
    label: "Is there an AI assistant?",
    content:
      "Yes. Billy answers questions about your invoices, customers and MRR from your own billing data, and prepares changes that wait for your confirmation. Billy is on every plan.",
  },
  {
    label: "Can I self-host it?",
    content:
      "Yes. The billing engine, the dashboard, checkout and the portal are open source under the AGPL-3.0, with every feature. Run it on your own servers, or use Two Minute Billing Cloud.",
  },
]);

useMarketingSeo({
  title: "Subscription management platform",
  crumb: "Product",
  description:
    "One subscription management platform for plans, invoices, payments, dunning, tax, checkout, MRR reports and an AI assistant, on your own payment gateway.",
  og: {
    headline: "Subscription management platform",
    title: "One subscription management platform, from first trial to paid invoice",
    description: "Subscriptions. Invoices. Payments. Recovery. Tax. Reports.",
  },
  faq: faq.value,
  offers,
});

const points = [
  "Every feature is available in live mode, even when you pay nothing.",
  "Your own payment gateway account, so the money goes straight to you",
  "Your monthly price varies by billing range. We never take a share of revenue.",
];
const topics = {
  why: "why one record",
  parts: "the eight parts",
  renewal: "what happens on a renewal",
  solutions: "where to start for your business",
  businesses: "running several businesses",
  money: "where the money goes",
  moving: "moving over and self-hosting",
  faq: "the platform questions",
};
</script>

<template>
  <div>
    <!-- 1. Hero -->
    <MkProductHero
      h1="One subscription management platform, from first trial to paid invoice"
      lede="Two Minute Billing is a subscription management platform that runs on [your own payment gateway](/product/payments). It decides what each customer owes, raises the invoice with tax, collects it, chases what fails and reports it. Plans, invoices, payments, recovery, tax, checkout, reports and an AI assistant share one record."
      :reason="reason"
    >
      <template #proof>
        <ul class="ix-parts" aria-label="The eight parts">
          <li v-for="p in parts" :key="p.to">
            <UIcon :name="p.icon ?? 'i-lucide-box'" class="size-4" />{{ p.label }}
          </li>
        </ul>
      </template>
      <MkIllustration
        name="IllProductHero"
        :width="600"
        :height="460"
        alt="Example: a renewed plan invoice with sales tax, paid into your own gateway account, and the MRR it adds."
        eager
      />
    </MkProductHero>

    <!-- 2. Why one record -->
    <MkFold id="why" name="why" surface="tint" job="prove">
      <UContainer>
        <div class="ix-head">
          <h2 class="mk-h2 text-highlighted">Why one platform, not three tools</h2>
          <p>
            Billing in one tool, tax in a spreadsheet and MRR in another means three versions of the
            truth. One record means one, and every claim below has a page that shows it.
          </p>
        </div>
        <dl class="ix-claims">
          <div>
            <dt>Eight parts, one record</dt>
            <dd>
              <MkProse
                text="Subscriptions, invoices, payments, recovery, tax, checkout, reports and the assistant share one set of customers and [one append-only ledger](/security)."
              />
            </dd>
          </div>
          <div>
            <dt>No share of your revenue</dt>
            <dd>
              <MkProse
                :text="`Free while you bill less than ${freeBand} a month. Then a [fixed monthly fee](/pricing), never a percentage.`"
              />
            </dd>
          </div>
          <div>
            <dt>Nothing to reconcile between tools</dt>
            <dd>
              <MkProse
                text="Select a figure in [the MRR and churn reports](/product/reporting) to read the invoices and payments behind it."
              />
            </dd>
          </div>
        </dl>
      </UContainer>
    </MkFold>

    <!-- 3. The eight parts -->
    <MkFold id="parts" name="parts" surface="plain" job="show">
      <UContainer>
        <div class="ix-head">
          <p class="mk-kicker">The product</p>
          <h2 class="mk-h2 text-highlighted">
            Eight parts, in the order a subscription meets them
          </h2>
        </div>
        <div class="ix-grid">
          <NuxtLink
            v-for="p in parts"
            :key="p.to"
            :to="p.to"
            class="mk-card ix-card"
            :class="toneClass(p.to)"
          >
            <span class="mk-tile size-10!" aria-hidden="true">
              <UIcon :name="p.icon ?? 'i-lucide-box'" class="size-5" />
            </span>
            <span class="ix-card-text">
              <span class="font-semibold text-highlighted">{{ p.label }}</span>
              <span class="text-sm leading-relaxed text-muted">{{ p.description }}</span>
            </span>
          </NuxtLink>
        </div>
      </UContainer>
    </MkFold>

    <!-- 4. What happens on a renewal -->
    <MkFold id="renewal" name="renewal" surface="geo-grid" job="show">
      <UContainer>
        <div class="ix-head">
          <p class="mk-kicker">How it works</p>
          <h2 class="mk-h2 text-highlighted">What happens on a renewal</h2>
          <p>
            <MkProse
              text="Nobody on your team presses a button. The billing clock runs every renewal, retry and email on time, and [what it does on each step](/help/getting-started/what-it-does) is in the guide. A charge that fails goes to [failed payment recovery](/product/recovery)."
            />
          </p>
        </div>
        <ol class="ix-steps">
          <li v-for="(s, i) in renewal" :key="s.title">
            <span class="ix-step-n"><UIcon :name="s.icon" class="size-5" /></span>
            <span class="ix-step-k">Step {{ i + 1 }}</span>
            <h3>{{ s.title }}</h3>
            <p>{{ s.body }}</p>
          </li>
        </ol>
      </UContainer>
    </MkFold>

    <!-- 5. Solutions: the page's own tool -->
    <MkFold id="solutions" name="solutions" surface="tint" job="answer">
      <UContainer>
        <div class="ix-head">
          <p class="mk-kicker">Solutions</p>
          <h2 class="mk-h2 text-highlighted">Where to start for your kind of business</h2>
          <p>
            Select your business to see the parts you set up first. Each kind of business also has
            its own page, written for how it bills.
          </p>
        </div>
        <MkProductStart />
      </UContainer>
    </MkFold>

    <!-- 6. Many businesses -->
    <MkProductRow
      :shot="{
        src: '/product/org-home-2026-10-27',
        alt: 'The organization home: MRR, customers and cash for each business, side by side',
        scale: 1.45,
      }"
      name="businesses"
      surface="plain"
      job="show"
      kicker="Many businesses"
      title="One dashboard for every business you run"
      text="Each business keeps its own catalog, currencies, tax setup and gateways. The organization view puts them side by side, and [your team](/help/guides/your-team) signs in once with a role in each."
    >
      <ul class="ix-points">
        <li v-for="b in businesses" :key="b.title">
          <UIcon :name="b.icon" class="mk-ico mt-0.5 size-4.5 shrink-0" />
          <span
            ><b>{{ b.title }}</b
            ><span>{{ b.body }}</span></span
          >
        </li>
      </ul>
    </MkProductRow>

    <!-- 7. Where the money goes -->
    <MkProductRow
      name="money"
      surface="tint"
      job="reassure"
      flip
      kicker="Where the money goes"
      title="Payments go to your own gateway, and every figure traces back"
      text="The parts of billing that must never be wrong are built so they cannot be. Connect any of the [12 payment gateways](/integrations) you already use."
    >
      <dl class="ix-princ">
        <div v-for="p in principles" :key="p.title">
          <dt>{{ p.title }}</dt>
          <dd>{{ p.body }}</dd>
        </div>
      </dl>
      <template #visual>
        <MkIllustration
          name="IllMoneyFlow"
          :width="600"
          :height="420"
          alt="Example: a card payment goes from your customer through your own gateway to your bank, never through us."
        />
      </template>
    </MkProductRow>

    <!-- 8. Moving over and open source -->
    <MkProductMove
      title="Move from your current tool, or run it yourself"
      what="your plans, customers, subscriptions and invoice history"
      lead="Two Minute Billing is [open source under the AGPL-3.0](/open-source), with every feature, so you can also run the same engine on your own servers. Either way, your customers keep their saved cards."
    />

    <!-- 9. FAQ -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="Subscription management platform questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 10. Close -->
    <MkCta
      place="close"
      title="Send your first invoice today"
      accent="today"
      description="Every feature from day one: plans, invoices, payments, recovery, tax, checkout, reports and Billy. Then a fixed monthly fee, never a share of your revenue."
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
.ix-parts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5rem;
  margin-top: 1.5rem;
  max-width: 40rem;
}
@media (min-width: 640px) {
  .ix-parts {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.ix-parts li {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.625rem;
  border-radius: 999px;
  background: var(--mk-plain-soft);
  box-shadow: inset 0 0 0 1px var(--mk-plain-line);
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--mk-plain-text);
}
.ix-head {
  display: grid;
  gap: 0.75rem;
  max-width: 48rem;
}
.ix-head > p:not(.mk-kicker),
.ix-p {
  font-size: 1.0625rem;
  line-height: 1.65;
  color: var(--ui-text-muted);
}
.ix-p {
  margin-top: 1rem;
}
.ix-claims {
  display: grid;
  gap: 1rem;
  margin-top: 2.5rem;
}
@media (min-width: 768px) {
  .ix-claims {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
.ix-claims > div {
  display: grid;
  align-content: start;
  gap: 0.375rem;
  padding: 1.5rem;
  border-radius: 0.5rem;
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}
.ix-claims dt {
  font-size: 1.125rem;
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.ix-claims dd {
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.ix-grid {
  display: grid;
  gap: 1rem;
  margin-top: 2.5rem;
}
@media (min-width: 640px) {
  .ix-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (min-width: 1024px) {
  .ix-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.ix-card {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: start;
  gap: 0.875rem;
  padding: 1.25rem;
}
.ix-card-text {
  display: grid;
  gap: 0.25rem;
}
.ix-steps {
  display: grid;
  gap: 1.5rem;
  margin-top: 2.5rem;
}
@media (min-width: 1024px) {
  .ix-card {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: start;
    gap: 0.875rem;
    padding: 1.25rem;
  }
  .ix-card-text {
    display: grid;
    gap: 0.25rem;
  }
  .ix-steps {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
}
.ix-steps li {
  display: grid;
  align-content: start;
  min-width: 0;
}
.ix-step-n {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 999px;
  color: var(--mk-plain);
  background: var(--mk-plain-soft);
  box-shadow: inset 0 0 0 1px var(--mk-plain-line);
}
.ix-step-k {
  margin-top: 0.75rem;
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--ui-text-muted);
}
.ix-steps h3 {
  margin-top: 0.25rem;
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.ix-steps p {
  margin-top: 0.375rem;
  font-size: 0.875rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.ix-points {
  display: grid;
  gap: 1.25rem 1.5rem;
  margin-top: 1.75rem;
}
@media (min-width: 640px) {
  .ix-points {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.ix-points li {
  display: flex;
  gap: 0.625rem;
}
.ix-points li > span {
  display: grid;
  gap: 0.25rem;
  font-size: 0.875rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.ix-points b,
.ix-princ dt {
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.ix-princ {
  display: grid;
  gap: 1rem;
  margin-top: 1.75rem;
}
.ix-princ dd {
  margin-top: 0.25rem;
  font-size: 0.875rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
</style>
