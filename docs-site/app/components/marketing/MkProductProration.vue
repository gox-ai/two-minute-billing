<script setup lang="ts">
/**
 * A worked proration example on /product/subscriptions: two example plans, the direction of the
 * change and the day it happens. Unused time on the old plan is credited, the new plan is
 * charged for the rest of the period, and the renewal date stays put. An upgrade's difference is
 * due now; a downgrade's difference becomes account credit for the next invoice, never a refund
 * to the card (src/modules/subscriptions: proration.ts, downgrade-credit.ts). Example figures,
 * before tax, worked by the day; the product's own preview adds the tax.
 */
import { queryNumber, queryOneOf, useQueryState } from "~/composables/useQueryState";
import MkHint from "./MkHint.vue";

const SMALL = { name: "Team", price: 60 };
const BIG = { name: "Business", price: 150 };
const DAYS = 30;

const dir = useQueryState<"up" | "down">("change", "up", queryOneOf(["up", "down"] as const));
const day = useQueryState("day", 16, queryNumber(2, 30));
const kit = useGrowthKit();
watch(dir, (d) => kit.event("proration_direction", "tool", { direction: d }));

const from = computed(() => (dir.value === "up" ? SMALL : BIG));
const to = computed(() => (dir.value === "up" ? BIG : SMALL));
/** Days left in the period, the change day included. */
const left = computed(() => DAYS - day.value + 1);
const part = (price: number) => Math.round((price * left.value * 100) / DAYS) / 100;
const credit = computed(() => part(from.value.price));
const charge = computed(() => part(to.value.price));
const net = computed(() => Math.round((charge.value - credit.value) * 100) / 100);
const usd = (n: number) =>
  `$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
</script>

<template>
  <form class="pp" data-tool aria-labelledby="pp-title" @submit.prevent>
    <p id="pp-title" class="mk-label">Example: a change in a 30-day month</p>
    <div class="pp-controls">
      <MkHint
        id="sub-proration"
        text="Move the day"
        controls="#pp-day, .pp-dir input"
        class="pp-hint"
      />
      <div class="pp-dir" role="radiogroup" aria-label="Direction of the change">
        <label :class="{ on: dir === 'up' }">
          <input v-model="dir" type="radio" name="pp-dir" value="up" />
          <span>Upgrade</span>
        </label>
        <label :class="{ on: dir === 'down' }">
          <input v-model="dir" type="radio" name="pp-dir" value="down" />
          <span>Downgrade</span>
        </label>
      </div>
      <label for="pp-day" class="pp-day-label">
        Change on day <output for="pp-day">{{ day }}</output> of {{ DAYS }}
      </label>
      <input
        id="pp-day"
        v-model.number="day"
        class="pp-range"
        type="range"
        min="2"
        :max="DAYS"
        :aria-valuetext="`Day ${day} of ${DAYS}`"
      />
    </div>
    <dl class="pp-lines" aria-live="polite">
      <div>
        <dt>Unused time on {{ from.name }} ({{ usd(from.price) }} a month)</dt>
        <dd>−{{ usd(credit) }}</dd>
      </div>
      <div>
        <dt>Rest of the period on {{ to.name }} ({{ usd(to.price) }} a month)</dt>
        <dd>{{ usd(charge) }}</dd>
      </div>
      <div class="pp-total">
        <dt>{{ net >= 0 ? "Due today, before tax" : "Credit for the next invoice" }}</dt>
        <dd>{{ usd(net) }}</dd>
      </div>
    </dl>
    <p class="pp-note">
      {{ left }} of {{ DAYS }} days are left. The renewal date stays put{{
        net < 0 ? ", and the card is not refunded" : ""
      }}. Example figures, before tax.
    </p>
  </form>
</template>

<style scoped>
.pp {
  display: grid;
  gap: 1.25rem;
  padding: 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: var(--mk-shadow);
}
.pp-controls {
  position: relative;
  display: grid;
  gap: 0.75rem;
}
.pp-hint {
  right: 0;
  top: -1.75rem;
}
.pp-dir {
  display: inline-grid;
  grid-template-columns: 1fr 1fr;
  width: fit-content;
  padding: 3px;
  border-radius: 0.5rem;
  background: var(--mk-plain-soft);
  box-shadow: inset 0 0 0 1px var(--mk-plain-line);
}
.pp-dir label {
  position: relative;
  padding: 0.375rem 0.875rem;
  border-radius: 0.375rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--ui-text-muted);
  cursor: pointer;
}
.pp-dir label.on {
  background: var(--mk-card);
  color: var(--ui-text-highlighted);
  box-shadow:
    0 1px 2px rgb(16 24 40 / 0.08),
    0 0 0 1px var(--ui-border);
}
.pp-dir input {
  position: absolute;
  opacity: 0;
  inset: 0;
  cursor: pointer;
}
.pp-dir label:has(input:focus-visible) {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.pp-day-label {
  font-size: 0.9375rem;
  color: var(--ui-text-toned);
}
.pp-day-label output {
  font-weight: 600;
  color: var(--ui-text-highlighted);
  font-variant-numeric: tabular-nums;
}
.pp-range {
  width: 100%;
  height: 1.5rem;
  accent-color: var(--ui-primary);
  cursor: pointer;
}
.pp-range:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.pp-lines {
  display: grid;
  border-top: 1px solid var(--ui-border);
}
.pp-lines > div {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  padding-block: 0.75rem;
  border-bottom: 1px solid var(--ui-border-muted);
  font-size: 0.9375rem;
}
.pp-lines dt {
  color: var(--ui-text-muted);
}
.pp-lines dd {
  font-variant-numeric: tabular-nums;
  color: var(--ui-text-highlighted);
  white-space: nowrap;
}
.pp-total {
  border-bottom: 0 !important;
}
.pp-total dt,
.pp-total dd {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.pp-total dd {
  font-size: 1.25rem;
}
.pp-note {
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--ui-text-muted);
}
</style>
