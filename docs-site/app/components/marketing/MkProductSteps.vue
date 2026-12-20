<script setup lang="ts">
/**
 * "How it works" on a product page: the heading, one sentence (MkProse links) and four or five
 * numbered steps in a row (one per row on a phone).
 */
import MkFold from "./MkFold.vue";
import MkProse from "./MkProse.vue";

const props = withDefaults(
  defineProps<{
    surface?: "plain" | "tint" | "geo-grid";
    kicker?: string;
    title: string;
    text: string;
    steps: { icon: string; title: string; body: string }[];
  }>(),
  { surface: "geo-grid", kicker: "How it works" },
);
</script>

<template>
  <MkFold id="how" name="how" :surface="props.surface" job="show">
    <UContainer>
      <div class="pf-head">
        <p class="mk-kicker">{{ props.kicker }}</p>
        <h2 class="mk-h2 text-highlighted">{{ props.title }}</h2>
        <p class="pf-text"><MkProse :text="props.text" /></p>
      </div>
      <ol class="pf-steps" :style="{ '--n': props.steps.length }">
        <li v-for="(s, i) in props.steps" :key="s.title">
          <div class="pf-top">
            <span class="pf-n"><UIcon :name="s.icon" class="size-5" /></span>
            <span class="pf-k">Step {{ i + 1 }}</span>
          </div>
          <h3>{{ s.title }}</h3>
          <p>{{ s.body }}</p>
        </li>
      </ol>
    </UContainer>
  </MkFold>
</template>

<style scoped>
.pf-head {
  display: grid;
  gap: 0.75rem;
  max-width: 48rem;
}
.pf-text {
  font-size: 1.0625rem;
  line-height: 1.65;
  color: var(--ui-text-muted);
}
.pf-steps {
  display: grid;
  gap: 1.5rem;
  margin-top: 2.5rem;
}
@media (min-width: 1024px) {
  .pf-steps {
    grid-template-columns: repeat(var(--n), minmax(0, 1fr));
  }
}
.pf-steps li {
  min-width: 0;
}
.pf-top {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.pf-n {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 999px;
  color: var(--mk-plain);
  background: var(--mk-plain-soft);
  box-shadow: inset 0 0 0 1px var(--mk-plain-line);
}
.pf-k {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--ui-text-muted);
}
.pf-steps h3 {
  margin-top: 0.875rem;
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.pf-steps p {
  margin-top: 0.375rem;
  font-size: 0.875rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
</style>
