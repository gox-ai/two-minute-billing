<script setup lang="ts">
/**
 * A value a reader may paste (an email, a phone number, a URL), with its copy button. The one
 * shared copy control: never build another. Hover or focus shows the button; touch screens
 * always show it. A copy turns the icon into a green tick for 1.5 s.
 *
 *   <MkCopy kind="email" value="support@example.com" />
 *
 * With the default slot it draws nothing of its own: the slot gets `{ copied, copy }`, so a page
 * can style its own control (a "Copy link" button) and still share this one clipboard call.
 */
const emit = defineEmits<{ copy: [] }>();
const props = defineProps<{
  value?: string;
  /** Read at click time (the page address, say). Use with the default slot. */
  source?: () => string;
  /** Makes the value a link: mailto:, tel:, or the URL itself (opened in a new tab). */
  kind?: "email" | "phone" | "url";
}>();

const text = computed(() => props.value ?? "");
const href = computed(() =>
  props.kind === "email"
    ? `mailto:${text.value}`
    : props.kind === "phone"
      ? `tel:${text.value.replace(/[^\d+]/g, "")}`
      : props.kind === "url"
        ? text.value
        : undefined,
);
const copied = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;

async function copy() {
  emit("copy");
  try {
    await navigator.clipboard.writeText(props.source ? props.source() : text.value);
  } catch {
    return;
  }
  copied.value = true;
  clearTimeout(timer);
  timer = setTimeout(() => (copied.value = false), 1500);
}
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <slot v-if="$slots.default" :copied="copied" :copy="copy" />
  <span v-else class="mk-copy">
    <a
      v-if="href"
      :href="href"
      :target="kind === 'url' ? '_blank' : undefined"
      :rel="kind === 'url' ? 'noopener' : undefined"
      class="mk-copy-value"
      >{{ text }}</a
    >
    <span v-else class="mk-copy-value">{{ text }}</span>
    <button
      type="button"
      class="mk-copy-btn"
      :class="{ 'is-done': copied }"
      :aria-label="copied ? `Copied ${text}` : `Copy ${text}`"
      @click="copy"
    >
      <UIcon :name="copied ? 'i-lucide-check' : 'i-lucide-copy'" class="size-4" />
    </button>
    <span class="sr-only" aria-live="polite">{{ copied ? "Copied." : "" }}</span>
  </span>
</template>
