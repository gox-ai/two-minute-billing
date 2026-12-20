<script setup lang="ts">
/**
 * A first-time hint beside a page's own controls: two to four words and an arrow, in the action
 * colour. It shows once the controls scroll into view, leaves after six seconds or when one of
 * them is used, and stays away for the rest of the session. Decoration only (aria-hidden): the
 * controls carry their own labels.
 *
 * Put it inside the controls' container (position: relative) and place it with a class.
 * `controls` is a selector for the controls inside that container.
 */
const props = withDefaults(
  defineProps<{
    text: string;
    controls: string;
    /** Session key: one per control block. */
    id: string;
    arrow?: "up" | "down" | "left" | "right";
  }>(),
  { arrow: "down" },
);

const el = ref<HTMLElement>();
const on = ref(false);
const key = `mk-hint-${props.id}`;
let io: IntersectionObserver | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

function done() {
  on.value = false;
  kitSession.set(key);
  io?.disconnect();
  clearTimeout(timer);
}

onMounted(() => {
  const box = el.value?.parentElement;
  if (!box || kitSession.get(key)) return;
  box.addEventListener("click", (e) => {
    if ((e.target as Element).closest(props.controls)) done();
  });
  const target = box.querySelector(props.controls) ?? box;
  io = new IntersectionObserver(
    ([e]) => {
      if (!e?.isIntersecting) return;
      io?.disconnect();
      on.value = true;
      timer = setTimeout(done, 6000);
    },
    { threshold: 0.6 },
  );
  io.observe(target);
});
onBeforeUnmount(() => {
  io?.disconnect();
  clearTimeout(timer);
});

const ROT = { down: 0, left: 90, up: 180, right: -90 } as const;
</script>

<template>
  <span ref="el" class="mk-hint" :class="{ on }" aria-hidden="true">
    <svg
      viewBox="0 0 16 16"
      class="mk-hint-arrow"
      :style="{ transform: `rotate(${ROT[arrow]}deg)` }"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M8 2.5v11M3.5 9 8 13.5 12.5 9" /></svg
    >{{ text }}
  </span>
</template>
