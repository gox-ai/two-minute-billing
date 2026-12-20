<script setup lang="ts">
/**
 * The page's one main action: sign up, with the reason line under it. On a page with MkKit a
 * plain click opens the call dialog first (MkCallDialog); a click with Ctrl, Cmd or Shift, or a
 * middle click, keeps the plain link. `place` names the spot for analytics.
 */
const props = withDefaults(
  defineProps<{
    place: string;
    label?: string;
    /** The line under the button: what the reader gets. Leave out only where the block already says it. */
    reason?: string;
    size?: "lg" | "xl";
  }>(),
  { label: "Start for free", reason: undefined, size: "xl" },
);
const { signUp } = useAppLinks();
</script>

<template>
  <div class="mk-cta-block">
    <UButton
      :to="signUp"
      :size="props.size"
      class="mk-start-cta"
      :data-cta="place"
      :data-skald-cta="`${place}_signup`"
      >{{ label }}</UButton
    >
    <p v-if="reason" class="mk-cta-reason">{{ reason }}</p>
  </div>
</template>
