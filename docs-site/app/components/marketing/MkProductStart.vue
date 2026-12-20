<script setup lang="ts">
/**
 * "Where to start" on /product: the reader selects their kind of business and reads the parts of
 * the product they set up first, with the solution page written for them. Descriptions come from
 * the site map (utils/site.ts SOLUTIONS); the parts are the product pages that business sets up
 * first.
 */
import { queryOneOf, useQueryState } from "~/composables/useQueryState";
import MkHint from "./MkHint.vue";
import MkProse from "./MkProse.vue";

interface Kind {
  key: string;
  label: string;
  to: string;
  /** The link's words to the solution page. */
  go: string;
  parts: string[];
}

const KINDS: Kind[] = [
  {
    key: "saas",
    label: "SaaS",
    to: "/solutions/saas",
    go: "billing for SaaS",
    parts: ["Subscriptions", "Checkout and portal", "Recovery"],
  },
  {
    key: "usage",
    label: "Usage-based",
    to: "/solutions/usage",
    go: "usage-based billing",
    parts: ["Subscriptions", "Invoicing", "Reporting"],
  },
  {
    key: "ai",
    label: "AI products",
    to: "/solutions/ai-billing",
    go: "billing for AI products",
    parts: ["Subscriptions", "Invoicing", "Checkout and portal"],
  },
  {
    key: "ecommerce",
    label: "Ecommerce",
    to: "/solutions/ecommerce",
    go: "ecommerce billing",
    parts: ["Subscriptions", "Checkout and portal", "Recovery"],
  },
  {
    key: "us",
    label: "United States",
    to: "/solutions/us",
    go: "billing in the United States",
    parts: ["Tax", "Payments", "Invoicing"],
  },
  {
    key: "europe",
    label: "Europe",
    to: "/solutions/europe",
    go: "billing in Europe",
    parts: ["Tax", "Payments", "Invoicing"],
  },
  {
    key: "india",
    label: "India",
    to: "/solutions/india",
    go: "billing in India",
    parts: ["Tax", "Payments", "Invoicing"],
  },
  {
    key: "developers",
    label: "Developers",
    to: "/solutions/developers",
    go: "billing for developers",
    parts: ["Subscriptions", "Payments", "Reporting"],
  },
];

const pick = useQueryState("kind", "saas", queryOneOf(KINDS.map((x) => x.key)));
const kind = computed(() => KINDS.find((k) => k.key === pick.value)!);
const site = computed(() => SOLUTIONS.find((s) => s.to === kind.value.to));
const partLinks = computed(() =>
  kind.value.parts.map((p) => PRODUCT.find((l) => l.label === p)).filter((l): l is SiteLink => !!l),
);
const kit = useGrowthKit();
watch(pick, (k) => kit.event("business_kind_select", "tool", { kind: k }));
</script>

<template>
  <form class="pst" data-tool aria-labelledby="pst-legend" @submit.prevent>
    <fieldset class="pst-kinds">
      <legend id="pst-legend" class="mk-label">Your business</legend>
      <MkHint
        id="product-start"
        text="Select your business"
        controls=".pst-kind input"
        class="pst-hint"
      />
      <div class="pst-row" role="radiogroup" aria-labelledby="pst-legend">
        <label v-for="k in KINDS" :key="k.key" class="pst-kind" :class="{ on: pick === k.key }">
          <input v-model="pick" type="radio" name="pst-kind" :value="k.key" />
          <span>{{ k.label }}</span>
        </label>
      </div>
    </fieldset>
    <div class="pst-out" aria-live="polite">
      <p class="pst-desc">{{ site?.description }}</p>
      <p class="mk-label mt-5">Set up first</p>
      <ol class="pst-parts">
        <li v-for="(p, i) in partLinks" :key="p.to">
          <span class="pst-n">{{ i + 1 }}</span>
          <UIcon :name="p.icon ?? 'i-lucide-box'" class="mk-ico size-4.5 shrink-0" />
          <span>
            <b>{{ p.label }}</b>
            <span>{{ p.description }}</span>
          </span>
        </li>
      </ol>
      <p class="pst-go">
        <MkProse :text="`All of it, for your kind of business: [${kind.go}](${kind.to}).`" />
      </p>
    </div>
  </form>
</template>

<style scoped>
.pst {
  display: grid;
  gap: 1.5rem;
  padding: 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: var(--mk-shadow);
}
@media (min-width: 1024px) {
  .pst {
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    gap: 2.5rem;
    padding: 1.5rem;
  }
}
.pst-kinds {
  position: relative;
  min-width: 0;
}
.pst-hint {
  right: 0;
  top: 0;
}
.pst-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.875rem;
}
.pst-kind {
  position: relative;
  padding: 0.4375rem 0.875rem;
  border-radius: 999px;
  border: 1px solid var(--ui-border);
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--ui-text-toned);
  cursor: pointer;
}
.pst-kind.on {
  border-color: var(--ui-primary);
  background: color-mix(in oklab, var(--ui-primary) 10%, transparent);
  color: var(--ui-text-highlighted);
}
.pst-kind input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
.pst-kind:has(input:focus-visible) {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.pst-desc {
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--ui-text-highlighted);
}
.pst-parts {
  display: grid;
  gap: 0.875rem;
  margin-top: 0.75rem;
}
.pst-parts li {
  display: flex;
  align-items: flex-start;
  gap: 0.625rem;
}
.pst-parts li > span:last-child {
  display: grid;
  gap: 0.125rem;
  font-size: 0.875rem;
  line-height: 1.55;
  color: var(--ui-text-muted);
}
.pst-parts b {
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.pst-n {
  display: grid;
  place-items: center;
  width: 1.375rem;
  height: 1.375rem;
  flex-shrink: 0;
  border-radius: 999px;
  background: var(--mk-plain-soft);
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--mk-plain);
}
.pst-go {
  margin-top: 1.25rem;
  font-size: 0.9375rem;
  color: var(--ui-text-muted);
}
</style>
