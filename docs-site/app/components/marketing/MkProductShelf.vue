<script setup lang="ts">
/**
 * The shelf under a product page's closing call: every other part of the product, from the site
 * map (utils/site.ts), and the solution pages. A shelf, not a fold: plain links in a grid.
 */
import MkReveal from "./MkReveal.vue";

const route = useRoute();
const parts = computed(() =>
  [{ label: "All features", to: "/product" }, ...PRODUCT].filter((l) => l.to !== route.path),
);
const by = SOLUTIONS.filter((l) => l.to.startsWith("/solutions/"));
</script>

<template>
  <section class="ps-shelf">
    <MkReveal>
      <UContainer class="mk-r ps-grid">
        <nav aria-label="More of the product">
          <h2 class="mk-h3 text-highlighted">More of the product</h2>
          <ul class="ps-list">
            <li v-for="l in parts" :key="l.to">
              <ULink :to="l.to" class="ps-a">{{ l.label }}</ULink>
            </li>
          </ul>
        </nav>
        <nav aria-label="Billing by business">
          <h2 class="mk-h3 text-highlighted">Billing by business</h2>
          <ul class="ps-list">
            <li v-for="l in by" :key="l.to">
              <ULink :to="l.to" class="ps-a">{{ l.label }}</ULink>
            </li>
          </ul>
        </nav>
      </UContainer>
    </MkReveal>
  </section>
</template>

<style scoped>
.ps-shelf {
  padding-block: 3rem 4rem;
  border-top: 1px solid var(--ui-border);
}
.ps-grid {
  display: grid;
  gap: 2.5rem;
}
@media (min-width: 1024px) {
  .ps-grid {
    grid-template-columns: 3fr 2fr;
    gap: 4rem;
  }
}
.ps-list {
  display: grid;
  gap: 0.75rem 1.5rem;
  margin-top: 1.25rem;
  font-size: 0.875rem;
}
@media (min-width: 640px) {
  .ps-list {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (min-width: 1024px) {
  nav:first-child .ps-list {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
.ps-a {
  color: var(--ui-text-toned);
  text-underline-offset: 4px;
}
.ps-a:hover {
  color: var(--ui-primary);
  text-decoration: underline;
}
</style>
