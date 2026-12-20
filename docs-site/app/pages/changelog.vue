<script setup lang="ts">
/**
 * The public changelog: the same notes customers read in the dashboard's What's New, generated
 * into `data/releases.json` by `scripts/gen-changelog.ts` before each build.
 */
import releases from "../../data/releases.json";
import MkLink from "~/components/marketing/MkLink.vue";
import MkBreadcrumbs from "~/components/marketing/MkBreadcrumbs.vue";
import MkByline from "~/components/marketing/MkByline.vue";
import MkCta from "~/components/marketing/MkCta.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkKit from "~/components/marketing/MkKit.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

const TONE: Record<string, "success" | "info" | "warning" | "neutral"> = {
  Feature: "neutral",
  Improvement: "info",
  Fix: "success",
  Performance: "neutral",
  Security: "warning",
};

const fmt = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

const offers = await useCatalogOffers();
const freeBand = await useFreeBand();
const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);
const points = [
  "Every feature is available in live mode, even when you pay nothing.",
  "Card numbers stay with your own payment gateway",
  "Every change in the audit log, with a name next to it",
];
const topics = { releases: "the releases" };

useMarketingSeo({
  title: "Changelog: product updates",
  crumb: "Changelog",
  description:
    "Every Two Minute Billing release, newest first: new features, improvements, fixes and security updates to subscription billing, invoicing and payments.",
  og: {
    headline: "Changelog",
    title: "What shipped in Two Minute Billing",
    description: "New features, improvements and fixes, newest first.",
  },
  offers,
});
</script>

<template>
  <div>
    <MkFold
      name="hero"
      surface="geo-grid"
      job="hook"
      still
      class="mk-hero border-b border-default py-6!"
    >
      <UContainer>
        <MkBreadcrumbs />
        <MkByline class="mt-3" />
        <h1 class="mk-h1 mt-4 text-highlighted">What is new in Two Minute Billing</h1>
        <p class="mt-5 max-w-2xl text-lg text-muted">
          The Two Minute Billing changelog lists every release, newest first: new features,
          improvements, fixes, performance work and security updates to
          <MkLink to="/product/subscriptions">subscription billing</MkLink>, invoicing and payments.
          It is for the teams that run billing on it, and the same notes appear in the dashboard
          under What's new.
        </p>
      </UContainer>
    </MkFold>

    <MkFold name="releases" surface="tint" job="read">
      <UContainer>
        <ol class="mx-auto max-w-3xl space-y-10">
          <li
            v-for="r in releases"
            :id="r.slug"
            :key="r.slug"
            class="grid gap-3 border-b border-default pb-12 last:border-0 last:pb-0 md:grid-cols-[10rem_1fr] md:gap-8"
          >
            <div class="text-sm text-muted">
              <time :datetime="r.date">{{ fmt(r.date) }}</time>
            </div>
            <article>
              <div class="flex flex-wrap items-center gap-2">
                <UBadge
                  :color="TONE[r.type] ?? 'neutral'"
                  variant="subtle"
                  :class="{ 'mk-badge-new': r.type === 'Feature' }"
                  >{{ r.type }}</UBadge
                >
                <span v-if="r.tags?.length" class="text-sm text-muted">{{
                  r.tags.join(" · ")
                }}</span>
              </div>
              <h2 class="mt-3 text-xl font-medium text-highlighted">
                <a :href="`#${r.slug}`" class="hover:underline">{{ r.title }}</a>
              </h2>
              <!-- Notes are written with ## headings; they sit under the release's own h2. -->
              <MDC
                :value="r.body.replace(/^## /gm, '### ')"
                class="mk-notes prose-sm mt-3 break-words text-toned [&_code]:break-all [&_li]:mt-1 [&_ul]:list-disc [&_ul]:pl-5 [&_h3]:mt-6 [&_h3]:text-base [&_h3]:font-semibold"
              />
            </article>
          </li>
        </ol>
      </UContainer>
    </MkFold>

    <MkCta
      place="close"
      title="Bill on your own gateway, free to start"
      accent="free"
      :description="`Every feature is available in live mode, even when you pay nothing.. Free while you bill less than ${freeBand} a month, then a fixed monthly fee.`"
      :secondary="{ label: 'Contact us', to: '/contact' }"
      shot="/product/invoice-detail-2026-11-11"
      data-fold="close"
      data-surface="plain"
      data-job="act"
    />

    <MkKit title="Bill on your own gateway" :reason="reason" :points="points" :topics="topics" />
  </div>
</template>

<style scoped>
.mk-notes :deep(h3) {
  color: var(--ui-text-highlighted);
}
</style>
