<script setup lang="ts">
/**
 * Pricing (F3). Plans and prices come from our own catalogue through `/api/plans`; the page
 * types none of them. The currency follows the visitor's location (India INR, EU EUR, else
 * USD) — the same rule billing applies — and is not a choice.
 *
 * One paid plan whose monthly price steps with billing volume; the step follows billing by
 * itself, so the hero is one calculator: the volume on a slider, the price, and the same volume
 * at a percentage fee. Beside it, the agreement above the top step. Monthly only.
 */
import type { KitResult } from "~/composables/useGrowthKit";
import { queryNumber, useQueryState } from "~/composables/useQueryState";
import MkBreadcrumbs from "~/components/marketing/MkBreadcrumbs.vue";
import MkByline from "~/components/marketing/MkByline.vue";
import MkCtaButton from "~/components/marketing/MkCtaButton.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkHint from "~/components/marketing/MkHint.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkLink from "~/components/marketing/MkLink.vue";
import type { SchemaOffer } from "~/composables/useMarketingSeo";

definePageMeta({ layout: "marketing", header: false, footer: false });

// "plans-visitor", not "plans": see useFreeBand.
const { data } = await useFetch("/api/plans", { key: "plans-visitor" });

/** From the visitor's location, as billing decides it (India INR, the EU EUR, else USD). Not a choice. */
const currency = computed(() => data.value?.preferred ?? "USD");

/** A price for display, with no cents when the amount is whole ("$29", not "$29.00"). */
const fmt = (minor: number, cur = currency.value) =>
  new Intl.NumberFormat(moneyLocale(cur), {
    style: "currency",
    currency: cur,
    maximumFractionDigits: minor % 100 === 0 ? 0 : 2,
  }).format(minor / 100);

/** The Free plan from the catalogue, in the visitor's currency. Display-only: never a checkout. */
const free = computed(() => (data.value?.free ?? []).find((p) => p.currency === currency.value));
const freeBand = await useFreeBand("plans-visitor");

/** The paid plan's steps in the visitor's currency, smallest first: price and the billing it covers. */
const steps = computed(() =>
  (data.value?.plans ?? [])
    .filter((p) => p.currency === currency.value && p.step != null && p.amountMinor > 0)
    .sort((a, b) => a.step! - b.step!)
    .map((p) => ({ minor: p.amountMinor, band: bandOf(p) })),
);
/** The top step: its price stays above its band, where we offer an agreement. */
const topStep = computed(() => steps.value.at(-1) ?? null);

/* ---------- The running campaign ---------- */

/** From the catalogue: its percent comes off the paid plan's first year. Never typed. */
const offer = computed(() => {
  const o = (data.value?.offers?.[0] as Offer | undefined) ?? null;
  return o && offerTerm(o) === "your first year" ? o : null;
});
const headline = computed(() =>
  offer.value ? headlinePercent(offer.value, data.value?.plans ?? []) : 0,
);

/**
 * The finder's scale: one equal part of the track per billing range (Free, each paid range, then
 * the agreement above the top), so no range is squeezed in any currency. Inside a part the amount
 * moves on a log scale. The parts' edges: a tenth of the Free band, the Free band, each paid band,
 * then four times the top band.
 */
const scale = computed(() => {
  const fb = free.value?.bandMinor ?? null;
  const bands = steps.value.map((x) => x.band);
  if (fb == null || bands.length === 0 || bands.some((b) => b == null)) return null;
  const edges = [fb / 10, fb, ...(bands as number[]), bands.at(-1)! * 4];
  return { free: fb, bands: bands as number[], edges, parts: edges.length - 1 };
});

/* ---------- Plan finder ---------- */

const slider = useQueryState("volume", 0, queryNumber(0, 1000));
/** A round step for an amount: a quarter of its order of magnitude ($5,250, not $5,213). */
const roundStep = (v: number) => Math.pow(10, Math.floor(Math.log10(v))) / 4;
/** The part of the track the thumb is in, and the amount it reads there. */
const position = (x: number) => {
  const s = scale.value!;
  const at = (x / 1000) * s.parts;
  const part = Math.min(s.parts - 1, Math.floor(at));
  const lo = s.edges[part]!;
  const hi = s.edges[part + 1]!;
  const raw = lo * Math.pow(hi / lo, at - part);
  const q = roundStep(raw);
  let v = Math.round(raw / q) * q;
  // Keep the amount inside its own range: Free is under its band, a paid range is above its lower edge.
  if (part === 0) v = Math.min(v, hi - roundStep(hi / 2));
  else v = Math.min(hi, Math.max(v, lo + roundStep(lo)));
  return { part, fill: x >= 1000 ? 1 : at - part, volume: v };
};
const finder = computed(() => {
  const s = scale.value;
  const top = topStep.value;
  if (!s || !top) return null;
  const { part, fill, volume } = position(slider.value);
  const above = part === s.parts - 1;
  const pick =
    part === 0
      ? { minor: 0, step: -1, above: false }
      : above
        ? { minor: top.minor, step: steps.value.length - 1, above: true }
        : { minor: steps.value[part - 1]!.minor, step: part - 1, above: false };
  // Above the top step the price is agreed, so no figure shows (owner rule 2026-12-16).
  const price = above ? "Custom" : pick.minor ? fmt(pick.minor) : "Free";
  const lo = s.edges[part]!;
  const hi = s.edges[part + 1]!;
  const range =
    part === 0 ? `Under ${short(hi)}` : above ? `Over ${short(lo)}` : `${short(lo)} – ${short(hi)}`;
  return {
    volumeMinor: volume,
    volume: above ? `Over ${short(lo)}` : short(volume),
    part,
    fill,
    lo: short(lo),
    hi: short(hi),
    range,
    limitTop: short(s.bands.at(-1)!),
    pick,
    price,
  };
});

/** Input events arrive faster than frames: keep the last one and apply it once per frame. */
function onFrame<T>(apply: (v: T) => void) {
  let raf = 0;
  let next: T;
  return (v: T) => {
    next = v;
    if (!raf)
      raf = requestAnimationFrame(() => {
        raf = 0;
        apply(next);
      });
  };
}
const onSlide = onFrame<number>((v) => (slider.value = v));

/** Every billing amount on the finder, in one short style ("$2.5M", "₹25L"). */
const short = (minor: number) => shortMoney(minor, currency.value);

/**
 * The marks along the slider, on the thumb's travel (13px in from each end): each fee over its own
 * part, each limit under the line between two parts. The track's parts fill up to the thumb.
 */
const marks = computed(() => {
  const s = scale.value;
  const f = finder.value;
  if (!s || !f) return null;
  const at = (p: number) => `calc(13px + (100% - 26px) * ${p})`;
  const fees = ["Free", ...steps.value.map((x) => fmt(x.minor)), "Custom"];
  const last = s.parts - 1;
  return {
    fees: fees.map((label, k) => ({ label, left: at((k + 0.5) / s.parts), on: k === f.part })),
    limits: [s.free, ...s.bands].map((v, j) => ({ label: short(v), left: at((j + 1) / s.parts) })),
    parts: fees.map((_, k) => ({
      past: k < f.part,
      on: k === f.part,
      width: k < f.part ? 100 : k === f.part ? Math.round(f.fill * 1000) / 10 : 0,
    })),
    // On a phone one label names the range, under its part (held inside the card at the ends).
    rangeAt:
      f.part === 0
        ? { left: "0", transform: "none" }
        : f.part === last
          ? { left: "100%", transform: "translateX(-100%)" }
          : { left: at((f.part + 0.5) / s.parts) },
  };
});

/**
 * The percentage fee to compare with: a common published rate for percentage-priced billing
 * software (owner decision 2026-12-13; sourced in COMPARISON_SOURCES.md). Shown as plain text, and
 * only where our fixed fee comes out lower (owner decision 2026-12-16).
 */
const MARKET_RATE = 0.7;
const compare = computed(() => {
  const f = finder.value;
  if (!f) return null;
  const share = Math.round((f.volumeMinor * MARKET_RATE) / 100);
  const ours = f.pick.minor;
  return {
    rate: `${MARKET_RATE}%`,
    share: fmt(share),
    gap: ours > 0 && share > ours && !f.pick.above ? fmt((share - ours) * 12) : "",
  };
});

/* The plan finder's result, for the exit offer: only once the reader used the finder. */
const kit = useGrowthKit();
const finderUsed = ref(false);
watch(slider, () => (finderUsed.value = true));
// A link that carries the finder's numbers counts as used: the reader (or a colleague) set them.
const route = useRoute();
onMounted(() => {
  if (route.query.volume != null) finderUsed.value = true;
});
watchEffect(() => {
  const f = finder.value;
  if (!finderUsed.value || !f) return;
  const rows: KitResult["rows"] = [
    {
      name: f.pick.minor ? "Two Minute Billing" : "Free plan",
      value: `${fmt(f.pick.minor)} a month`,
      us: true,
    },
  ];
  const c = compare.value;
  if (c) rows.push({ name: `A ${c.rate} share of revenue`, value: `${c.share} a month` });
  kit.state.value.result = {
    label: `At ${f.volume} billed a month`,
    rows,
    note: c?.gap
      ? `With our fixed monthly fee, you keep ${c.gap} a year in your business.`
      : undefined,
  };
});

/** What every step includes, under the price. */
const included: { text: string; to?: string }[] = [
  { text: "Plans, coupons, and usage-based pricing", to: "/product/subscriptions" },
  { text: "Invoices, credit notes, and tax", to: "/product/invoicing" },
  { text: "Checkout and customer portal", to: "/product/checkout-portal" },
  { text: "Payment recovery", to: "/product/recovery" },
  { text: "MRR, churn, and cohort reports", to: "/product/reporting" },
  { text: "AI assistant", to: "/product/ai-assistant" },
  { text: "An API for every screen" },
  { text: "Your own payment gateway", to: "/integrations" },
];
const agreementPoints = [
  "Annual billing or invoicing terms",
  "Free billing migration",
  "Enterprise support on request",
];

/* ---------- Every plan includes ---------- */

/** Grouped once; the tone says what a group is about (cyan = running billing, lime = money won). */
const groups = [
  {
    title: "Plans and pricing",
    icon: "i-lucide-layers",
    tone: "billing",
    items: [
      "Plans, add-ons, one-time products and coupons",
      "Eight pricing models, including tiered and metered usage",
      "Trials, proration and scheduled changes",
    ],
  },
  {
    title: "Invoices and tax",
    icon: "i-lucide-file-text",
    tone: "billing",
    items: [
      "Invoices and credit notes with branded PDFs",
      "US sales tax by state, VAT reverse charge and GST, on each line",
    ],
  },
  {
    title: "Payments and checkout",
    icon: "i-lucide-credit-card",
    tone: "billing",
    items: [
      "All 12 gateways, several per business",
      "Hosted checkout, buy links and a pricing page",
      "A customer portal",
    ],
  },
  {
    title: "Payment recovery",
    icon: "i-lucide-rotate-ccw",
    tone: "growth",
    items: ["Smart retries", "A backup card", "Recovery emails"],
  },
  {
    title: "Reports",
    icon: "i-lucide-chart-column",
    tone: "growth",
    items: ["MRR, churn and cohorts", "An analytics API"],
  },
  {
    title: "AI assistant",
    icon: "i-lucide-sparkles",
    tone: "plain",
    items: ["Included use every month", "Or your own AI key"],
  },
  {
    title: "For developers",
    icon: "i-lucide-code",
    tone: "plain",
    items: ["An API for every dashboard screen", "Test mode with a movable clock"],
  },
  {
    title: "Your team",
    icon: "i-lucide-shield-check",
    tone: "plain",
    items: ["Roles and an audit log", "Passkeys and two-factor sign-in"],
  },
] as const;

/* ---------- Cloud or self-hosted: the rows that differ most, side by side ---------- */

const ways = computed(() => {
  const first = steps.value[0];
  return {
    cloudTag: first ? `Free, then from ${fmt(first.minor)} a month` : "Free to start",
    selfTag: "Free · AGPL-3.0",
    rows: [
      ["Who runs it", "We do", "You do, on your servers"],
      ["Upgrades", "Applied for you", "You apply new releases"],
      [
        "Billy",
        "Included use each month, or your own AI key",
        "Your own model key, or a local model",
      ],
      ["Support", "Included", "Enterprise support on request"],
    ],
  };
});

/* ---------- FAQ: eight questions, the same text on the page and in the FAQ schema ---------- */

/** The figures the answers quote, from the catalogue. */
const step1 = computed(() => (steps.value[0] ? fmt(steps.value[0].minor) : ""));
const topBand = computed(() => (topStep.value?.band != null ? fmt(topStep.value.band) : ""));

interface FaqEntry {
  label: string;
  content: string;
  link?: { text: string; to: string };
}
const faq = computed<FaqEntry[]>(() => [
  {
    label: "How is my price set each month?",
    content: `Your last full calendar month of billing sets the price you pay in advance for the next month. If your billing moves into a higher billing range, your fee rises automatically the following month. For your first paid month, we use what you’ve billed so far that month, with a minimum price of ${step1.value}.`,
  },
  {
    label: "Is the free plan really free?",
    content: `Yes, Two Minute Billing is free if you bill under ${freeBand.value} a month. You get every feature in live mode, with no time limit and no credit card required.`,
  },
  {
    label: "What happens if I bill more than the Free plan covers?",
    content:
      "Your customers are still billed. The Billing page asks you to start the paid plan. If you stay above the Free limit, we can make your dashboard read-only until you start the paid plan. Your customers continue to be billed even while the dashboard is read-only.",
  },
  {
    label: `What if I bill more than ${topBand.value} a month?`,
    content: `Above ${topBand.value} a month, we agree on pricing with you directly. Your subscriptions and invoices keep running while we work out the terms. Contact us to get started and ask about annual billing or invoicing terms, a free billing migration, and enterprise support.`,
  },
  {
    label: "Does the price include payment processing fees?",
    content:
      "No. Your payment gateway charges its own card and ACH fees on your own gateway account, as it does today. Two Minute Billing charges only the fixed monthly fee.",
    link: { text: "your own gateway account", to: "/integrations" },
  },
  {
    label: "Do you take a percentage of my revenue, or a fee per transaction?",
    content:
      "No. You pay the fee for your billing range. Your payment gateway charges its own fees as it does today.",
  },
  {
    label: "Do I choose a plan when I sign up?",
    content:
      "No. Everyone starts on Free. When you’re ready, start the paid plan in one click in Settings → Billing. Your billing volume sets your price automatically. Cancel in the billing portal to return to Free.",
  },
  {
    label: "Is there a setup fee?",
    content: "No. You pay the fixed monthly fee and nothing to set up.",
  },
]);
/** An answer split around its link: [before, link, after]. */
function parts(it: FaqEntry): [string, FaqEntry["link"], string] {
  const i = it.link ? it.content.indexOf(it.link.text) : -1;
  if (!it.link || i < 0) return [it.content, undefined, ""];
  return [it.content.slice(0, i), it.link, it.content.slice(i + it.link.text.length)];
}

/**
 * Offers in the schema come from the same live catalogue read as the staircase, in the
 * visitor's currency, at full price: a temporary campaign never enters the price data.
 */
const offers = computed<SchemaOffer[]>(() => [
  {
    name: "Free plan",
    price: "0",
    priceCurrency: currency.value,
    description: `Free while you bill less than ${freeBand.value} a month. Every feature.`,
  },
  ...steps.value
    .filter((x) => x.band != null)
    .map((x) => ({
      name: `Up to ${fmt(x.band!)} billed a month`,
      price: (x.minor / 100).toFixed(2),
      priceCurrency: currency.value,
      billingDuration: "P1M" as const,
    })),
]);

useMarketingSeo({
  title: "Subscription billing software pricing",
  crumb: "Pricing",
  description: `Pay a fixed monthly fee for your billing range. Get every feature with no revenue share. Free while you bill less than ${freeBand.value} a month.`,
  og: STATIC_OG["/pricing"]!,
  faq: faq.value,
  offers,
});

/** The offer every main button carries, and the dialogs' points (MkKit). */
const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);
const points = [
  "Every feature, in live mode, in every billing range",
  "Your own payment gateway account, so the money goes straight to you",
  "A fixed monthly fee for your billing range, never a share of revenue",
];
/** What each fold is about, for the exit offer's "You read the most about ...". */
const topics = {
  hero: "the prices",
  proof: "what is included",
  faq: "the pricing questions",
};
/** The page's last change (the byline's date), as the check date of its tables. */
const pageDates = useState<{ path: string; m?: string } | null>("tm-page-seo");
const checked = computed(() => pageDates.value?.m?.slice(0, 10));
</script>

<template>
  <div class="pr">
    <!-- 1. Hero: the answer, then Cloud (the calculator) beside the agreement above the top step -->
    <MkFold name="hero" surface="plain" job="hook" still class="mk-hero pr-hero">
      <UContainer>
        <div class="pr-hero-meta">
          <MkBreadcrumbs />
          <MkByline class="mt-3" />
        </div>
        <h1 class="pr-h1 text-highlighted">Your monthly price depends on how much you bill.</h1>
        <p class="pr-lede">
          Two Minute Billing is billing software for subscription businesses. You pay nothing if
          your monthly billing is under {{ freeBand }}. Above that, how much you bill sets your
          fixed monthly fee<template v-if="step1">, starting at {{ step1 }}</template
          >. Every feature is included, even when it’s free. Two Minute Billing charges no
          per-invoice fee and takes no share of your revenue.
        </p>

        <div
          v-if="finder && marks && compare && data?.available && steps.length"
          id="plans"
          class="pr-plans"
          data-cta-location="pricing_steps"
        >
          <section class="pr-plan" :class="{ 'pr-plan-on': !finder.pick.above }">
            <h2 class="pr-plan-name">Two Minute Billing Cloud</h2>
            <MkHint
              id="pricing-finder"
              text="Move to your volume"
              controls="#pr-volume"
              class="pr-volume-hint"
            />
            <div class="pr-q" data-md="skip">
              <label for="pr-volume">How much do you bill monthly?</label>
              <output for="pr-volume">{{ finder.volume }}</output>
            </div>
            <div class="pr-marks pr-fees" aria-hidden="true" data-md="skip">
              <span
                v-for="m in marks.fees"
                :key="m.label"
                :class="{ 'pr-on': m.on }"
                :style="{ left: m.left }"
                >{{ m.label }}</span
              >
            </div>
            <div class="pr-track" data-md="skip">
              <div class="pr-parts" aria-hidden="true">
                <i
                  v-for="(p, k) in marks.parts"
                  :key="k"
                  :class="{ 'pr-past': p.past, 'pr-on': p.on }"
                  ><b :style="{ width: `${p.width}%` }"
                /></i>
              </div>
              <input
                id="pr-volume"
                class="pr-slider"
                type="range"
                min="0"
                max="1000"
                :value="slider"
                :aria-valuetext="`${finder.volume} a month. Billing range ${finder.range}: ${finder.price}${finder.pick.minor && !finder.pick.above ? ' a month' : ''}`"
                @input="onSlide(Number(($event.target as HTMLInputElement).value))"
              />
            </div>
            <div class="pr-marks pr-limits" aria-hidden="true" data-md="skip">
              <span
                v-for="m in marks.limits"
                :key="m.label"
                class="pr-limit"
                :style="{ left: m.left }"
                >{{ m.label }}</span
              >
              <span class="pr-range" :style="marks.rangeAt">{{ finder.range }}</span>
            </div>

            <p class="pr-price" aria-live="polite">
              <b>{{ finder.price }}</b>
              <span v-if="finder.pick.minor && !finder.pick.above">a month</span>
            </p>
            <p class="pr-share">
              <template v-if="!finder.pick.minor"
                >Free while you bill less than {{ finder.hi }} a month.</template
              >
              <template v-else-if="finder.pick.above"
                >Billing over {{ finder.lo }} a month?
                <a href="#pr-agreement">See Agreement</a></template
              >
              <template v-else
                >Your monthly billing range is {{ finder.lo }} to {{ finder.hi }}.</template
              >
            </p>
            <p class="pr-cmp" aria-live="polite">
              <template v-if="!finder.pick.minor"
                >Once you bill {{ finder.hi }} a month, your fixed monthly fee starts at
                {{ step1 }}.</template
              >
              <template v-else-if="finder.pick.above"
                >Tell us how much you bill monthly. We’ll quote a fixed monthly fee.</template
              >
              <template v-else-if="compare.gap"
                >A tool that charges {{ compare.rate }} of what you bill would cost
                {{ compare.share }} a month.
                <span class="pr-gap"
                  >You’d save <b>{{ compare.gap }}</b> a year with us.</span
                ></template
              >
              <template v-else>Your fee stays the same throughout this billing range.</template>
            </p>

            <ul class="pr-incl pr-checks">
              <li v-for="i in included" :key="i.text">
                <MkLink v-if="i.to" :to="i.to" :preview="false">{{ i.text }}</MkLink>
                <template v-else>{{ i.text }}</template>
              </li>
            </ul>
            <p v-if="offer" class="pr-bfline">
              {{ offer.name }}: {{ headline }}% off your first year.
            </p>
            <div class="pr-cta">
              <template v-if="finder.pick.above">
                <UButton to="/contact?topic=Enterprise" size="xl" class="pr-contact"
                  >Contact us</UButton
                >
                <p class="mk-cta-reason">
                  Above {{ finder.lo }} a month, we agree on the fee and terms with you.
                </p>
              </template>
              <template v-else>
                <MkCtaButton place="hero" />
                <p class="mk-cta-reason">{{ reason }}</p>
              </template>
            </div>
          </section>

          <section
            id="pr-agreement"
            class="pr-plan pr-agree"
            :class="{ 'pr-plan-on': finder.pick.above }"
          >
            <h2 class="pr-plan-name">Agreement</h2>
            <p class="pr-agree-big">Custom</p>
            <p class="pr-agree-d">
              For businesses that bill over {{ finder.limitTop }} a month or need different payment
              terms.
            </p>
            <ul class="pr-agree-list pr-checks">
              <li v-for="i in agreementPoints" :key="i">{{ i }}</li>
            </ul>
            <UButton
              to="/contact?topic=Enterprise"
              color="neutral"
              variant="outline"
              size="xl"
              block
              class="pr-agree-btn"
            >
              Contact us
            </UButton>
          </section>
        </div>
        <div v-else class="pr-plans pr-fail">
          We could not load the plan prices. Reload the page to try again.
        </div>
        <p class="pr-foot">
          Prices in {{ currency }} before tax. Start the paid plan in Settings → Billing.
          <MkLink to="/product/ai-assistant">Billy is the AI assistant in your dashboard</MkLink>.
        </p>
      </UContainer>
    </MkFold>

    <!-- 2. Proof: every feature, what the price covers, Cloud or self-hosted -->
    <MkFold id="includes" name="proof" surface="tint" job="prove" :data-checked="checked">
      <UContainer>
        <div class="pr-head">
          <p class="mk-kicker">What’s included</p>
          <h2 class="mk-h2 text-highlighted">Every feature, even on Free</h2>
          <p class="text-muted">
            Your monthly price adjusts automatically based on how much you bill. You get the same
            features in every billing range.
            <MkLink to="/product/subscriptions">See how subscriptions work</MkLink>.
          </p>
        </div>
        <div class="pr-groups">
          <div v-for="g in groups" :key="g.title" class="pr-grp">
            <span class="pr-ico" :class="`pr-ico-${g.tone}`"><UIcon :name="g.icon" /></span>
            <h3>{{ g.title }}</h3>
            <ul>
              <li v-for="i in g.items" :key="i">{{ i }}</li>
            </ul>
          </div>
        </div>

        <div class="pr-proof-row">
          <div id="covers" class="pr-card">
            <p class="mk-kicker">What the price covers</p>
            <h3 class="pr-card-h">What you pay us, and what you pay your gateway</h3>
            <div class="mk-table-box" role="region" aria-labelledby="pr-covers-cap" tabindex="0">
              <table class="pr-mini">
                <caption id="pr-covers-cap" class="pr-vh">
                  What Two Minute Billing charges, and what your payment gateway charges
                </caption>
                <thead>
                  <tr>
                    <th scope="col">We charge</th>
                    <th scope="col">Your gateway charges</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>A fixed monthly fee for your billing range</td>
                    <td>
                      Its own card and ACH fees, on
                      <MkLink to="/integrations">the gateway account you already use</MkLink>
                    </td>
                  </tr>
                  <tr>
                    <td>Nothing per invoice and nothing as a share of revenue</td>
                    <td>Its fees for disputes and refunds, where it charges them</td>
                  </tr>
                  <tr>
                    <td>No setup fee and no add-on modules</td>
                    <td>The same prices it charges you today: we add nothing to them</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p class="pr-note">
              Tax: Two Minute Billing works out
              <MkLink to="/product/tax">US sales tax by state</MkLink>, VAT and GST on every invoice
              line. You or your accountant file and remit it; we do not.
            </p>
          </div>

          <div id="ways" class="pr-card">
            <p class="mk-kicker">Cloud or self-hosted</p>
            <h3 class="pr-card-h">The same engine either way</h3>
            <p class="pr-note">
              The difference is who keeps it running. The engine is
              <MkLink to="/open-source">open source under the AGPL-3.0</MkLink>.
            </p>
            <div class="mk-table-box" role="region" aria-label="Cloud or self-hosted" tabindex="0">
              <table class="pr-mini pr-ways">
                <thead>
                  <tr>
                    <td />
                    <th scope="col">
                      Cloud<small>{{ ways.cloudTag }}</small>
                    </th>
                    <th scope="col">
                      Self-hosted<small>{{ ways.selfTag }}</small>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="[k, c, s] in ways.rows" :key="k">
                    <th scope="row">{{ k }}</th>
                    <td>{{ c }}</td>
                    <td>{{ s }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="flex flex-wrap gap-2">
              <UButton to="/open-source" color="neutral" variant="outline">
                About self-hosting
              </UButton>
            </div>
          </div>
        </div>
      </UContainer>
    </MkFold>

    <!-- 3. FAQ: eight questions, always open, two columns -->
    <MkFold id="faq" name="faq" surface="plain" job="answer">
      <UContainer>
        <h2 class="mk-h2 text-highlighted">Pricing questions</h2>
        <div class="pr-faq">
          <div v-for="it in faq" :key="it.label">
            <h3>{{ it.label }}</h3>
            <p>
              {{ parts(it)[0]
              }}<MkLink v-if="parts(it)[1]" :to="parts(it)[1]!.to" :preview="false">{{
                parts(it)[1]!.text
              }}</MkLink
              >{{ parts(it)[2] }}
            </p>
          </div>
        </div>
      </UContainer>
    </MkFold>

    <!-- 4. Close: the sign-up, and the agreement above the top step -->
    <MkFold name="close" surface="geo-grid" job="act" class="pr-close-fold">
      <UContainer>
        <div class="pr-close">
          <div>
            <h2 class="mk-h2 text-highlighted">Start billing on your own gateway</h2>
            <p class="pr-close-d">
              No credit card to start. Each billing range has a fixed monthly fee. We never take a
              share of your revenue.
            </p>
            <div class="pr-calc-btns">
              <MkCtaButton place="close" />
              <UButton :to="DEMO_CTA.to" color="neutral" variant="ghost" size="xl">{{
                DEMO_CTA.label
              }}</UButton>
            </div>
            <p class="mk-cta-reason">{{ reason }}</p>
          </div>
          <div class="pr-close-ent">
            <p>
              Bill over {{ topBand }} a month or need yearly or invoicing terms? Contact us about an
              agreement. On Cloud, we move your billing for free. You can
              <MkLink to="/help/guides/import-your-data" :preview="false"
                >check every row before you import</MkLink
              >.
            </p>
            <UButton
              to="/contact?topic=Enterprise"
              color="neutral"
              variant="outline"
              trailing-icon="i-lucide-arrow-right"
            >
              Contact us
            </UButton>
          </div>
        </div>
      </UContainer>
    </MkFold>

    <!-- The kit: sticky bar, call dialog, exit offer, link previews. -->
    <MkKit
      title="Start billing on your own gateway"
      :reason="reason"
      :points="points"
      :topics="topics"
    />
  </div>
</template>

<style scoped src="../assets/css/pages/pricing.css"></style>
