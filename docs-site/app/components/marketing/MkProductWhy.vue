<script setup lang="ts">
/**
 * "Why it matters" on a product page: the heading, one sentence (MkProse links) and three facts
 * as a definition list of cards. A fact is a product rule, never a market statistic.
 */
import MkFold from "./MkFold.vue";
import MkProse from "./MkProse.vue";

defineProps<{ title: string; text: string; items: { term: string; body: string }[] }>();
</script>

<template>
  <MkFold id="why" name="why" surface="tint" job="prove">
    <UContainer>
      <div class="pw-head">
        <h2 class="mk-h2 text-highlighted">{{ title }}</h2>
        <p><MkProse :text="text" /></p>
      </div>
      <dl class="pw-list">
        <div v-for="w in items" :key="w.term">
          <dt>{{ w.term }}</dt>
          <dd>{{ w.body }}</dd>
        </div>
      </dl>
    </UContainer>
  </MkFold>
</template>

<style scoped>
.pw-head {
  display: grid;
  gap: 0.75rem;
  max-width: 48rem;
}
.pw-head > p {
  font-size: 1.0625rem;
  line-height: 1.65;
  color: var(--ui-text-muted);
}
.pw-list {
  display: grid;
  gap: 1rem;
  margin-top: 2.5rem;
}
.pw-list > div {
  padding: 1.5rem;
  border-radius: 0.5rem;
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}
.pw-list dt {
  font-size: 1.125rem;
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.pw-list dd {
  margin-top: 0.375rem;
  font-size: 0.875rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
@media (min-width: 768px) {
  .pw-list {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
