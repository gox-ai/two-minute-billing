<script setup lang="ts">
/**
 * The product pages' trust fold: the three rules finance asks about first, in one ruled row,
 * with a link to /security in the running text. Each rule is enforced in the engine.
 * `lead` is the page's own sentence about what the three rules mean for its subject.
 */
import MkFold from "./MkFold.vue";
import MkProse from "./MkProse.vue";

const props = withDefaults(
  defineProps<{
    surface?: "plain" | "tint";
    title?: string;
    lead: string;
  }>(),
  { surface: "tint", title: "Money you can trace, cards you never hold" },
);

const items = [
  {
    icon: "i-lucide-book-lock",
    title: "An append-only ledger",
    body: "Balances come from double-entry records. A correction is a new entry, so every figure traces back to the rows behind it.",
  },
  {
    icon: "i-lucide-shield-check",
    title: "PCI DSS SAQ-A scope",
    body: "Card numbers go from the browser straight to your payment gateway. They never reach our servers or yours.",
  },
  {
    icon: "i-lucide-scroll-text",
    title: "An audit log",
    body: "Who changed what, from the dashboard or the API, with the values before and after.",
  },
];
</script>

<template>
  <MkFold id="trust" name="trust" :surface="props.surface" job="reassure">
    <UContainer>
      <div class="pt-head">
        <h2 class="mk-h3 text-highlighted">{{ props.title }}</h2>
        <p class="pt-lead"><MkProse :text="props.lead" /></p>
      </div>
      <ul class="mk-plain pt-list">
        <li v-for="i in items" :key="i.title">
          <UIcon :name="i.icon" class="mk-ico mt-0.5 size-5 shrink-0" />
          <div class="min-w-0">
            <h3 class="font-medium text-highlighted">{{ i.title }}</h3>
            <p class="mt-1 text-sm leading-relaxed text-muted">{{ i.body }}</p>
          </div>
        </li>
      </ul>
    </UContainer>
  </MkFold>
</template>

<style scoped>
.pt-head {
  display: grid;
  gap: 0.75rem;
  max-width: 48rem;
}
.pt-lead {
  font-size: 1rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.pt-list {
  display: grid;
  gap: 1.5rem;
  margin-top: 1.5rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--ui-border);
}
.pt-list > li {
  display: flex;
  gap: 0.75rem;
}
@media (min-width: 768px) {
  .pt-list {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
