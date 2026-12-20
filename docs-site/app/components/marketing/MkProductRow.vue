<script setup lang="ts">
/**
 * A product fold drawn as one panel: the words on one side (heading, a sentence with
 * `[words](/path)` links, then whatever the default slot adds: points, a list, a table) and the
 * picture on the other (`visual` slot). On a plain fold the panel is tinted; on a tinted fold it
 * is a white card, so the two never blend. A long list goes in `below`, across the panel, so the
 * two columns above it stay level. `shot` puts a dashboard capture in the panel: from 1024 px it runs to the panel's foot; on a
 * phone it is the whole capture in a plain frame.
 */
import MkFold from "./MkFold.vue";
import MkPageBleed from "./MkPageBleed.vue";
import MkProse from "./MkProse.vue";
import MkShot from "./MkShot.vue";
import type { ShotCrop } from "~/utils/shots";

/** A dashboard capture for the panel: bled to the panel's foot from 1024 px, a plain framed shot below. */
interface PanelShot {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  crop?: ShotCrop;
  scale?: number;
}

const props = withDefaults(
  defineProps<{
    name: string;
    surface: "plain" | "tint";
    job: "show" | "prove" | "reassure" | "relief" | "answer" | "compare";
    kicker?: string;
    title: string;
    text?: string;
    flip?: boolean;
    shot?: PanelShot;
  }>(),
  { kicker: undefined, text: undefined, shot: undefined },
);
const bleed = computed(() => !!props.shot);
</script>

<template>
  <MkFold
    :id="props.name"
    :name="props.name"
    :surface="props.surface"
    :job="props.job"
    class="pr-fold"
  >
    <UContainer>
      <div
        class="pr-panel"
        :class="[props.surface === 'tint' ? 'pr-on-tint' : 'pr-on-plain', { 'pr-flip': flip }]"
      >
        <div class="pr-copy">
          <p v-if="kicker" class="mk-kicker mb-3">{{ kicker }}</p>
          <h2 class="mk-h2 text-highlighted">{{ title }}</h2>
          <p v-if="text" class="pr-text"><MkProse :text="text" /></p>
          <slot />
        </div>
        <div v-if="shot" class="pr-visual pr-bleed">
          <div class="pr-bleed-in">
            <MkPageBleed
              :src="shot.src"
              :alt="shot.alt"
              :width="shot.width"
              :height="shot.height"
              :crop="shot.crop"
              :scale="shot.scale ?? 1.45"
            />
          </div>
          <div class="pr-phone">
            <MkShot
              :src="shot.src"
              :alt="shot.alt"
              :width="shot.width ?? 1920"
              :height="shot.height ?? 1080"
            />
          </div>
        </div>
        <div v-else class="pr-visual pr-framed">
          <div class="pr-framed-in">
            <slot name="visual" />
          </div>
        </div>
        <div v-if="$slots.below" class="pr-below">
          <slot name="below" />
        </div>
      </div>
    </UContainer>
  </MkFold>
</template>

<style scoped>
/* The panel pads itself, so the fold keeps less of its own: the space between the words of two
   folds stays one fold step. */
.pr-fold {
  padding-block: 1.5rem;
}
.pr-panel {
  display: grid;
  overflow: hidden;
  border-radius: 0.75rem;
  border: 1px solid var(--ui-border-muted);
}
.pr-on-plain {
  background: linear-gradient(
    180deg,
    color-mix(in oklab, var(--mk-mark-soft) 45%, var(--mk-tint)) 0%,
    var(--mk-tint) 100%
  );
}
.pr-on-tint {
  background: var(--mk-card);
}
.pr-copy {
  display: flex;
  min-width: 0;
  flex-direction: column;
  padding: 1.5rem;
}
.pr-text {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.65;
  color: var(--ui-text-muted);
  text-wrap: pretty;
}
.pr-below {
  padding: 0 1.5rem 1.5rem;
}
.pr-visual {
  position: relative;
  min-width: 0;
}
.pr-framed {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 1.5rem 1.5rem;
}
.pr-framed-in {
  width: 100%;
  max-width: 40rem;
}
.pr-bleed-in {
  display: none;
}
.pr-phone {
  padding: 0 1.5rem 1.5rem;
}
@media (min-width: 640px) {
  .pr-copy {
    padding: 2.5rem;
  }
  .pr-framed,
  .pr-phone {
    padding: 0 2.5rem 2.5rem;
  }
  .pr-below {
    padding: 0 2.5rem 2.5rem;
  }
}
@media (min-width: 1024px) {
  .pr-panel {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
  .pr-copy {
    padding: 3rem;
  }
  .pr-flip .pr-visual {
    order: -1;
  }
  .pr-below {
    grid-column: 1 / -1;
    padding: 0 3rem 3rem;
  }
  /* Under a bled capture the list starts a step below the window's lower edge. */
  .pr-bleed + .pr-below {
    padding-top: 2.5rem;
  }
  .pr-framed {
    padding: 3rem;
  }
  .pr-flip .pr-framed {
    padding-right: 0;
  }
  .pr-panel:not(.pr-flip) .pr-framed {
    padding-left: 0;
  }
  .pr-phone {
    display: none;
  }
  .pr-bleed {
    min-height: 26rem;
    overflow: hidden;
  }
  .pr-bleed-in {
    display: block;
    position: absolute;
    inset: 3.5rem 0 0 0;
    height: auto;
  }
  .pr-flip .pr-bleed-in {
    left: 3.5rem;
  }
  .pr-flip .pr-bleed-in :deep(.pb-window) {
    border-top-right-radius: 1.125rem;
  }
  .pr-flip .pr-bleed-in :deep(.pb-window::after) {
    border-right: 1px solid var(--mk-ring);
  }
}
</style>
