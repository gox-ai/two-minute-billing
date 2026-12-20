<script setup lang="ts">
/**
 * One section of a guide. The heading column holds the kicker, the H2 and its 40-60 word answer
 * (`answer`, with `[words](/path)` links); the body slot holds the detail beside it, so a wide
 * screen has no empty half. `wide` puts the body under the heading at full width, for a table or
 * a tool. Dark sections carry the calculators.
 */
import MkFold from "./MkFold.vue";
import MkProse from "./MkProse.vue";

withDefaults(
  defineProps<{
    id: string;
    kicker: string;
    title: string;
    answer: string;
    surface?: "plain" | "tint" | "dark";
    job?: "show" | "compare" | "reassure" | "prove" | "relief" | "act" | "read" | "answer";
    wide?: boolean;
  }>(),
  { surface: "plain", job: "read", wide: false },
);
</script>

<template>
  <MkFold
    :id="id"
    :name="id"
    :surface="surface"
    :job="job"
    class="gs"
    :class="{ 'mk-band gs-dark': surface === 'dark' }"
  >
    <UContainer class="gs-grid" :class="{ 'gs-wide': wide }">
      <header class="gs-head">
        <p class="mk-kicker">{{ kicker }}</p>
        <h2 class="mk-h2 text-highlighted">{{ title }}</h2>
        <p class="gs-answer"><MkProse :text="answer" /></p>
        <slot name="head" />
      </header>
      <div class="gs-body">
        <slot />
      </div>
    </UContainer>
  </MkFold>
</template>

<style scoped>
.gs {
  scroll-margin-top: calc(5rem + var(--mk-campaign-h, 0px));
}
.gs-grid {
  display: grid;
  gap: 1.75rem;
}
.gs.gs-tight {
  padding-bottom: 3.5rem;
}
.gs-head {
  display: grid;
  align-content: start;
  gap: 0.75rem;
  max-width: 40rem;
}
.gs-answer {
  font-size: 1.0625rem;
  line-height: 1.65;
  color: var(--ui-text-toned);
  text-wrap: pretty;
}
.gs-body {
  display: grid;
  align-content: start;
  gap: 1rem;
  min-width: 0;
}
@media (min-width: 1024px) {
  .gs-grid:not(.gs-wide) {
    grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
    column-gap: clamp(2.5rem, 6vw, 5.5rem);
    align-items: start;
  }
  .gs-grid:not(.gs-wide) .gs-head {
    position: sticky;
    top: 6rem;
  }
}
.gs-wide .gs-head {
  max-width: 48rem;
}

/* Body content: plain elements, so a page writes <p>, <ul>, <h3> and a table and gets the look. */
.gs-body > :deep(p) {
  max-width: 44rem;
  font-size: 1rem;
  line-height: 1.65;
  color: var(--ui-text-muted);
  text-wrap: pretty;
}
.gs-body > :deep(h3) {
  margin-top: 1.75rem;
  font-size: 1.125rem;
  font-weight: 500;
  letter-spacing: -0.01em;
  color: var(--ui-text-highlighted);
}
.gs-body > :deep(h3:first-child) {
  margin-top: 0;
}
.gs-body > :deep(ul.mk-ticks) {
  max-width: 44rem;
  color: var(--ui-text-muted);
  font-size: 1rem;
  line-height: 1.6;
}
.gs-body > :deep(p.gs-note) {
  font-size: 0.875rem;
  color: var(--ui-text-dimmed);
}
.gs-body > :deep(.gs-table table) {
  width: 100%;
  min-width: 34rem;
  border-collapse: collapse;
  font-size: 0.9375rem;
  line-height: 1.5;
}
.gs-body > :deep(.gs-table caption) {
  padding-bottom: 0.75rem;
  text-align: left;
  font-size: 0.8125rem;
  color: var(--ui-text-dimmed);
}
.gs-body > :deep(.gs-table th) {
  padding: 0.625rem 1rem 0.625rem 0;
  border-bottom: 1px solid var(--ui-border-accented);
  text-align: left;
  vertical-align: bottom;
  font-family: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.75rem;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--ui-text-dimmed);
}
.gs-body > :deep(.gs-table td) {
  padding: 0.75rem 1rem 0.75rem 0;
  border-bottom: 1px solid var(--ui-border-muted);
  vertical-align: top;
  color: var(--ui-text-muted);
}
.gs-body > :deep(.gs-table td:first-child) {
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
/* Two short lists side by side. */
.gs-body > :deep(.gs-pair) {
  display: grid;
  gap: 1.5rem;
}
@media (min-width: 640px) {
  .gs-body > :deep(.gs-pair) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.gs-body > :deep(.gs-pair h3) {
  margin-top: 0;
  margin-bottom: 0.75rem;
}
.gs-body > :deep(.gs-pair ul.mk-ticks) {
  font-size: 0.9375rem;
  color: var(--ui-text-muted);
}
/* On a phone a table stacks: each row becomes a block, each cell carries its column name. */
@media (max-width: 639px) {
  .gs-body > :deep(.gs-table table) {
    min-width: 0;
  }
  .gs-body > :deep(.gs-table thead) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .gs-body > :deep(.gs-table tr) {
    display: grid;
    gap: 0.25rem;
    padding-block: 0.75rem;
    border-bottom: 1px solid var(--ui-border-muted);
  }
  .gs-body > :deep(.gs-table td) {
    display: grid;
    padding: 0;
    border-bottom: 0;
  }
  .gs-body > :deep(.gs-table td::before) {
    content: attr(data-label);
    font-size: 0.6875rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--ui-text-dimmed);
  }
}
/* A grid of example cards: two columns from tablet width. */
.gs-body > :deep(.gs-cards) {
  display: grid;
  gap: 1.25rem;
}
@media (min-width: 768px) {
  .gs-body > :deep(.gs-cards) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
/* A worked example: a bordered card with its label. */
.gs-body :deep(.gs-ex) {
  display: grid;
  align-content: start;
  gap: 0.5rem;
  padding: 1.125rem 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--mk-card);
}
.gs-body :deep(.gs-ex h3) {
  font-size: 1.0625rem;
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.gs-body :deep(.gs-ex p) {
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-muted);
}
.gs-body :deep(.gs-ex dl) {
  display: grid;
  margin-top: 0.25rem;
  border-top: 1px solid var(--ui-border);
}
.gs-body :deep(.gs-ex dl > div) {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  padding-block: 0.5rem;
  border-bottom: 1px solid var(--ui-border-muted);
  font-size: 0.9375rem;
}
.gs-body :deep(.gs-ex dt) {
  color: var(--ui-text-muted);
}
.gs-body :deep(.gs-ex dd) {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  color: var(--ui-text-highlighted);
}
.gs-body :deep(.gs-ex .gs-sum dt),
.gs-body :deep(.gs-ex .gs-sum dd) {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.gs-body :deep(.gs-ex .gs-sum) {
  border-bottom: 0;
}

/* The dark band for a calculator: the same night colours as the pricing comparison. */
.gs-dark {
  background: var(--mk-night);
}
:global(.dark) .gs-dark {
  background: var(--mk-night-deep);
  border-block: 1px solid rgb(255 255 255 / 0.06);
}
.gs-dark .gs-head :deep(h2) {
  color: var(--mk-night-head);
}
.gs-dark .gs-answer {
  color: var(--mk-night-muted);
}
.gs-dark .gs-body :deep(a) {
  color: var(--mk-night-link);
}
.gs-dark .gs-body > :deep(p.gs-note) {
  color: var(--mk-night-muted);
}
.gs-dark .gs-head :deep(.mk-kicker) {
  color: var(--mk-night-label);
}
.gs-dark .gs-head :deep(p:not(.mk-kicker)) {
  color: var(--mk-night-muted);
}
</style>
