<script setup lang="ts">
/**
 * The comparison hub: what each product costs at your size, which kind of product each one is,
 * the key difference product by product, and a compact matrix. Every cell about another product
 * comes from utils/compare.ts, where each is sourced. Our prices come from the catalogue.
 */
import MkBreadcrumbs from "~/components/marketing/MkBreadcrumbs.vue";
import MkByline from "~/components/marketing/MkByline.vue";
import MkCostPicker from "~/components/marketing/MkCostPicker.vue";
import MkCta from "~/components/marketing/MkCta.vue";
import MkCtaButton from "~/components/marketing/MkCtaButton.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkLink from "~/components/marketing/MkLink.vue";
import MkReveal from "~/components/marketing/MkReveal.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

const freeBand = await useFreeBand();
const comparisons = COMPARISONS.map((c) => fillFreeBand(c, freeBand.value));
const ourCost = await useOurCost();
const offers = await useCatalogOffers();

const money = (n: number) => `$${n.toLocaleString("en-US")}`;
const sizes = COMPARE_SIZES;
const ours = computed(() => sizes.map((s) => ourCost.value?.(s) ?? null));

/** The products of each kind, by name. */
const kinds = COMPARE_KINDS.map((k) => ({
  ...k,
  names: [
    ...(k.kind === "flat" ? ["Two Minute Billing"] : []),
    ...comparisons.filter((c) => c.kind === k.kind).map((c) => c.name),
  ],
}));

const pickRows = computed(() => [
  {
    label: "Two Minute Billing",
    values: ours.value.map((o) => o?.n ?? null),
    none: "Priced with you",
    us: true,
  },
  ...comparisons.map((c) => ({
    label: c.cost.label,
    values: sizes.map((s) => c.cost.at(s)),
    none: c.cost.none || "Not published",
  })),
]);
const ourCell = (o: { n: number | null } | null) =>
  !o ? "See our pricing" : o.n === 0 ? "Free" : o.n == null ? "Priced with you" : money(o.n);

const faq = [
  {
    label: "What is the best subscription billing platform?",
    content:
      "The one that fits how you sell: who files your sales tax, which payment gateway you use, and whether a fee on your revenue suits you as you grow. A merchant of record files the tax for a fee on each sale. Billing software keeps you the seller, for a percentage or a flat price.",
  },
  {
    label: "Which billing platforms take a percentage of revenue?",
    content:
      "Of the products on these pages, Chargebee, Stripe Billing and Recurly charge a percentage of billing volume, and Paddle and Lemon Squeezy charge a fee on each sale. Maxio lists no percentage fee on its pricing page, and Zuora publishes no prices.",
  },
  {
    label: "Which of them are merchants of record?",
    content:
      "Paddle and Lemon Squeezy. They sell to your customers and handle the tax. Lemon Squeezy stops processing payments on March 31, 2027.",
  },
  {
    label: "Can I move from my current billing platform?",
    content:
      "Yes. On our Cloud we move your plans, customers and subscriptions, free. If you self-host, the importer is open source, and the dashboard imports CSV files.",
    link: { text: "the dashboard imports CSV files", to: "/help/guides/import-your-data" },
  },
];

useMarketingSeo({
  title: "Compare subscription billing software",
  crumb: "Compare",
  description:
    "Compare Two Minute Billing with seven subscription billing platforms: price, fees on revenue, the seller, gateways and self-hosting, from public pages.",
  og: {
    headline: "Compare",
    title: "Compare subscription billing software",
    description: "Price, fees, seller, gateways and self-hosting.",
  },
  faq,
  offers,
});

// The comparison pages as an ItemList, next to the page graph.
const base = String(useSiteConfig().url ?? "").replace(/\/+$/, "");
useHead({
  script: [
    {
      key: "compare-itemlist",
      type: "application/ld+json",
      innerHTML: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: "Subscription billing platforms compared with Two Minute Billing",
        numberOfItems: COMPARISONS.length,
        itemListElement: COMPARISONS.map((c, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: `${c.name} alternative`,
          url: `${base}/compare/${c.slug}`,
        })),
      }),
    },
  ],
});

const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);
const points = [
  "Every feature is available in live mode, even when you pay nothing.",
  "Your own payment gateway account, so the money goes straight to you",
  "Your monthly price varies by billing range. We never take a share of revenue.",
];
const topics = {
  kinds: "which kind of billing product fits you",
  products: "the key differences",
  cost: "what each one costs at your size",
  glance: "the products side by side",
  faq: "the questions",
};
</script>

<template>
  <div class="cmp">
    <!-- 1. Hero: who we are first, the answer, and every product's cost at your size -->
    <MkFold name="hero" surface="plain" job="hook" still class="mk-hero cmp-hero">
      <UContainer class="cmp-hero-grid">
        <div>
          <MkBreadcrumbs />
          <MkByline class="mt-3" />
          <p class="cmp-disclose">We make Two Minute Billing, so we are not neutral.</p>
          <h1 class="mk-h1 mt-4 text-highlighted">Compare subscription billing software</h1>
          <p class="cmp-lede">
            Two Minute Billing next to seven subscription billing platforms, two of them merchants
            of record. The big differences are how each one is priced, who is the seller, and
            whether you can <MkLink to="/open-source">run it yourself</MkLink>. Each page also says
            when the other product is the better fit.
          </p>
          <div class="mt-7 flex flex-wrap items-start gap-x-3 gap-y-3">
            <MkCtaButton place="hero" :reason="reason" class="items-start" />
            <UButton :to="DEMO_CTA.to" size="xl" color="neutral" variant="ghost">{{
              DEMO_CTA.label
            }}</UButton>
          </div>
        </div>
        <MkCostPicker id="hub-cost" class="cmp-hero-tool" :sizes="sizes" :rows="pickRows" compact />
      </UContainer>
    </MkFold>

    <!-- 2. Which kind of product fits: the dark band -->
    <MkFold id="kinds" name="kinds" surface="dark" job="answer" class="mk-band cmp-band">
      <UContainer>
        <div class="cmp-head">
          <p class="mk-kicker">Which kind do you need</p>
          <h2 class="mk-h2">Four kinds of billing product</h2>
          <p class="cmp-band-lead">
            The best platform is the one that fits how you sell. Who files your tax, which gateway
            you use and how the fee grows decide it, so start with the kind of product.
          </p>
        </div>
        <dl class="cmp-kinds">
          <div v-for="k in kinds" :key="k.kind">
            <dt>{{ k.title }}</dt>
            <dd>
              {{ k.text }}
              <span class="cmp-kind-names">{{ k.names.join(" · ") }}</span>
            </dd>
          </div>
        </dl>
      </UContainer>
    </MkFold>

    <!-- 3. The key difference, product by product -->
    <MkFold id="products" name="products" surface="plain" job="show">
      <UContainer>
        <div class="cmp-head">
          <h2 class="mk-h2 text-highlighted">The key difference, product by product</h2>
          <p>
            Select a product to see the full comparison: price, hidden costs, features, and when it
            is the better fit.
          </p>
        </div>
        <ul class="cmp-list">
          <li v-for="c in comparisons" :key="c.slug">
            <NuxtLink :to="`/compare/${c.slug}`" class="group cmp-list-row">
              <span class="font-medium text-highlighted">{{ c.name }}</span>
              <span class="text-sm leading-relaxed text-muted">{{ c.difference }}</span>
              <span class="inline-flex items-center gap-1 text-sm font-medium text-primary">
                Compare
                <UIcon
                  name="i-lucide-arrow-right"
                  class="size-4 transition-transform group-hover:translate-x-0.5"
                />
              </span>
            </NuxtLink>
          </li>
        </ul>
      </UContainer>
    </MkFold>

    <!-- 4. What each one costs at your size -->
    <MkFold id="cost" name="cost" surface="tint" job="compare">
      <UContainer>
        <div class="cmp-head">
          <p class="mk-kicker">Cost at your size</p>
          <h2 class="mk-h2 text-highlighted">What each one costs at your size</h2>
        </div>
        <div class="cmp-table-wrap" role="region" aria-label="Cost at your size" tabindex="0">
          <table
            class="cmp-cost-table"
            :data-checked="COMPARE_PRICES_CHECKED"
            data-source="https://twominutebilling.com/compare"
          >
            <caption>
              Monthly cost at each monthly billing volume, from published rates as of
              {{
                COMPARE_PRICES_CHECKED_LABEL
              }}
            </caption>
            <thead>
              <tr>
                <th scope="col">Billed a month</th>
                <th v-for="s in sizes" :key="s" scope="col">{{ money(s) }}</th>
              </tr>
            </thead>
            <tbody>
              <tr class="cmp-cost-us">
                <th scope="row">Two Minute Billing</th>
                <td v-for="(o, i) in ours" :key="i">
                  {{ ourCell(o) }}
                </td>
              </tr>
              <tr v-for="c in comparisons" :key="c.slug">
                <th scope="row">
                  <ULink
                    :to="`/compare/${c.slug}`"
                    raw
                    class="underline-offset-4 hover:text-primary hover:underline"
                  >
                    {{ c.cost.label }}
                  </ULink>
                </th>
                <td v-for="s in sizes" :key="s">
                  {{ c.cost.at(s) == null ? c.cost.none : money(c.cost.at(s)!) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="cmp-notes">
          <p>{{ COMPARE_COST_ASSUMPTIONS }}</p>
          <p>
            Paddle's figures assume a $30 average payment and include payments and tax filing. Lemon
            Squeezy stops processing payments on March 31, 2027, so its row is the move it suggests.
            Each product's page shows how its figures are worked out, and ours come from
            <MkLink to="/pricing">our plans</MkLink>.
          </p>
        </div>
      </UContainer>
    </MkFold>

    <!-- 5. The eight at a glance -->
    <MkFold id="glance" name="glance" surface="plain" job="compare">
      <UContainer>
        <div class="cmp-head">
          <h2 class="mk-h2 text-highlighted">The eight at a glance</h2>
          <p>
            From each product's public pricing pages and docs: prices as of
            {{ COMPARE_PRICES_CHECKED_LABEL }}, other facts as of {{ COMPARE_CHECKED_LABEL }}.
          </p>
        </div>
        <div class="cmp-table-wrap" role="region" aria-label="The eight at a glance" tabindex="0">
          <p class="cmp-scroll-cue" data-scroll-cue>Scroll sideways to see every column.</p>
          <table class="cmp-glance">
            <caption class="sr-only">
              Subscription billing platforms compared on price, fees on revenue, seller, gateways
              and self-hosting
            </caption>
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Price</th>
                <th scope="col">Fee on your revenue</th>
                <th scope="col">Seller</th>
                <th scope="col">Gateways</th>
                <th scope="col">Self-host</th>
              </tr>
            </thead>
            <tbody>
              <tr class="cmp-cost-us">
                <th scope="row">
                  <span class="inline-flex items-center gap-2">
                    <span class="mk-mark size-4!" aria-hidden="true" />
                    Two Minute Billing
                  </span>
                </th>
                <td>Free plan under {{ freeBand }} a month, then a fixed monthly fee</td>
                <td>0%</td>
                <td>You</td>
                <td>12, on your own accounts</td>
                <td>Yes, free (AGPL-3.0)</td>
              </tr>
              <tr v-for="c in comparisons" :key="c.slug">
                <th scope="row">{{ c.name }}</th>
                <td>{{ c.hub.price }}</td>
                <td>{{ c.hub.fee }}</td>
                <td>{{ c.hub.seller }}</td>
                <td>{{ c.hub.gateways }}</td>
                <td>Not listed</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="cmp-notes-p">
          "Not listed": the public pages we checked list no self-hosted or open-source edition. Ours
          is the <MkLink to="/open-source">self-hosted edition</MkLink>, free with every feature.
          Gateway counts are as each product states them. Zuora's gateway list moved, so we do not
          quote it.
        </p>
      </UContainer>
    </MkFold>

    <!-- 6. FAQ -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="Comparison questions"
      class="cmp-faq"
      data-fold="faq"
      data-surface="tint"
      data-job="answer"
    />

    <!-- 7. Close -->
    <MkCta
      place="close"
      title="Try it in test mode"
      accent="test mode"
      :description="`Sign up free, connect a test gateway and bill a test customer. The Free plan covers you while you bill less than ${freeBand} a month, or self-host the open-source engine.`"
      shot="/product/home-dashboard-2026-11-11"
      data-fold="close"
      data-surface="plain"
      data-job="act"
    />

    <section class="cmp-shelf">
      <MkReveal
        ><UContainer class="mk-r">
          <div class="max-w-3xl space-y-2 text-xs leading-relaxed text-muted">
            <p>
              Prices checked on {{ COMPARE_PRICES_CHECKED_LABEL }}. Other facts checked on
              {{ COMPARE_CHECKED_LABEL }}.
            </p>
            <p>How we compare: {{ COMPARE_METHOD }}</p>
            <p>
              Written by the Two Minute Billing team. Product names on these pages are trademarks of
              their owners and are named only to compare. Something changed?
              <ULink to="/contact" class="text-primary underline">Tell us</ULink>.
            </p>
          </div>
        </UContainer></MkReveal
      >
    </section>

    <MkKit
      title="Start billing on your own gateway"
      :reason="reason"
      :points="points"
      :topics="topics"
    />
  </div>
</template>

<style scoped>
.cmp-kinds {
  display: grid;
  gap: 1px;
  overflow: hidden;
  border: 1px solid rgb(255 255 255 / 0.1);
  border-radius: 0.625rem;
  background: rgb(255 255 255 / 0.1);
}
@media (min-width: 768px) {
  .cmp-kinds {
    grid-template-columns: 1fr 1fr;
  }
}
.cmp-kinds > div {
  display: grid;
  align-content: start;
  gap: 0.5rem;
  padding: 1.5rem;
  background: #0b1220;
}
:global(.dark) .cmp-kinds > div {
  background: #070c17;
}
.cmp-kinds dt {
  font-weight: 600;
  color: #f4f7fb;
}
.cmp-kinds dd {
  line-height: 1.6;
  color: #c4cddd;
}
.cmp-kind-names {
  display: block;
  margin-top: 0.75rem;
  font-family: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.75rem;
  letter-spacing: 0.02em;
  color: #7fd6e1;
}
.cmp-list {
  border-top: 1px solid var(--ui-border);
}
.cmp-list li {
  border-bottom: 1px solid var(--ui-border);
}
.cmp-list-row {
  display: grid;
  gap: 0.5rem;
  padding: 1.25rem;
}
.cmp-list-row:hover {
  background: color-mix(in oklab, var(--ui-bg-elevated) 50%, transparent);
}
@media (min-width: 640px) {
  .cmp-list-row {
    grid-template-columns: 14rem minmax(0, 1fr) auto;
    align-items: center;
    gap: 1.5rem;
    padding: 1.25rem 1.5rem;
  }
}
.cmp-glance {
  width: 100%;
  min-width: 52rem;
  border-collapse: collapse;
  text-align: left;
  font-size: 0.875rem;
}
.cmp-glance th,
.cmp-glance td {
  padding: 0.875rem 1.25rem;
  vertical-align: top;
}
.cmp-glance thead th {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.cmp-glance tbody tr {
  border-top: 1px solid var(--ui-border);
}
.cmp-glance tbody th {
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.cmp-glance td {
  color: var(--ui-text-toned);
}
.cmp-notes-p {
  max-width: 48rem;
  margin-top: 1rem;
  font-size: 0.8125rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
</style>
