<script setup lang="ts">
/**
 * The sticky call bar: it takes the header's place once the first fold has scrolled away, and
 * steps aside at the page's closing call (the fold with data-job="act") and the footer, and while
 * a dialog is open. Its close button, or Escape, puts it away for the session. The line under it
 * shows how far the reader is down the page.
 *
 * While it shows, <html> carries `data-sticky-cta`, which slides the site header up (marketing.css).
 */
import MkCtaButton from "./MkCtaButton.vue";

withDefaults(
  defineProps<{
    /** The offer in one line, at most 70 characters: it is the button's reason line. */
    line: string;
    /** Up to three short points, shown on wide screens. */
    points?: string[];
    label?: string;
  }>(),
  { points: () => [], label: "Start for free" },
);

const kit = useGrowthKit();
const on = ref(false);
const progress = ref(0);
const off = ref(false);
let firstIn = true;
let endIn = false;
let seen = false;
const ios: IntersectionObserver[] = [];

function update() {
  const show = !off.value && !kit.state.value.dialog && !firstIn && !endIn;
  on.value = show;
  document.documentElement.toggleAttribute("data-sticky-cta", show);
  if (show && !seen) {
    seen = true;
    kit.event("sticky_cta_view", "sticky");
  }
}
function dismiss() {
  off.value = true;
  kitSession.set(KIT_KEYS.stickyOff);
  update();
}
function onScroll() {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  progress.value = max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0;
}
function onKey(e: KeyboardEvent) {
  if (e.key === "Escape" && !e.defaultPrevented && on.value && !kit.state.value.dialog) dismiss();
}

watch(() => kit.state.value.dialog, update);

onMounted(() => {
  off.value = !!kitSession.get(KIT_KEYS.stickyOff);
  const first = document.querySelector("main section[data-fold]");
  const ends = [...document.querySelectorAll('main section[data-job="act"], body footer')];
  const seenEnds = new Set<Element>();
  if (first) {
    const io = new IntersectionObserver(([e]) => {
      firstIn = !!e?.isIntersecting;
      update();
    });
    io.observe(first);
    ios.push(io);
  } else firstIn = false;
  if (ends.length) {
    const io = new IntersectionObserver((es) => {
      for (const e of es) {
        if (e.isIntersecting) seenEnds.add(e.target);
        else seenEnds.delete(e.target);
      }
      endIn = seenEnds.size > 0;
      update();
    });
    ends.forEach((el) => io.observe(el));
    ios.push(io);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("keydown", onKey);
  onScroll();
});
onBeforeUnmount(() => {
  ios.forEach((io) => io.disconnect());
  window.removeEventListener("scroll", onScroll);
  document.removeEventListener("keydown", onKey);
  document.documentElement.removeAttribute("data-sticky-cta");
});
</script>

<template>
  <div class="sticky-cta" :class="{ on }" role="region" :aria-label="label" :inert="!on">
    <UContainer class="sticky-cta-wrap">
      <p class="sticky-cta__line">{{ line }}</p>
      <ul v-if="points.length" class="mk-ticks sticky-cta-ticks">
        <li v-for="p in points" :key="p">{{ p }}</li>
      </ul>
      <MkCtaButton place="sticky" :label="label" size="lg" class="sticky-cta-btn" />
      <button type="button" class="sticky-cta-x" aria-label="Close the bar" @click="dismiss">
        <UIcon name="i-lucide-x" class="size-5" />
      </button>
    </UContainer>
    <span class="sticky-cta-progress" :style="{ width: `${progress}%` }" aria-hidden="true" />
  </div>
</template>
