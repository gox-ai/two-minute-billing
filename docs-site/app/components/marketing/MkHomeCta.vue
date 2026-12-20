<script setup lang="ts">
/**
 * The homepage's closing call to action: a light card, copy on the left, the subscription list
 * running off its right and bottom edges, from the edge of its sidebar. The card is as tall as its
 * words; the screenshot is cropped to the cell beside them.
 */
import MkCtaButton from "./MkCtaButton.vue";
import MkReveal from "./MkReveal.vue";

const modifiers = useShotModifiers();
</script>

<template>
  <section class="closing" data-cta-location="closing_cta">
    <MkReveal class="mx-auto max-w-(--ui-container) px-4 sm:px-6">
      <div class="cta mk-r">
        <div class="cta-copy">
          <h2 class="mk-h2 cta-title">
            Send your first invoice today. <span class="mk-tone">Then bill on schedule.</span>
          </h2>
          <p class="cta-body">
            Start accepting payments through your own gateway. Two Minute Billing sends recurring
            invoices, calculates tax, and retries failed payments. Or
            <ULink to="/open-source" class="font-medium text-primary hover:text-primary-700"
              >self-host the open-source billing engine</ULink
            >.
          </p>
          <div class="mt-8 flex flex-wrap items-center gap-6">
            <MkCtaButton place="close" />
            <ULink
              to="/pricing"
              class="inline-flex items-center gap-2.5 text-[1.0625rem] font-medium text-highlighted hover:text-primary"
            >
              <UIcon name="i-lucide-receipt" class="size-5" />
              See pricing
            </ULink>
          </div>
        </div>
        <div class="cta-shot">
          <div class="cta-window">
            <UColorModeImage
              light="/product/subscriptions-2026-11-11-light.webp"
              dark="/product/subscriptions-2026-11-11-dark.webp"
              alt="The subscriptions list in the Two Minute Billing dashboard"
              :width="1920"
              :height="1080"
              :modifiers="modifiers"
              loading="lazy"
              class="cta-img"
            />
          </div>
        </div>
      </div>
    </MkReveal>
  </section>
</template>

<style scoped>
/* Less than a fold step: the card's own padding is part of the gap. */
.closing {
  padding-block: 1.5rem 3rem;
}
.cta :deep(.mk-start-cta) {
  height: 3.375rem;
  padding-inline: 1.625rem;
  font-size: 1.0625rem;
}
.cta {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
  overflow: hidden;
  border-radius: 0.75rem;
  border: 1px solid var(--mk-indigo-line);
  background: var(--mk-indigo-wash);
}
.cta-copy {
  position: relative;
  z-index: 1;
  display: flex;
  min-width: 0;
  flex-direction: column;
  justify-content: center;
  padding: 2rem 2.5rem 2rem 3rem;
}
.cta-title {
  color: var(--ui-text-highlighted);
}
.cta-body {
  margin-top: 1rem;
  max-width: 32.5rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--ui-text-toned);
}
.cta-shot {
  min-width: 0;
  padding: 2.5rem 0 0 0.5rem;
}
/* The card is as tall as its words; the capture is cropped to the cell it gets. */
.cta-window {
  position: relative;
  height: 100%;
  overflow: hidden;
  border-radius: 8px 0 0 0;
  border: 1px solid var(--ui-border);
  border-right: 0;
  border-bottom: 0;
  background: var(--mk-card);
}
/* Start at source x 262: past the dashboard's sidebar and its collapse toggle. */
.cta-window :deep(.cta-img) {
  position: absolute;
  top: 0;
  left: -8.36rem;
  width: 61.25rem;
  max-width: none;
}
@media (max-width: 900px) {
  .cta {
    grid-template-columns: 1fr;
  }
  .cta-copy {
    padding: 1.75rem 1.5rem 0.5rem;
  }
  .cta-shot {
    height: 20rem;
    min-height: 0;
    padding: 2.5rem 0 0 1.5rem;
  }
  .cta-window :deep(.cta-img) {
    position: relative;
    left: -5.46rem;
    width: 40rem;
  }
}
</style>
