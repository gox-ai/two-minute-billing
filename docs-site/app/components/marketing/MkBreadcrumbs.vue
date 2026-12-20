<script setup lang="ts">
/**
 * The visible breadcrumb trail, from the same data as the page's BreadcrumbList
 * (useMarketingSeo `parents` and `crumb`), so the two never differ. Nothing shows on the homepage.
 */
import type { Crumb } from "~/composables/useMarketingSeo";

const crumbs = useState<Crumb[]>("mk-crumbs", () => []);
</script>

<template>
  <nav v-if="crumbs.length > 1" aria-label="Breadcrumb" class="mk-crumbs">
    <ol>
      <li v-for="(c, i) in crumbs" :key="c.path">
        <NuxtLink v-if="i < crumbs.length - 1" :to="c.path">{{ c.name }}</NuxtLink>
        <span v-else aria-current="page">{{ c.name }}</span>
      </li>
    </ol>
  </nav>
</template>
