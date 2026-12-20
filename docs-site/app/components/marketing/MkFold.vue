<script setup lang="ts">
/**
 * One fold of a page: a full-width <section> that names its place in the reader's journey.
 * `surface` paints it (marketing.css [data-surface]); `job` says what it does for the reader.
 * Every fold after the first reveals as it scrolls in (MkReveal), unless `still`.
 */
import MkReveal from "./MkReveal.vue";

const props = withDefaults(
  defineProps<{
    name: string;
    surface: "plain" | "tint" | "dark" | "geo-grid";
    job: "hook" | "show" | "compare" | "reassure" | "prove" | "relief" | "act" | "read" | "answer";
    still?: boolean;
  }>(),
  { still: false },
);

/**
 * The light-geometry surface: a faint grid behind the content (rule 36f keeps patterns at 0.08
 * or less). Inline in the head, once per page, so its selector keeps the quoted form the page
 * checks read; a stylesheet minifier drops the quotes.
 */
if (props.surface === "geo-grid") {
  useHead({
    style: [
      {
        key: "mk-surface-geo-grid",
        innerHTML:
          '[data-surface="geo-grid"]{position:relative;isolation:isolate}' +
          '[data-surface="geo-grid"]::before{content:"";position:absolute;inset:0;z-index:-1;' +
          "background-image:linear-gradient(to right,var(--ui-text) 1px,transparent 1px)," +
          "linear-gradient(to bottom,var(--ui-text) 1px,transparent 1px);" +
          "background-size:2.5rem 2.5rem;opacity:.05;" +
          "-webkit-mask-image:radial-gradient(ellipse at 50% 40%,#000 35%,transparent 80%);" +
          "mask-image:radial-gradient(ellipse at 50% 40%,#000 35%,transparent 80%);pointer-events:none}",
      },
    ],
  });
}
</script>

<template>
  <section :data-fold="name" :data-surface="surface" :data-job="job" class="mk-fold">
    <slot v-if="still" />
    <MkReveal v-else>
      <div class="mk-r"><slot /></div>
    </MkReveal>
  </section>
</template>
