<script setup lang="ts">
// ::blog-figure{src="recurring-billing/billing-cycle" alt="..." caption="..." phone-height="1100"}
// → /blog/<src>-{light,dark}.svg (960x540 unless width/height say otherwise) and, when phoneHeight is set,
// /blog/<src>-phone-{light,dark}.svg (600 wide) for screens up to 640px, where desktop text gets too small.
// Plain <img>, not NuxtImg: the image optimizer serves SVG as text/plain and the browser drops it.
const props = defineProps<{
  src: string;
  alt: string;
  caption?: string;
  width?: number;
  height?: number;
  phoneHeight?: number;
}>();
const themes = [
  { name: "light", cls: "block dark:hidden" },
  { name: "dark", cls: "hidden dark:block" },
] as const;
const file = (theme: string, phone = false) =>
  `/blog/${props.src}${phone ? "-phone" : ""}-${theme}.svg`;
</script>

<template>
  <figure class="my-8">
    <picture v-for="t in themes" :key="t.name" :class="t.cls">
      <source
        v-if="phoneHeight"
        media="(max-width: 640px)"
        :srcset="file(t.name, true)"
        width="600"
        :height="phoneHeight"
      />
      <img
        :src="file(t.name)"
        :alt="alt"
        :width="width ?? 960"
        :height="height ?? 540"
        class="block h-auto w-full"
        loading="lazy"
      />
    </picture>
    <figcaption v-if="caption" class="mt-2 text-sm text-muted">
      {{ caption }}
    </figcaption>
  </figure>
</template>
