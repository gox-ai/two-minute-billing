<script setup lang="ts">
/**
 * The solutions hub: every solution page from SOLUTIONS (site.ts), in its menu group, so each
 * page has a parent to link up to. Copy by Codex from facts.md (2026-12-16).
 */
import MkByline from "~/components/marketing/MkByline.vue";
import MkBreadcrumbs from "~/components/marketing/MkBreadcrumbs.vue";
import MkCta from "~/components/marketing/MkCta.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkKit from "~/components/marketing/MkKit.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

const freeBand = await useFreeBand();
const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);

const intros: Record<string, string> = {
  "By region": "See which taxes and payment methods apply where you sell.",
  "By business model": "Find the billing setup that matches how you charge your customers.",
  "By team": "See how developers can automate billing and test renewals before going live.",
};
const groups = Object.keys(intros).map((name) => ({
  name,
  intro: intros[name]!,
  links: SOLUTIONS.filter((l) => l.group === name),
}));

const faq = [
  {
    label: "Do I pay extra for each solution?",
    content:
      "No. Your billing range determines your fixed monthly fee on Two Minute Billing Cloud. Every feature is included in every billing range.",
  },
  {
    label: "Can I use more than one solution if I sell SaaS in Europe and India?",
    content:
      "Yes. You can charge per seat or by usage and calculate VAT or GST on each invoice line. You or your accountant handle tax filing and payment.",
  },
  {
    label: "Can I keep my own payment gateway?",
    content:
      "Yes, if your own payment gateway is one of the 12 supported gateways. You can connect several gateways to the same business. Each gateway pays out directly to your bank.",
  },
  {
    label: "Can I try it for free?",
    content: `Yes. Two Minute Billing Cloud is free while you bill less than ${freeBand.value} a month. You get every feature, including live mode, with no time limit or credit card required.`,
  },
];

useMarketingSeo({
  title: "Subscription billing by region & model",
  crumb: "Solutions",
  description:
    "Explore subscription billing for SaaS, AI, and ecommerce. See how taxes and payments work in Europe, the United States, and India.",
  og: {
    headline: "Subscription billing solutions",
    title: "Subscription billing for your region and business model",
    description: "See how to bill customers where you sell, using your own payment gateway.",
  },
  faq,
});

const points = [
  "Every feature is available in live mode, even when you pay nothing.",
  "Your own payment gateway account, so the money goes straight to you",
  "Your monthly price varies by billing range. We never take a share of revenue.",
];
const topics = { solutions: "the solutions", faq: "the solution questions" };
</script>

<template>
  <div>
    <section class="mk-hero border-b border-default" data-fold="hero" data-surface="plain">
      <UContainer class="pt-6 pb-10 lg:pt-8">
        <MkBreadcrumbs />
        <h1 class="mk-h1 mt-6 max-w-[52rem] text-highlighted">
          Subscription billing by region or business model
        </h1>
        <p class="mt-5 max-w-[42.5rem] text-lg leading-relaxed text-pretty text-muted">
          Every page shows the same billing engine, with every feature included. Pick the page that
          matches where you sell, how you charge, or what your team needs.
        </p>
      </UContainer>
    </section>

    <section id="solutions" data-fold="solutions" data-surface="plain">
      <UContainer class="pt-12 pb-6">
        <div v-for="g in groups" :key="g.name" class="mb-12 last:mb-0">
          <h2 class="mk-h3 text-highlighted">{{ g.name }}</h2>
          <p class="mt-2 text-muted">{{ g.intro }}</p>
          <ul class="mt-6 grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-4">
            <li v-for="l in g.links" :key="l.to" class="flex">
              <NuxtLink :to="l.to" class="mk-card group w-full gap-3 p-5">
                <UIcon :name="l.icon!" class="size-5 text-(--mk-accent)" />
                <span class="font-medium text-highlighted group-hover:text-primary">
                  {{ l.label }}
                </span>
                <span class="text-sm leading-relaxed text-muted">{{ l.description }}</span>
              </NuxtLink>
            </li>
          </ul>
        </div>
      </UContainer>
    </section>

    <UContainer class="pt-10"><MkByline /></UContainer>
    <MkFaq
      id="faq"
      box
      wide
      :items="faq"
      title="Solution questions"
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
