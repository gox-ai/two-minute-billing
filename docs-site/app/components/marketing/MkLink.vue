<script setup lang="ts">
/**
 * A link in running text. A "+" after it opens a preview of the linked page (MkLinkCard, which
 * MkKit mounts) on hover or click, so a reader can check where it goes without leaving. Use it
 * on kit pages only. `:preview="false"` drops the "+" where the text must stay word for word
 * (an FAQ answer that is also the FAQPage markup).
 */
import { Text, type VNode } from "vue";
import { linkPreview } from "~/utils/link-previews";

defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{ to: string; preview?: boolean }>(), { preview: true });

const kit = useGrowthKit();
const card = useLinkCard();
const preview = computed(() => (props.preview ? linkPreview(props.to) : undefined));
const btn = ref<HTMLButtonElement>();
const open = computed(
  () => card.value?.path === preview.value?.path && card.value?.from === btn.value,
);
let timer: ReturnType<typeof setTimeout> | undefined;

function show() {
  if (!btn.value || !preview.value) return;
  const r = btn.value.getBoundingClientRect();
  card.value = {
    path: preview.value.path,
    from: btn.value,
    left: r.left + window.scrollX,
    top: r.bottom + window.scrollY + 8,
  };
  kit.event("link_preview_open", "text", { target: preview.value.path });
}
function toggle() {
  if (open.value) card.value = null;
  else show();
}
function enter() {
  clearTimeout(timer);
  timer = setTimeout(show, 150);
}
function leave() {
  clearTimeout(timer);
}
onBeforeUnmount(leave);

/**
 * A word joiner alone does not stop a break before the "+" button (an inline box), so the last
 * word of a plain-text link and the "+" each sit in a no-wrap span: the "+" never starts a line.
 */
const slots = useSlots();
function tail(): [string, string] | null {
  if (!preview.value) return null;
  const nodes = (slots.default?.() ?? []) as VNode[];
  if (!nodes.length || !nodes.every((n) => n.type === Text)) return null;
  const text = nodes.map((n) => String(n.children ?? "")).join("");
  const cut = text.trimEnd().lastIndexOf(" ");
  return cut < 0 ? ["", text] : [text.slice(0, cut + 1), text.slice(cut + 1)];
}
</script>

<template>
  <NuxtLink v-bind="$attrs" :to="to" class="mk-link"
    ><template v-if="tail()"
      >{{ tail()![0] }}<span class="mk-lk-card-slot">{{ tail()![1] }}</span></template
    ><slot v-else /></NuxtLink
  ><span v-if="preview" class="mk-lk-card-slot"
    >&#8288;<button
      ref="btn"
      type="button"
      class="mk-link-plus"
      :aria-label="`Preview: ${preview.title}`"
      :aria-expanded="open"
      @click.stop="toggle"
      @mouseenter="enter"
      @mouseleave="leave"
    >
      +
    </button></span
  >
</template>
