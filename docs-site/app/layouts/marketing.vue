<script setup lang="ts">
import { toneClass } from "~/utils/tone";
import MkCampaignBar from "~/components/marketing/MkCampaignBar.vue";

const route = useRoute();
</script>

<template>
  <div class="mk min-h-screen bg-default">
    <!-- The target of the footer's "Back to top". -->
    <span id="top" />
    <MkCampaignBar />
    <MarketingHeader />
    <!-- A product page's own colour (cyan or lime) for its accents; neutral elsewhere. -->
    <main :class="[toneClass(route.path), 'mk-main']">
      <slot />
    </main>
    <MarketingFooter />
    <CookieBar />
  </div>
</template>
