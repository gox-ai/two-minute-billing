<script setup lang="ts">
/**
 * "How one subscription counts toward MRR" on /product/reporting: an example price, billing
 * period, quantity and percentage discount give the subscription's MRR and ARR. As in the engine
 * (computeSubscriptionMrr, metrics README): a yearly price counts one twelfth a month, discounts
 * are netted, a subscription in trial counts zero, and usage and one-off charges stay out.
 */
import { queryNumber, useQueryState } from "~/composables/useQueryState";
import MkHint from "./MkHint.vue";

const price = useQueryState("price", 1200, queryNumber(0, 1e9));
const yearly = useQueryState(
  "billing",
  true,
  (r) => (r === "year" ? true : r === "month" ? false : undefined),
  (v) => (v ? "year" : "month"),
);
const qty = useQueryState("qty", 1, queryNumber(0, 1e6));
const off = useQueryState("discount", 0, queryNumber(0, 100));
const trial = useQueryState(
  "trial",
  false,
  (r) => (r === "on" ? true : undefined),
  (v) => (v ? "on" : ""),
);
const kit = useGrowthKit();
watch(yearly, (y) => kit.event("mrr_period", "tool", { period: y ? "year" : "month" }));

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));
const mrr = computed(() => {
  if (trial.value) return 0;
  const p = clamp(price.value, 0, 1_000_000);
  const q = clamp(Math.round(qty.value), 0, 10_000);
  const d = clamp(off.value, 0, 100);
  return (p * q * (1 - d / 100)) / (yearly.value ? 12 : 1);
});
const usd = (n: number) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
</script>

<template>
  <form class="pm" data-tool aria-labelledby="pm-title" @submit.prevent>
    <p id="pm-title" class="mk-label">Example: one subscription</p>
    <div class="pm-inputs">
      <MkHint
        id="reporting-mrr"
        text="Change a value"
        controls=".pm-inputs input, .pm-inputs button"
        class="pm-hint"
      />
      <label class="pm-field">
        <span>Price</span>
        <span class="pm-money"
          ><i aria-hidden="true">$</i
          ><input v-model.number="price" type="number" min="0" step="1" inputmode="decimal"
        /></span>
      </label>
      <div class="pm-field">
        <span id="pm-period">Billed</span>
        <div class="pm-seg" role="group" aria-labelledby="pm-period">
          <button type="button" :aria-pressed="!yearly" @click="yearly = false">Monthly</button>
          <button type="button" :aria-pressed="yearly" @click="yearly = true">Yearly</button>
        </div>
      </div>
      <label class="pm-field">
        <span>Seats</span>
        <input v-model.number="qty" type="number" min="0" step="1" />
      </label>
      <label class="pm-field">
        <span>Discount, %</span>
        <input v-model.number="off" type="number" min="0" max="100" step="1" />
      </label>
      <label class="pm-trial">
        <input v-model="trial" type="checkbox" />
        In a free trial
      </label>
    </div>
    <dl class="pm-out" aria-live="polite">
      <div>
        <dt>MRR</dt>
        <dd>{{ usd(mrr) }}</dd>
      </div>
      <div>
        <dt>ARR</dt>
        <dd>{{ usd(mrr * 12) }}</dd>
      </div>
    </dl>
    <p class="pm-note">
      {{
        trial
          ? "A subscription in trial counts zero until it starts to pay."
          : yearly
            ? "A yearly price counts one twelfth each month."
            : "A monthly price counts in full each month."
      }}
      Usage and one-off charges stay out of MRR.
    </p>
  </form>
</template>

<style scoped>
.pm {
  display: grid;
  gap: 1.25rem;
  padding: 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: var(--mk-shadow);
}
.pm-inputs {
  position: relative;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.875rem;
}
.pm-hint {
  right: 0;
  top: -1.75rem;
}
.pm-field {
  display: grid;
  gap: 0.375rem;
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--ui-text-muted);
}
.pm-field input,
.pm-money {
  width: 100%;
  height: 2.375rem;
  padding: 0 0.75rem;
  border: 1px solid var(--ui-border-accented);
  border-radius: 0.5rem;
  background: var(--ui-bg);
  font-size: 0.9375rem;
  font-variant-numeric: tabular-nums;
  color: var(--ui-text-highlighted);
}
.pm-money {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}
.pm-money i {
  font-style: normal;
  color: var(--ui-text-muted);
}
.pm-money input {
  height: 100%;
  padding: 0;
  border: 0;
  background: transparent;
}
.pm-field input:focus-visible,
.pm-money:focus-within {
  outline: 2px solid var(--ui-primary);
  outline-offset: 1px;
}
.pm-money input:focus-visible {
  outline: none;
}
.pm-seg {
  display: grid;
  grid-template-columns: 1fr 1fr;
  height: 2.375rem;
  padding: 3px;
  border-radius: 0.5rem;
  background: var(--mk-plain-soft);
  box-shadow: inset 0 0 0 1px var(--mk-plain-line);
}
.pm-seg button {
  border-radius: 0.375rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--ui-text-muted);
  cursor: pointer;
}
.pm-seg button[aria-pressed="true"] {
  background: var(--mk-card);
  color: var(--ui-text-highlighted);
  box-shadow:
    0 1px 2px rgb(16 24 40 / 0.08),
    0 0 0 1px var(--ui-border);
}
.pm-seg button:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 1px;
}
.pm-trial {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  grid-column: 1 / -1;
  font-size: 0.875rem;
  color: var(--ui-text-toned);
  cursor: pointer;
}
.pm-trial input {
  width: 1rem;
  height: 1rem;
  accent-color: var(--ui-primary);
}
.pm-out {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
  padding-top: 1.25rem;
  border-top: 1px solid var(--ui-border);
}
.pm-out dt {
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
.pm-out dd {
  font-size: 1.5rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--ui-text-highlighted);
}
.pm-note {
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--ui-text-muted);
}
</style>
