<script setup lang="ts">
/**
 * "Which correction do I need?" on /product/invoicing: the reader selects what went wrong with
 * an issued invoice and reads the document that corrects it and what it does. An issued
 * invoice's amounts never change (src/modules/credit-notes, src/modules/invoicing READMEs).
 */
import { queryOneOf, useQueryState } from "~/composables/useQueryState";
import MkHint from "./MkHint.vue";

interface Case {
  key: string;
  ask: string;
  doc: string;
  icon: string;
  does: string[];
}

const CASES: Case[] = [
  {
    key: "less",
    ask: "The invoice is unpaid, and the customer should owe less",
    doc: "Adjustment credit note",
    icon: "i-lucide-file-minus",
    does: [
      "Reduces what is owed on the invoice",
      "Keeps its own number and reason",
      "The original invoice stays as it was sent",
    ],
  },
  {
    key: "back",
    ask: "The invoice was paid, and you owe money back",
    doc: "Refundable credit note",
    icon: "i-lucide-file-check",
    does: [
      "Becomes credit on the customer's account",
      "Refund it to the card, or let it pay the next invoice",
      "The refund records the credit note it came from",
    ],
  },
  {
    key: "never",
    ask: "The invoice should never have existed",
    doc: "Void",
    icon: "i-lucide-file-x",
    does: [
      "Reverses the invoice's accounting",
      "Gives back a single-use coupon code it used",
      "The invoice shows as Voided everywhere",
    ],
  },
  {
    key: "lost",
    ask: "You have given up on collecting it",
    doc: "Write off",
    icon: "i-lucide-ban",
    does: [
      "Records the amount as bad debt",
      "Keeps the reason you give",
      "Is booked as an adjustment credit note, so the record reads in order",
    ],
  },
];

const pick = useQueryState("case", "less", queryOneOf(CASES.map((x) => x.key)));
const c = computed(() => CASES.find((x) => x.key === pick.value)!);
const kit = useGrowthKit();
watch(pick, (k) => kit.event("correction_select", "tool", { case: k }));
</script>

<template>
  <form class="pc" data-tool aria-labelledby="pc-legend" @submit.prevent>
    <fieldset class="pc-cases">
      <legend id="pc-legend" class="mk-label">What went wrong?</legend>
      <MkHint
        id="invoice-correction"
        text="Select a case"
        controls=".pc-case input"
        class="pc-hint"
      />
      <label v-for="x in CASES" :key="x.key" class="pc-case" :class="{ on: pick === x.key }">
        <input v-model="pick" type="radio" name="pc-case" :value="x.key" />
        <span>{{ x.ask }}</span>
      </label>
    </fieldset>
    <div class="pc-out" aria-live="polite">
      <p class="pc-doc">
        <UIcon :name="c.icon" class="size-5 shrink-0" />
        {{ c.doc }}
      </p>
      <ul class="mk-ticks pc-does">
        <li v-for="d in c.does" :key="d">{{ d }}</li>
      </ul>
    </div>
  </form>
</template>

<style scoped>
.pc {
  display: grid;
  gap: 1.25rem;
  padding: 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: var(--mk-shadow);
}
.pc-cases {
  position: relative;
  display: grid;
  gap: 0.5rem;
  min-width: 0;
}
.pc-cases legend {
  margin-bottom: 0.5rem;
}
.pc-hint {
  right: 0;
  top: -1.5rem;
}
.pc-case {
  position: relative;
  padding: 0.625rem 0.875rem;
  border-radius: 0.5rem;
  border: 1px solid var(--ui-border);
  font-size: 0.9375rem;
  line-height: 1.45;
  color: var(--ui-text-toned);
  cursor: pointer;
}
.pc-case.on {
  border-color: var(--ui-primary);
  background: color-mix(in oklab, var(--ui-primary) 8%, transparent);
  color: var(--ui-text-highlighted);
}
.pc-case input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
.pc-case:has(input:focus-visible) {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.pc-out {
  padding-top: 1.25rem;
  border-top: 1px solid var(--ui-border);
}
.pc-doc {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.pc-doc svg {
  color: var(--mk-plain);
}
.pc-does {
  margin-top: 0.875rem;
  font-size: 0.9375rem;
  color: var(--ui-text-toned);
}
</style>
