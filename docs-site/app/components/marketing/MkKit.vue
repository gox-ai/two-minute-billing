<script setup lang="ts">
/**
 * The page kit, mounted once at the end of a page's template: the sticky call bar, the call
 * dialog every `data-cta` control opens, the exit offer and the host for MkLink previews. All its
 * words come from the page: the offer (`title`, `reason`, `points`) and, for the exit offer, what
 * each fold is about (`topics`).
 *
 *   <MkKit title="Start billing on your own gateway" :reason="reason" :points="points" />
 */
import MkCallDialog from "./MkCallDialog.vue";
import MkExitOffer from "./MkExitOffer.vue";
import MkLinkCard from "./MkLinkCard.vue";
import MkStickyCta from "./MkStickyCta.vue";

const props = withDefaults(
  defineProps<{
    /** The offer as a title, for the dialogs. */
    title: string;
    /** The reason line beside every main button: what signing up costs and gives. At most 70 characters. */
    reason: string;
    /** Three short points the call dialog lists. */
    points: string[];
    topics?: Record<string, string>;
    /** The exit offer's title when it has nothing page-specific to say. */
    exitTitle?: string;
    label?: string;
    /** The page's plan currency (region pages), for the exit offer's Free plan price. */
    currency?: "USD" | "EUR" | "INR";
  }>(),
  {
    topics: () => ({}),
    exitTitle: "Every feature, free to start",
    label: "Start for free",
    currency: "USD",
  },
);
</script>

<template>
  <MkStickyCta :line="props.reason" :label="props.label" />
  <MkCallDialog :title="props.title" :reason="props.reason" :points="props.points" />
  <MkExitOffer
    :title="props.exitTitle"
    :topic-title="props.title"
    :reason="props.reason"
    :topics="props.topics"
    :label="props.label"
    :points="props.points"
    :currency="props.currency"
  />
  <MkLinkCard />
</template>
