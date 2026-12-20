<script setup lang="ts">
/**
 * "Updated <date> · by Two Minute Billing": the page's last change, from the same git date that
 * useMarketingSeo writes as the page's dateModified, so the two can never differ. Nothing shows
 * when that date is unknown. A legal page passes `date` (ISO): the day its text last changed.
 */
import { SITE_NAME } from "~/composables/useMarketingSeo";

const props = defineProps<{ date?: string }>();
const route = useRoute();
const dates = useState<{ path: string; m?: string } | null>("tm-page-seo");
const iso = computed(
  () =>
    props.date ??
    (dates.value?.path === route.path && dates.value.m ? dates.value.m.slice(0, 10) : ""),
);
const shown = computed(() =>
  iso.value
    ? new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(
        new Date(`${iso.value}T00:00:00Z`),
      )
    : "",
);
</script>

<template>
  <p v-if="iso" class="mk-byline">
    Updated <time :datetime="iso">{{ shown }}</time> · by {{ SITE_NAME }}
  </p>
</template>
