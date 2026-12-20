<script setup lang="ts">
/**
 * The link preview that MkLink's "+" opens: the page's kind, name, one line and its illustration,
 * under the "+" on wide screens and as a sheet at the bottom on phones. Escape or a click outside
 * closes it. Mounted once per page by MkKit.
 */
import { linkPreview } from "~/utils/link-previews";

declare const __ILL_VERSIONS__: Record<string, string>;
const still = (name: string, dark: boolean) => {
  const file = `${name}${dark ? ".dark" : ""}.webp`;
  const v = __ILL_VERSIONS__[file];
  return `/illustrations/${file}${v ? `?v=${v}` : ""}`;
};

const at = useLinkCard();
const el = ref<HTMLElement>();
const p = computed(() => (at.value ? linkPreview(at.value.path) : undefined));
const style = computed(() => {
  if (!at.value) return {};
  const left = Math.max(12, Math.min(at.value.left - 140, window.innerWidth - 332));
  return { left: `${left}px`, top: `${at.value.top}px` };
});

function close(refocus = false) {
  const from = at.value?.from;
  at.value = null;
  if (refocus) from?.focus();
}
function onDoc(e: MouseEvent) {
  if (at.value && el.value && !el.value.contains(e.target as Node)) close();
}
function onKey(e: KeyboardEvent) {
  if (e.key !== "Escape" || !at.value) return;
  // Used up here: the sticky bar's Escape must not also fire.
  e.preventDefault();
  close(true);
}
onMounted(() => {
  document.addEventListener("click", onDoc);
  document.addEventListener("keydown", onKey, true);
});
onBeforeUnmount(() => {
  document.removeEventListener("click", onDoc);
  document.removeEventListener("keydown", onKey, true);
  at.value = null;
});
</script>

<template>
  <Teleport to="body">
    <div v-if="p" ref="el" class="mk-lk-card" role="dialog" :aria-label="p.title" :style="style">
      <div v-if="p.art" class="mk-lk-art">
        <img :src="still(p.art, false)" alt="" width="600" height="400" class="mk-lk-light" />
        <img :src="still(p.art, true)" alt="" width="600" height="400" class="mk-lk-dark" />
      </div>
      <div class="mk-lk-body">
        <span class="mk-label">{{ p.kind }}</span>
        <span class="mk-lk-title">{{ p.title }}</span>
        <span class="mk-lk-text">{{ p.description }}</span>
        <NuxtLink :to="p.path" class="mk-lk-open" @click="close()"
          >Open<UIcon name="i-lucide-arrow-right" class="size-4"
        /></NuxtLink>
      </div>
    </div>
  </Teleport>
</template>
