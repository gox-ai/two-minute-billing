<script setup lang="ts">
/**
 * "What Billy does with a question" on /product/ai-assistant: the reader selects an example
 * question and reads what Billy reads and what comes back. No figures: the behavior is from the
 * ask-billy guide and the assistant README (checked figures, record cards, links, changes that
 * wait for Confirm, money changes behind a second switch).
 */
import { queryOneOf, useQueryState } from "~/composables/useQueryState";
import MkHint from "./MkHint.vue";

interface Q {
  key: string;
  q: string;
  reads: string;
  gives: string[];
}

const QS: Q[] = [
  {
    key: "paid",
    q: "How much did this customer pay this year?",
    reads: "The customer's paid invoices and refunds, with your permissions.",
    gives: [
      "The total, with each figure found in your data",
      "The invoices behind it as record cards",
      "A link to the customer's page",
    ],
  },
  {
    key: "mrr",
    q: "Why did MRR drop last month?",
    reads: "The month's MRR movements: new, expansion, reactivation, contraction and churn.",
    gives: [
      "The movements that explain the drop",
      "The subscriptions behind the largest ones",
      "Questions to ask next",
    ],
  },
  {
    key: "unpaid",
    q: "Which customers have unpaid invoices?",
    reads: "Open invoices that are past due, and their customers.",
    gives: [
      "A table of the customers and amounts",
      "Each row opens its invoice",
      "A link to the screen where you act",
    ],
  },
  {
    key: "refund",
    q: "Refund the last invoice for this customer",
    reads: "The invoice, its payment and the refund the billing engine would book.",
    gives: [
      "A change card with the exact refund",
      "Nothing happens until you select Confirm",
      "Money changes need a second switch first",
    ],
  },
];

const pick = useQueryState("question", "paid", queryOneOf(QS.map((x) => x.key)));
const q = computed(() => QS.find((x) => x.key === pick.value)!);
const kit = useGrowthKit();
watch(pick, (k) => kit.event("billy_question_select", "tool", { question: k }));
</script>

<template>
  <form class="pa" data-tool aria-labelledby="pa-legend" @submit.prevent>
    <fieldset class="pa-qs">
      <legend id="pa-legend" class="mk-label">Example questions</legend>
      <MkHint id="billy-question" text="Select a question" controls=".pa-q input" class="pa-hint" />
      <label v-for="x in QS" :key="x.key" class="pa-q" :class="{ on: pick === x.key }">
        <input v-model="pick" type="radio" name="pa-q" :value="x.key" />
        <span>“{{ x.q }}”</span>
      </label>
    </fieldset>
    <div class="pa-out" aria-live="polite">
      <p class="mk-label">Billy reads</p>
      <p class="pa-reads">{{ q.reads }}</p>
      <p class="mk-label mt-3">You get</p>
      <ul class="mk-ticks pa-gives">
        <li v-for="g in q.gives" :key="g">{{ g }}</li>
      </ul>
    </div>
  </form>
</template>

<style scoped>
.pa {
  display: grid;
  gap: 1.5rem;
  padding: 1.25rem 1.25rem 0.75rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: var(--mk-shadow);
}
@media (min-width: 768px) {
  .pa {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
}
.pa-qs {
  position: relative;
  display: grid;
  gap: 0.5rem;
  min-width: 0;
}
.pa-qs legend {
  margin-bottom: 0.5rem;
}
.pa-hint {
  right: 0;
  top: -1.5rem;
}
.pa-q {
  position: relative;
  padding: 0.625rem 0.875rem;
  border-radius: 0.5rem;
  border: 1px solid var(--ui-border);
  font-size: 0.9375rem;
  line-height: 1.45;
  color: var(--ui-text-toned);
  cursor: pointer;
}
.pa-q.on {
  border-color: var(--ui-primary);
  background: color-mix(in oklab, var(--ui-primary) 8%, transparent);
  color: var(--ui-text-highlighted);
}
.pa-q input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
.pa-q:has(input:focus-visible) {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.pa-out {
  display: grid;
  align-content: start;
  gap: 0.375rem;
}
.pa-reads {
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-highlighted);
}
.pa-gives {
  margin-top: 0.25rem;
  font-size: 0.9375rem;
  color: var(--ui-text-toned);
}
</style>
