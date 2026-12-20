<script setup lang="ts">
/**
 * One "<product> alternative" page, from utils/compare.ts. Every claim about the other product
 * is sourced in docs/references/COMPARISON_SOURCES.md and links its source in the matrix; this
 * template adds no claim of its own. Our prices come from the catalogue (/api/plans).
 */
import MkBreadcrumbs from "~/components/marketing/MkBreadcrumbs.vue";
import MkByline from "~/components/marketing/MkByline.vue";
import MkCostPicker from "~/components/marketing/MkCostPicker.vue";
import MkCta from "~/components/marketing/MkCta.vue";
import MkCtaButton from "~/components/marketing/MkCtaButton.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkIllustration from "~/components/marketing/MkIllustration.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkLink from "~/components/marketing/MkLink.vue";
import MkProse from "~/components/marketing/MkProse.vue";
import MkReveal from "~/components/marketing/MkReveal.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

const route = useRoute();
const found = findComparison(String(route.params.slug));
if (!found) throw createError({ statusCode: 404, statusMessage: "Page not found", fatal: true });
const freeBand = await useFreeBand();
const c = fillFreeBand(found, freeBand.value);

// Feature facts carry the page's own check date when it has one; prices share one date.
const checkedLabel = c.checked?.label ?? COMPARE_CHECKED_LABEL;
const pricesLabel = COMPARE_PRICES_CHECKED_LABEL;

const { data: plans } = await useFetch("/api/plans", { key: "plans" });
const ourCost = await useOurCost();

const fmt = (minor: number, currency: string) =>
  new Intl.NumberFormat(moneyLocale(currency), {
    style: "currency",
    currency,
    maximumFractionDigits: minor % 100 === 0 ? 0 : 2,
  }).format(minor / 100);
const money = (n: number) => `$${n.toLocaleString("en-US")}`;

/** The lowest paid monthly price in the visitor's currency, or nothing if the catalogue is down. */
const fromPrice = computed(() => {
  const cur = plans.value?.preferred ?? "USD";
  const monthly = (plans.value?.plans ?? []).filter(
    (p) => p.currency === cur && p.interval === "month" && p.amountMinor > 0,
  );
  const low = monthly.sort((a, b) => a.amountMinor - b.amountMinor)[0];
  return low ? fmt(low.amountMinor, low.currency) : undefined;
});

/** Our cost lines, with the lowest paid price after the flat-price line when the catalogue has one. */
const ourCosts = computed(() => {
  if (!fromPrice.value) return COMPARE_OUR_COSTS;
  return [
    ...COMPARE_OUR_COSTS.slice(0, 2),
    `Your billing range determines your fixed monthly fee, from ${fromPrice.value} to ${stepPricesOf(plans.value).top}.`,
    ...COMPARE_OUR_COSTS.slice(2),
  ];
});

/* ---------- Cost at your size ---------- */

const sizes = compareSizes(c);
const ours = computed(() => sizes.map((s) => ourCost.value?.(s) ?? null));
const themAt = sizes.map((s) => c.cost.at(s));
const ourCell = (o: { n: number | null } | null) =>
  !o ? "See our pricing" : o.n === 0 ? "Free" : o.n == null ? "Priced with you" : money(o.n);
const pickRows = computed(() => [
  { label: c.cost.label, values: themAt, none: c.cost.none || "Not published" },
  {
    label: "Two Minute Billing",
    values: ours.value.map((o) => o?.n ?? null),
    none: "Priced with you",
    us: true,
  },
]);

const offers = await useCatalogOffers();

/* ---------- The hero's own block ---------- */

/** "Chargebee Flow / Two Minute Billing" at one volume, from the same figures as the cost table. */
const heroFigures = computed(() => {
  const b = c.hero.block;
  if (b.kind !== "figures") return null;
  const them = c.cost.at(b.size);
  const o = ourCost.value?.(b.size);
  return [
    {
      who: `${c.cost.label} at ${money(b.size)} billed`,
      value: them == null ? c.cost.none : `${money(them)} a month`,
    },
    {
      who: "Two Minute Billing",
      value: !o
        ? "See our pricing"
        : o.n === 0
          ? "Free"
          : o.n == null
            ? "Priced with you"
            : `${money(o.n)} a month`,
      us: true,
    },
  ];
});
/** The fee at one volume, before and after. */
const heroFee = computed(() => {
  const b = c.hero.block;
  if (b.kind !== "fee") return null;
  const them = c.cost.at(b.size);
  const o = ourCost.value?.(b.size);
  return {
    size: money(b.size),
    them: them == null ? c.cost.none : `${money(them)} a month`,
    us: !o
      ? "See our pricing"
      : o.n === 0
        ? "Free"
        : o.n == null
          ? "Priced with you"
          : `${money(o.n)} a month`,
  };
});

useMarketingSeo({
  title: c.title,
  crumb: c.eyebrow,
  parents: [{ name: "Compare", path: "/compare" }],
  description: c.description,
  og: c.og,
  faq: c.faq,
  offers,
});

/** "chargebee.com/pricing" for a source link's words. */
const host = (u: string) => u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);
const points = [
  "Every feature is available in live mode, even when you pay nothing.",
  "Your own payment gateway account, so the money goes straight to you",
  "Your monthly price varies by billing range. We never take a share of revenue.",
];
const topics = computed(() => ({
  matrix: `how it compares with ${c.name}`,
  cost: `what ${c.name} costs at your size`,
  ...(c.block ? { block: c.block.title.replace(/\?$/, "").toLowerCase() } : {}),
  fit: "when each one fits",
  moving: `moving from ${c.name}`,
  faq: "the questions",
}));
</script>

<template>
  <div class="cmp">
    <!-- 1. Hero: who we are first, the answer, and what the other product costs at your size -->
    <MkFold name="hero" surface="plain" job="hook" still class="mk-hero cmp-hero">
      <UContainer class="cmp-hero-grid">
        <div class="cmp-hero-text">
          <MkBreadcrumbs />
          <MkByline class="mt-3" />
          <p class="cmp-disclose">We make Two Minute Billing, so we are not neutral.</p>
          <h1 class="mk-h1 mt-4 text-highlighted">{{ c.h1 }}</h1>
          <p v-if="c.audience" class="cmp-audience">{{ c.audience }}</p>
          <p class="cmp-lede"><MkProse :text="c.intro" /></p>
          <div v-if="c.notice" role="note" class="cmp-notice">
            <UIcon name="i-lucide-calendar-clock" class="mt-0.5 size-5 shrink-0" />
            <p>
              <b>{{ c.notice.title }}.</b> <MkProse :text="c.notice.body" />
            </p>
          </div>
          <dl v-if="heroFigures" class="cmp-figs">
            <div v-for="f in heroFigures" :key="f.who" :class="{ us: f.us }">
              <dt>{{ f.who }}</dt>
              <dd>{{ f.value }}</dd>
            </div>
          </dl>
          <div v-else-if="heroFee" class="cmp-fee">
            <p class="cmp-fee-at">At {{ heroFee.size }} billed a month</p>
            <div class="cmp-fee-row">
              <span class="cmp-fee-them"
                ><small>{{ c.cost.label }}</small
                ><b>{{ heroFee.them }}</b></span
              >
              <UIcon name="i-lucide-arrow-right" class="size-5 shrink-0 text-dimmed" />
              <span class="cmp-fee-us"
                ><small>Two Minute Billing</small><b>{{ heroFee.us }}</b></span
              >
            </div>
          </div>
          <ul
            v-else-if="c.hero.block.kind === 'ticks'"
            class="mk-ticks cmp-ticks"
            aria-label="What stays the same"
          >
            <li v-for="t in c.hero.block.items" :key="t">{{ t }}</li>
          </ul>
          <p v-else-if="c.hero.block.kind === 'callout'" class="cmp-callout">
            <UIcon name="i-lucide-zap" class="size-4 shrink-0" />
            <span><MkProse :text="c.hero.block.text" /></span>
          </p>
          <blockquote v-else-if="c.hero.block.kind === 'quote'" class="cmp-quote">
            <MkProse :text="c.hero.block.text" />
          </blockquote>
          <div class="mt-7 flex flex-wrap items-start gap-x-3 gap-y-3">
            <MkCtaButton place="hero" :reason="reason" class="items-start" />
            <UButton :to="DEMO_CTA.to" size="xl" color="neutral" variant="ghost">{{
              DEMO_CTA.label
            }}</UButton>
          </div>
        </div>
        <div class="cmp-hero-pic" :class="`cmp-in-${c.hero.motion}`">
          <MkIllustration :name="c.hero.ill" :width="600" :height="460" :alt="c.hero.alt" eager />
        </div>
      </UContainer>
    </MkFold>

    <!-- 2. The matrix: a real table, each cell of theirs with its source -->
    <MkFold id="matrix" name="matrix" surface="tint" job="compare">
      <UContainer>
        <div class="cmp-head">
          <h2 class="mk-h2 text-highlighted">Price, fees and features, side by side</h2>
          <p>
            Our column lists only what is built today, and
            <MkLink to="/product">every feature</MkLink> is on every plan. {{ c.name }}'s column
            comes from its own pages: prices as of {{ pricesLabel }}, other facts as of
            {{ checkedLabel }}.
          </p>
        </div>
        <div
          class="cmp-matrix-wrap"
          role="region"
          :aria-label="`Two Minute Billing compared with ${c.name}`"
          tabindex="0"
        >
          <table class="cmp-matrix">
            <caption class="sr-only">
              Two Minute Billing compared with
              {{
                c.name
              }}
            </caption>
            <thead>
              <tr>
                <th scope="col"><span class="sr-only">Topic</span></th>
                <th scope="col">
                  <span class="mk-mark size-5!" aria-hidden="true" />
                  Two Minute Billing
                </th>
                <th scope="col">{{ c.name }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in c.rows" :key="r.label">
                <th scope="row">
                  <ULink
                    v-if="COMPARE_ROW_LINKS[r.label]"
                    :to="COMPARE_ROW_LINKS[r.label]"
                    raw
                    class="underline-offset-4 hover:text-primary hover:underline"
                  >
                    {{ r.label }}
                  </ULink>
                  <template v-else>{{ r.label }}</template>
                </th>
                <td class="cmp-us">
                  <span class="cmp-who" aria-hidden="true">Two Minute Billing</span>
                  {{ r.us }}
                </td>
                <td class="cmp-them">
                  <span class="cmp-who" aria-hidden="true">{{ c.name }}</span>
                  {{ r.them }}
                  <span v-if="r.sources.length" class="cmp-src">
                    Source:
                    <template v-for="(s, i) in r.sources" :key="s"
                      >{{ i ? ", " : ""
                      }}<a :href="s" target="_blank" rel="noopener nofollow">{{
                        host(s)
                      }}</a></template
                    >
                  </span>
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <td colspan="3">
                  <span class="cmp-src">
                    Checked {{ checkedLabel }}. Prices checked {{ pricesLabel }}.
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </UContainer>
    </MkFold>

    <!-- 3. Cost at your size, worked out from published rates; then every cost line -->
    <MkFold id="cost" name="cost" surface="plain" job="relief">
      <UContainer>
        <div class="cmp-head">
          <p class="mk-kicker">Cost at your size</p>
          <h2 class="mk-h2 text-highlighted">What {{ c.name }} costs at your size</h2>
        </div>
        <MkCostPicker id="cmp-cost" class="cmp-cost-tool" :sizes="sizes" :rows="pickRows" />
        <div class="cmp-table-wrap" role="region" aria-label="Cost at your size" tabindex="0">
          <table
            class="cmp-cost-table"
            :data-checked="COMPARE_PRICES_CHECKED"
            :data-source="c.cost.source"
          >
            <caption>
              Monthly cost at each monthly billing volume, from published rates as of
              {{
                pricesLabel
              }}
            </caption>
            <thead>
              <tr>
                <th scope="col">Billed a month</th>
                <th v-for="s in sizes" :key="s" scope="col">{{ money(s) }}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">{{ c.cost.label }}</th>
                <td v-for="(v, i) in themAt" :key="i">
                  {{ v == null ? c.cost.none : money(v) }}
                </td>
              </tr>
              <tr class="cmp-cost-us">
                <th scope="row">Two Minute Billing</th>
                <td v-for="(o, i) in ours" :key="i">
                  {{ ourCell(o) }}
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <td :colspan="sizes.length + 1">
                  <span class="cmp-src cmp-table-src">
                    Source:
                    <a :href="c.cost.source" target="_blank" rel="noopener nofollow">{{
                      host(c.cost.source)
                    }}</a
                    >. Checked {{ pricesLabel }}.
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div class="cmp-notes">
          <p>
            <b>{{ c.cost.label }}:</b> {{ c.cost.basis }}
            <template v-if="c.cost.also"> {{ c.cost.also }}</template>
          </p>
          <p v-if="c.cost.covers">{{ c.cost.covers }}</p>
          <p>
            <b>Two Minute Billing:</b> the fixed monthly fee for each billing range, from
            <MkLink to="/pricing">our plans</MkLink>. {{ COMPARE_COST_ASSUMPTIONS }}
          </p>
        </div>
        <div class="cmp-costs">
          <div class="cmp-costs-col">
            <h3 class="mk-h3 text-highlighted">Every fee and charge for Two Minute Billing</h3>
            <ul>
              <li v-for="item in ourCosts" :key="item">
                <UIcon name="i-lucide-check" class="mt-0.5 size-4 shrink-0 text-success" />
                {{ item }}
              </li>
            </ul>
          </div>
          <div class="cmp-costs-col">
            <h3 class="mk-h3 text-highlighted">Every fee and charge for {{ c.name }} we found</h3>
            <ul>
              <li v-for="item in c.costs" :key="item.text">
                <UIcon name="i-lucide-receipt" class="mt-0.5 size-4 shrink-0 text-dimmed" />
                {{ item.text }}
              </li>
            </ul>
          </div>
        </div>
      </UContainer>
    </MkFold>

    <!-- 4. A block this page's readers ask for: build or buy, or a three-question decision -->
    <MkFold v-if="c.block" id="block" name="block" surface="tint" job="answer">
      <UContainer>
        <div class="cmp-head">
          <p class="mk-kicker">{{ c.block.kicker }}</p>
          <h2 class="mk-h2 text-highlighted">{{ c.block.title }}</h2>
          <p>{{ c.block.lead }}</p>
        </div>
        <dl class="cmp-qa">
          <div v-for="(it, i) in c.block.items" :key="it.q">
            <dt>
              <span class="cmp-qa-n" aria-hidden="true">{{ String(i + 1).padStart(2, "0") }}</span
              >{{ it.q }}
            </dt>
            <dd><MkProse :text="it.a" /></dd>
          </div>
        </dl>
      </UContainer>
    </MkFold>

    <!-- 5. Fit: when we suit you, and when the other product is the better fit -->
    <MkFold id="fit" name="fit" :surface="c.block ? 'plain' : 'tint'" job="prove">
      <UContainer class="cmp-fit">
        <div>
          <h2 class="mk-h2 text-highlighted">When we fit</h2>
          <ul>
            <li v-for="s in c.fit.us" :key="s">
              <UIcon name="i-lucide-check" class="mt-1 size-4 shrink-0 text-success" />
              <span><MkProse :text="s" /></span>
            </li>
          </ul>
        </div>
        <div>
          <h2 class="mk-h2 text-highlighted">
            {{ c.themFitTitle ?? `When ${c.name} is the better fit` }}
          </h2>
          <ul>
            <li v-for="s in c.fit.them" :key="s">
              <UIcon name="i-lucide-arrow-right" class="mt-1 size-4 shrink-0 text-(--mk-plain)" />
              <span><MkProse :text="s" /></span>
            </li>
          </ul>
        </div>
      </UContainer>
    </MkFold>

    <!-- 6. Our limits, and how a move works: the dark band -->
    <MkFold id="moving" name="moving" surface="dark" job="reassure" class="mk-band cmp-band">
      <UContainer class="cmp-fit">
        <div>
          <h2 class="mk-h2">What to plan for</h2>
          <p class="cmp-band-lead">Our limits against {{ c.name }}, said up front.</p>
          <ul>
            <li v-for="m in c.cons" :key="m">
              <UIcon name="i-lucide-minus" class="mt-1 size-4 shrink-0" />
              <span><MkProse :text="m" /></span>
            </li>
          </ul>
        </div>
        <div>
          <h2 class="mk-h2">How a move from {{ c.name }} works</h2>
          <p v-for="m in c.moving" :key="m" class="cmp-band-p"><MkProse :text="m" /></p>
          <UButton :to="DEMO_CTA.to" color="neutral" variant="ghost" class="mk-band-btn mt-4">{{
            DEMO_CTA.label
          }}</UButton>
        </div>
      </UContainer>
    </MkFold>

    <!-- 7. FAQ: the numbered box, then the ask card -->
    <MkFaq
      id="faq"
      box
      :items="c.faq"
      :title="`${c.name} questions`"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 8. Close -->
    <MkCta
      place="close"
      title="Try it in test mode"
      accent="test mode"
      :description="`${c.verdict} Sign up free, connect a test gateway and bill a test customer.`"
      shot="/product/home-dashboard-2026-11-11"
      data-fold="close"
      data-surface="tint"
      data-job="act"
    />

    <!-- Related comparisons, the dates, the method and who wrote this -->
    <section class="cmp-shelf">
      <MkReveal
        ><UContainer class="mk-r">
          <h2 class="mk-h3 text-highlighted">All comparisons</h2>
          <nav aria-label="All comparisons" class="mt-6">
            <ul class="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <li>
                <ULink
                  to="/compare"
                  class="text-toned underline-offset-4 hover:text-primary hover:underline"
                >
                  Compare all billing software
                </ULink>
              </li>
              <li v-for="l in COMPARE" :key="l.to">
                <span
                  v-if="l.to === route.path"
                  class="font-medium text-highlighted"
                  aria-current="page"
                >
                  {{ l.label }}
                </span>
                <ULink
                  v-else
                  :to="l.to"
                  class="text-toned underline-offset-4 hover:text-primary hover:underline"
                >
                  {{ l.label }}
                </ULink>
              </li>
            </ul>
          </nav>
          <div class="mt-10 max-w-3xl space-y-2 text-xs leading-relaxed text-muted">
            <p>
              {{ c.name }} prices checked on {{ pricesLabel }}; its other facts on
              {{ checkedLabel }}.
            </p>
            <p>How we compare: {{ COMPARE_METHOD }}</p>
            <p>
              Written by the Two Minute Billing team. {{ c.trademark }} Something changed?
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
