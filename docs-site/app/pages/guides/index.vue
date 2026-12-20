<script setup lang="ts">
/**
 * The guides index, laid out like the blog index: a plain title, the lead guide as a featured
 * card with its cover, the rest as a list, then the newest blog posts. No product is named;
 * named options live on /compare. Brief: tmbilling-growth deliverables/guide-* (2026-12-13).
 */
import BlogChip from "~/components/blog/BlogChip.vue";
import BlogCover from "~/components/blog/BlogCover.vue";
import MkBreadcrumbs from "~/components/marketing/MkBreadcrumbs.vue";
import MkCta from "~/components/marketing/MkCta.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkKit from "~/components/marketing/MkKit.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

const freeBand = await useFreeBand();
const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);

/** What each guide adds to GUIDES (site.ts): its blog topic, its tool and its date. */
const meta: Record<string, { category: string; tool: string; date: string; short: string }> = {
  "/guides/prorated-billing": {
    category: "Pricing and proration",
    tool: "Calculator",
    date: "2026-12-13",
    short: "Proration",
  },
  "/guides/choose-billing-software": {
    category: "Subscriptions",
    tool: "Checklist",
    date: "2026-12-13",
    short: "Choosing software",
  },
  "/guides/billing-software-cost": {
    category: "Pricing and proration",
    tool: "Calculator",
    date: "2026-12-13",
    short: "Cost",
  },
};

// The prorated guide leads: it answers the most searched question of the three.
const order = [
  "/guides/prorated-billing",
  "/guides/choose-billing-software",
  "/guides/billing-software-cost",
];
const guides = order.map((to) => ({ ...GUIDES.find((g) => g.to === to)!, ...meta[to]! }));
const featured = guides[0]!;
const rest = guides.slice(1);

const cover = {
  tone: "neutral",
  coverTitle: "Prorated billing",
  cardLabel: "Upgrade on day 16 of 30",
  rows: [
    { label: "Unused time, old plan", amount: "−$30.00" },
    { label: "New plan, rest of month", amount: "$75.00" },
  ],
  value: "$45.00",
  pill: "Due now",
};

const { data: posts } = await useBlogPosts();
const fromBlog = computed(() => posts.value.slice(0, 3));

const faq = [
  {
    label: "Who are the guides for?",
    content:
      "People who run subscription billing: founders, finance leads and developers at software, AI and ecommerce businesses. Each guide answers one question first, then gives you a tool to use.",
  },
  {
    label: "Do the calculators send my numbers anywhere?",
    content:
      "No. The checklist and both calculators run in your browser. We do not send the numbers you enter to our servers. They stay in the page address, so you can share a link to your result.",
  },
  {
    label: "Do the guides name other billing products?",
    content:
      "No. They describe price models and features by shape. To see named products side by side, read the comparisons.",
    link: { text: "the comparisons", to: "/compare" },
  },
];

useMarketingSeo({
  title: "Subscription billing guides",
  crumb: "Guides",
  description:
    "Plain-language guides on subscription billing: how to choose billing software, what it costs and how proration works, each with a checklist or calculator.",
  og: {
    headline: "Guides",
    title: "Subscription billing guides",
    description: "Choosing, costing and proration, with tools.",
  },
  faq,
});

const points = [
  "Every feature is available in live mode, even when you pay nothing.",
  "Your own payment gateway account, so the money goes straight to you",
  "Your monthly price varies by billing range. We never take a share of revenue.",
];
const topics = { guides: "the guides", faq: "the guide questions" };
</script>

<template>
  <div>
    <section class="mk-hero border-b border-default" data-fold="hero" data-surface="plain">
      <UContainer class="pt-6 pb-10 lg:pt-8">
        <MkBreadcrumbs />
        <h1 class="mk-h1 mt-6 max-w-[52rem] text-highlighted">Subscription billing guides</h1>
        <p class="mt-5 max-w-[42.5rem] text-lg leading-relaxed text-pretty text-muted">
          Plain-language guides for people who run subscription billing. Each one answers its
          question first, then gives you a checklist or a calculator to use.
        </p>
        <nav aria-label="Guides" class="mt-7 flex flex-wrap items-center gap-2">
          <span class="gi-pill on" aria-current="page">All guides</span>
          <NuxtLink v-for="g in guides" :key="g.to" :to="g.to" class="gi-pill">
            {{ g.short }}
          </NuxtLink>
          <NuxtLink
            to="/blog"
            class="ml-auto inline-flex min-h-9 items-center gap-1.5 text-sm text-muted hover:text-primary"
          >
            <UIcon name="i-lucide-newspaper" class="size-3.5" />
            Blog
          </NuxtLink>
        </nav>
      </UContainer>
    </section>

    <section id="guides" data-fold="guides" data-surface="plain">
      <UContainer class="pt-12 pb-4">
        <NuxtLink
          :to="featured.to"
          class="mk-card group flex-row! flex-wrap items-center gap-8 p-6"
        >
          <div class="min-w-0 flex-[1_1_380px] p-2">
            <div class="flex flex-wrap items-center gap-2.5 text-sm text-dimmed">
              <BlogChip :category="featured.category" />
              <span>Guide · {{ featured.tool }}</span>
            </div>
            <h2 class="gi-feature-title mt-4 text-highlighted group-hover:text-primary">
              {{ featured.label }}
            </h2>
            <p class="mt-3.5 leading-relaxed text-muted">{{ featured.description }}</p>
            <p class="mt-4 text-sm text-dimmed">
              Two Minute Billing team ·
              <time :datetime="featured.date">{{ blogDate(featured.date) }}</time>
            </p>
            <p
              class="mt-5 inline-flex items-center gap-1 text-[0.9375rem] font-medium text-primary"
            >
              Read the guide
              <UIcon name="i-lucide-arrow-right" class="size-4" />
            </p>
          </div>
          <div class="min-w-0 flex-[1_1_420px]">
            <BlogCover :cover="cover" :category="featured.category" brand="Guides" />
          </div>
        </NuxtLink>
      </UContainer>

      <UContainer class="pt-10 pb-6">
        <h2 class="mb-2 text-[1.375rem] font-medium! text-highlighted">More guides</h2>
        <ul class="border-t border-default">
          <li v-for="g in rest" :key="g.to" class="border-b border-default">
            <NuxtLink
              :to="g.to"
              class="group flex flex-wrap items-baseline gap-x-6 gap-y-1.5 py-4.5"
            >
              <time :datetime="g.date" class="flex-[0_0_8.5rem] text-sm text-dimmed">
                {{ blogDate(g.date) }}
              </time>
              <span class="min-w-0 flex-[999_1_420px]">
                <span
                  class="block text-[1.0625rem] font-medium text-highlighted group-hover:text-primary"
                >
                  {{ g.label }}
                </span>
                <span class="mt-1 block text-sm text-muted">{{ g.description }}</span>
              </span>
              <BlogChip :category="g.category" class="text-xs!" />
              <span class="flex-[0_0_5.5rem] text-right text-sm text-dimmed">{{ g.tool }}</span>
            </NuxtLink>
          </li>
        </ul>
      </UContainer>
    </section>

    <section v-if="fromBlog.length" class="mk-tint mt-10" data-fold="blog" data-surface="tint">
      <UContainer class="py-14">
        <h2 class="mk-h3 text-highlighted">From the blog</h2>
        <p class="mt-2.5 text-muted">Shorter posts on the same subjects, newest first.</p>
        <div class="mt-7 grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-4">
          <NuxtLink
            v-for="p in fromBlog"
            :key="p.path"
            :to="p.path"
            class="group rounded-xl border border-default bg-(--mk-card) p-5"
            :class="blogToneClass(blogCategory(p.category)?.tone)"
          >
            <span class="text-sm font-semibold text-(--mk-mark-text)">{{ p.category }}</span>
            <span class="mt-2.5 block font-medium text-highlighted group-hover:text-primary">
              {{ p.title }}
            </span>
            <span class="mt-2 block text-sm text-muted">{{ p.description }}</span>
          </NuxtLink>
        </div>
      </UContainer>
    </section>

    <MkFaq
      id="faq"
      box
      wide
      :items="faq"
      title="Guide questions"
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
      data-surface="plain"
      data-job="act"
    />

    <MkKit
      title="Start billing on your own gateway"
      :reason="reason"
      :points="points"
      :topics="topics"
    />
  </div>
</template>

<style scoped>
.gi-pill {
  display: inline-flex;
  align-items: center;
  min-height: 2.25rem;
  padding: 0.375rem 0.875rem;
  border-radius: 999px;
  border: 1px solid var(--ui-border);
  font-size: 0.875rem;
  color: var(--ui-text-toned);
  transition:
    border-color 0.15s ease,
    color 0.15s ease;
}
a.gi-pill:hover {
  border-color: var(--mk-spoke);
  color: var(--ui-text-highlighted);
}
.gi-pill.on {
  border-color: transparent;
  background: var(--mk-accent-soft);
  color: var(--mk-accent);
  font-weight: 600;
}
.gi-feature-title {
  font-size: 1.625rem;
  line-height: 1.15;
  font-weight: 500;
  letter-spacing: -0.02em;
  text-wrap: balance;
  transition: color 0.15s ease;
}
@media (min-width: 640px) {
  .gi-feature-title {
    font-size: 2rem;
  }
}
</style>
