<script setup lang="ts">
/** The other guides, as plain links under a guide's closing call. Read from the site map. */
const props = defineProps<{ links: SiteLink[] }>();
const route = useRoute();
const items = computed(() => props.links.filter((l) => l.to !== route.path));
</script>

<template>
  <nav class="gm" aria-label="More guides">
    <UContainer class="gm-in">
      <h2 class="mk-h3 text-highlighted">More guides</h2>
      <ul>
        <li v-for="l in items" :key="l.to">
          <ULink :to="l.to" class="gm-a">{{ l.label }}</ULink>
          <span>{{ l.description }}</span>
        </li>
      </ul>
    </UContainer>
  </nav>
</template>

<style scoped>
.gm {
  padding-block: 2.5rem;
}
.gm-in {
  display: grid;
  gap: 1rem;
}
@media (min-width: 1024px) {
  .gm-in {
    grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
    column-gap: clamp(2.5rem, 6vw, 5.5rem);
    align-items: start;
  }
}
.gm ul {
  display: grid;
  gap: 0.75rem;
}
.gm li {
  display: grid;
  gap: 0.125rem;
}
.gm-a {
  font-weight: 500;
  color: var(--ui-primary);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.gm span {
  font-size: 0.9375rem;
  color: var(--ui-text-muted);
}
</style>
