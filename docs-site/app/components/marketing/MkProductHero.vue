<script setup lang="ts">
/**
 * The first fold of a product page: breadcrumb, byline, the H1 and its 40-60 word answer on the
 * left, the page's own illustration (default slot) on the right. The `proof` slot holds the
 * page's own short block under the answer; the sign-up button carries the reason line.
 * `lede` takes `[words](/path)` links (MkProse).
 */
import MkBreadcrumbs from "./MkBreadcrumbs.vue";
import MkByline from "./MkByline.vue";
import MkCtaButton from "./MkCtaButton.vue";
import MkFold from "./MkFold.vue";
import MkProse from "./MkProse.vue";

defineProps<{ h1: string; lede: string; reason: string }>();
</script>

<template>
  <MkFold name="hero" surface="plain" job="hook" still class="mk-hero ph">
    <UContainer class="ph-grid">
      <div class="ph-text">
        <MkBreadcrumbs />
        <MkByline class="mt-3" />
        <h1 class="mk-h1 mt-4 text-highlighted">{{ h1 }}</h1>
        <p class="ph-lede"><MkProse :text="lede" /></p>
        <slot name="proof" />
        <MkCtaButton place="hero" :reason="reason" class="ph-cta items-start" />
      </div>
      <div class="ph-pic">
        <slot />
      </div>
    </UContainer>
  </MkFold>
</template>

<style scoped>
.ph {
  padding-block: 1rem 1.75rem;
}
.ph-grid {
  display: grid;
  gap: 2rem;
}
@media (min-width: 1024px) {
  .ph {
    padding-block: 1.25rem 2rem;
  }
  .ph-grid {
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
    align-items: start;
    gap: 3.5rem;
  }
  /* Padding, not margin: both columns start on one line, the picture sits level with the H1. */
  .ph-pic {
    padding-top: 2.75rem;
  }
}
.ph-lede {
  margin-top: 1.25rem;
  max-width: 40rem;
  font-size: 1.125rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
  text-wrap: pretty;
}
.ph-cta {
  margin-top: 2rem;
  align-items: flex-start;
}
/* On a phone the picture follows the words at a smaller size, so the first fold stays within
   about one and a third screens. */
@media (max-width: 639px) {
  .ph-grid {
    gap: 1.25rem;
  }
  .ph-lede {
    margin-top: 1rem;
    font-size: 1.0625rem;
  }
  .ph-cta {
    margin-top: 1.25rem;
  }
  .ph-pic {
    width: 100%;
    max-width: 16.25rem;
    margin-inline: auto;
  }
}
</style>
