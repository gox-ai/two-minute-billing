<script setup lang="ts">
/**
 * A grid of criteria cards on a guide: each has a title, the questions to ask any vendor, how
 * Two Minute Billing answers, and one link. Two columns on wide screens, so no band has an empty
 * half.
 */
import MkLink from "./MkLink.vue";

defineProps<{
  items: {
    id: string;
    kicker: string;
    title: string;
    asks: string[];
    ours: string;
    link: { to: string; label: string };
  }[];
}>();
</script>

<template>
  <div class="gcs">
    <article v-for="c in items" :id="c.id" :key="c.id" class="gc">
      <p class="mk-label">{{ c.kicker }}</p>
      <h3>{{ c.title }}</h3>
      <ul class="mk-ticks">
        <li v-for="a in c.asks" :key="a">{{ a }}</li>
      </ul>
      <p class="gc-ours">{{ c.ours }}</p>
      <p class="gc-link">
        <MkLink :to="c.link.to">{{ c.link.label }}</MkLink>
      </p>
    </article>
  </div>
</template>

<style scoped>
.gcs {
  display: grid;
  gap: 1.25rem;
}
@media (min-width: 768px) {
  .gcs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.gc {
  display: grid;
  align-content: start;
  gap: 0.75rem;
  padding: 1.5rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--mk-card);
  scroll-margin-top: 6rem;
}
.gc h3 {
  font-size: 1.25rem;
  font-weight: 500;
  letter-spacing: -0.01em;
  color: var(--ui-text-highlighted);
}
.gc :deep(ul.mk-ticks) {
  font-size: 0.9375rem;
  line-height: 1.5;
  color: var(--ui-text-muted);
}
.gc-ours {
  padding-top: 0.75rem;
  border-top: 1px solid var(--ui-border-muted);
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-toned);
}
.gc-link {
  font-size: 0.9375rem;
  font-weight: 500;
}
</style>
