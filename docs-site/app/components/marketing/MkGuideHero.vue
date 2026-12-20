<script setup lang="ts">
/**
 * The first fold of a guide: breadcrumb, byline, the H1 and its 40-60 word answer, an optional
 * scope line, the sign-up button, and the "In this guide" jump list beside them. `lede` and
 * `scope` take `[words](/path)` links (MkProse).
 */
import MkBreadcrumbs from "./MkBreadcrumbs.vue";
import MkByline from "./MkByline.vue";
import MkCtaButton from "./MkCtaButton.vue";
import MkFold from "./MkFold.vue";
import MkProse from "./MkProse.vue";

defineProps<{
  h1: string;
  lede: string;
  scope?: string;
  reason: string;
  toc: { id: string; label: string }[];
}>();
</script>

<template>
  <MkFold name="hero" surface="plain" job="hook" still class="mk-hero gh">
    <UContainer class="gh-grid">
      <div class="gh-text">
        <MkBreadcrumbs />
        <MkByline class="mt-3" />
        <h1 class="mk-h1 mt-4 text-highlighted">{{ h1 }}</h1>
        <p class="gh-lede"><MkProse :text="lede" /></p>
        <p v-if="scope" class="gh-scope"><MkProse :text="scope" /></p>
        <MkCtaButton place="hero" :reason="reason" class="gh-cta items-start" />
      </div>
      <nav class="gh-toc" aria-label="In this guide">
        <p class="mk-label">In this guide</p>
        <ol>
          <li v-for="t in toc" :key="t.id">
            <a :href="`#${t.id}`">{{ t.label }}</a>
          </li>
        </ol>
      </nav>
    </UContainer>
  </MkFold>
</template>

<style scoped>
.gh {
  padding-block: 1rem 1.25rem;
}
.gh-grid {
  display: grid;
  gap: 2rem;
}
@media (min-width: 1024px) {
  .gh {
    padding-block: 1.25rem 1.5rem;
  }
  .gh-grid {
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr);
    align-items: start;
    gap: 4rem;
  }
  .gh-toc {
    margin-top: 2.75rem;
  }
}
.gh-lede {
  margin-top: 1.25rem;
  max-width: 40rem;
  font-size: 1.125rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
  text-wrap: pretty;
}
.gh-scope {
  margin-top: 0.75rem;
  max-width: 40rem;
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-dimmed);
}
.gh-cta {
  margin-top: 2rem;
}
.gh-toc {
  display: grid;
  gap: 0.75rem;
  padding: 1.25rem 1.5rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: var(--mk-shadow);
}
.gh-toc ol {
  display: grid;
  gap: 0.125rem;
  counter-reset: gh;
}
.gh-toc li {
  counter-increment: gh;
}
.gh-toc a {
  display: grid;
  grid-template-columns: 1.75rem minmax(0, 1fr);
  padding-block: 0.4375rem;
  border-bottom: 1px solid var(--ui-border-muted);
  font-size: 0.9375rem;
  line-height: 1.4;
  color: var(--ui-text-toned);
}
.gh-toc a::before {
  content: counter(gh, decimal-leading-zero);
  font-variant-numeric: tabular-nums;
  color: var(--ui-text-dimmed);
}
.gh-toc li:last-child a {
  border-bottom: 0;
}
.gh-toc a:hover {
  color: var(--ui-primary);
}
.gh-toc a:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
@media (max-width: 639px) {
  .gh-lede {
    margin-top: 1rem;
    font-size: 1.0625rem;
  }
  .gh-cta {
    margin-top: 1.25rem;
  }
}
</style>
