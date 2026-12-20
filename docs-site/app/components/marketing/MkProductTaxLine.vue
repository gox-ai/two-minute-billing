<script setup lang="ts">
/**
 * "Which tax goes on this line" on /product/tax: the reader selects a customer and reads what the
 * engine puts on the invoice line and why. Follows the determination order in src/modules/tax
 * README: exempt, no region, zero-rated, reverse charge, then the region's components (a
 * state's own rates win over the region default; GST is intra- or inter-state by place of supply).
 */
import { queryOneOf, useQueryState } from "~/composables/useQueryState";
import MkHint from "./MkHint.vue";

interface Case {
  key: string;
  label: string;
  line: string;
  why: string;
}

const CASES: Case[] = [
  {
    key: "us-state",
    label: "US customer, a state with its own rate",
    line: "Sales tax at the rate you set for that state",
    why: "The customer's state is the place of supply, and a state's own rate wins over your US default.",
  },
  {
    key: "us-other",
    label: "US customer, any other state",
    line: "Your US default rate, which can be zero",
    why: "Set a rate only for the states where you collect sales tax. You decide where you owe it.",
  },
  {
    key: "eu-b2b",
    label: "EU business with a VAT number",
    line: "No VAT, with the reverse-charge note",
    why: "The obligation moves to the buyer. The VAT number is checked against the VIES register first.",
  },
  {
    key: "eu-b2c",
    label: "Consumer in a country you sell to",
    line: "That country's VAT, at your rate",
    why: "The customer's country decides, from the tax region you added for it.",
  },
  {
    key: "in-intra",
    label: "India, same state as you",
    line: "CGST and SGST (or UTGST)",
    why: "Seller state and place of supply are the same, so the intra-state components apply.",
  },
  {
    key: "in-inter",
    label: "India, another state",
    line: "IGST",
    why: "Seller state and place of supply differ, so the inter-state component applies.",
  },
  {
    key: "exempt",
    label: "Customer marked exempt",
    line: "No tax",
    why: "The exemption is recorded as the reason on each line.",
  },
  {
    key: "none",
    label: "A country with no tax region",
    line: "No tax",
    why: "The line records why: you have no rate for that country.",
  },
];

const pick = useQueryState("case", "us-state", queryOneOf(CASES.map((x) => x.key)));
const c = computed(() => CASES.find((x) => x.key === pick.value)!);
const kit = useGrowthKit();
watch(pick, (k) => kit.event("tax_case_select", "tool", { case: k }));
</script>

<template>
  <form class="tl" data-tool aria-labelledby="tl-legend" @submit.prevent>
    <fieldset class="tl-cases">
      <legend id="tl-legend" class="mk-label">Your customer</legend>
      <MkHint id="tax-case" text="Select a customer" controls=".tl-case input" class="tl-hint" />
      <div class="tl-row">
        <label v-for="x in CASES" :key="x.key" class="tl-case" :class="{ on: pick === x.key }">
          <input v-model="pick" type="radio" name="tl-case" :value="x.key" />
          <span>{{ x.label }}</span>
        </label>
      </div>
    </fieldset>
    <div class="tl-out" aria-live="polite">
      <p class="mk-label">On the invoice line</p>
      <p class="tl-line">{{ c.line }}</p>
      <p class="tl-why">{{ c.why }}</p>
    </div>
  </form>
</template>

<style scoped>
.tl {
  display: grid;
  gap: 1.25rem;
  padding: 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: var(--mk-shadow);
}
.tl-cases {
  position: relative;
  min-width: 0;
}
.tl-hint {
  right: 0;
  top: 0;
}
.tl-row {
  display: grid;
  gap: 0.5rem;
  margin-top: 0.75rem;
}
@media (min-width: 640px) {
  .tl-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.tl-case {
  position: relative;
  padding: 0.5rem 0.75rem;
  border-radius: 0.5rem;
  border: 1px solid var(--ui-border);
  font-size: 0.875rem;
  line-height: 1.4;
  color: var(--ui-text-toned);
  cursor: pointer;
}
.tl-case.on {
  border-color: var(--ui-primary);
  background: color-mix(in oklab, var(--ui-primary) 8%, transparent);
  color: var(--ui-text-highlighted);
}
.tl-case input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
.tl-case:has(input:focus-visible) {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.tl-out {
  display: grid;
  gap: 0.375rem;
  padding-top: 1.25rem;
  border-top: 1px solid var(--ui-border);
}
.tl-line {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.tl-why {
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-muted);
}
</style>
