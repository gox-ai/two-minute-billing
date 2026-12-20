<script setup lang="ts">
/**
 * A sentence from page data with its `[words](/path)` links drawn as MkLink, so data files
 * (utils/compare.ts) can link from running text. Renders inline: wrap it in the <p> or <li>.
 */
import MkLink from "./MkLink.vue";

const props = withDefaults(defineProps<{ text: string; preview?: boolean }>(), { preview: true });

const parts = computed(() => {
  const out: { text: string; to?: string }[] = [];
  const re = /\[([^\]]+)\]\(([^)]+)\)/g;
  let at = 0;
  for (const m of props.text.matchAll(re)) {
    if (m.index! > at) out.push({ text: props.text.slice(at, m.index) });
    out.push({ text: m[1]!, to: m[2]! });
    at = m.index! + m[0].length;
  }
  if (at < props.text.length) out.push({ text: props.text.slice(at) });
  return out;
});
</script>

<template>
  <template v-for="(p, i) in parts" :key="i"
    ><MkLink v-if="p.to" :to="p.to" :preview="preview">{{ p.text }}</MkLink
    ><template v-else>{{ p.text }}</template></template
  >
</template>
