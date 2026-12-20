<script setup lang="ts">
/**
 * "What happens to this decline" on /product/recovery: the reader selects a decline reason and
 * reads what Smart decline handling does with it, and when adaptive timing would retry it.
 * From the recover-failed-payments guide (Settings → Dunning): Smart is a setting, Fixed is the
 * default; adaptive timing is Smart-only and off until turned on.
 */
import { queryOneOf, useQueryState } from "~/composables/useQueryState";
import MkHint from "./MkHint.vue";

interface Decline {
  key: string;
  label: string;
  kind: "Temporary" | "Customer must act" | "Never retry";
  smart: string;
  timing: string;
}

const DECLINES: Decline[] = [
  {
    key: "funds",
    label: "Insufficient funds",
    kind: "Temporary",
    smart: "Retried. The customer is emailed a link to pay or change the card meanwhile.",
    timing:
      "On the next likely payday: the 1st, the 15th or month-end, at 10:00 where the card was issued.",
  },
  {
    key: "network",
    label: "Network error",
    kind: "Temporary",
    smart: "Retried. The problem was on the way to the bank, not with the card.",
    timing: "Within hours.",
  },
  {
    key: "generic",
    label: "Generic decline",
    kind: "Temporary",
    smart: "Retried, and the customer is emailed a link to pay or change the card.",
    timing: "A few days apart, at 10:00 where the card was issued.",
  },
  {
    key: "expired",
    label: "Expired card",
    kind: "Customer must act",
    smart:
      "Not retried. The invoice pauses and the customer is reminded until they update their payment method.",
    timing: "No retry: the same card would fail again.",
  },
  {
    key: "mandate",
    label: "Cancelled mandate",
    kind: "Customer must act",
    smart: "Not retried. The invoice pauses and the customer is asked for a new payment method.",
    timing: "No retry: the same mandate would fail again.",
  },
  {
    key: "stolen",
    label: "Card reported stolen",
    kind: "Never retry",
    smart: "Stopped at once. The card is never charged again.",
    timing: "No retry, whatever the setting.",
  },
];

const pick = useQueryState("reason", "funds", queryOneOf(DECLINES.map((x) => x.key)));
const adaptive = useQueryState(
  "adaptive",
  false,
  (r) => (r === "on" ? true : undefined),
  (v) => (v ? "on" : ""),
);
const d = computed(() => DECLINES.find((x) => x.key === pick.value)!);
const kit = useGrowthKit();
watch(pick, (k) => kit.event("decline_select", "tool", { reason: k }));
</script>

<template>
  <form class="pd" data-tool aria-labelledby="pd-legend" @submit.prevent>
    <fieldset class="pd-reasons">
      <legend id="pd-legend" class="mk-label">The reason the bank gave</legend>
      <MkHint
        id="recovery-decline"
        text="Select a reason"
        controls=".pd-reason input"
        class="pd-hint"
      />
      <div class="pd-row">
        <label v-for="x in DECLINES" :key="x.key" class="pd-reason" :class="{ on: pick === x.key }">
          <input v-model="pick" type="radio" name="pd-reason" :value="x.key" />
          <span>{{ x.label }}</span>
        </label>
      </div>
    </fieldset>
    <div class="pd-out" aria-live="polite">
      <p class="pd-kind" :data-kind="d.kind">{{ d.kind }}</p>
      <p class="pd-smart">{{ d.smart }}</p>
      <label class="pd-switch">
        <input v-model="adaptive" type="checkbox" role="switch" :aria-checked="adaptive" />
        <span class="pd-track" aria-hidden="true"><i /></span>
        Adaptive retry timing
      </label>
      <p class="pd-timing">
        {{
          adaptive
            ? d.timing
            : "Off: retries follow your retry schedule (by default 1, 3, 5 and 7 days)."
        }}
      </p>
    </div>
    <p class="pd-note">
      With Smart decline handling turned on. The default, Fixed, follows your retry schedule for
      every failure, and card-network retry rules always apply.
    </p>
  </form>
</template>

<style scoped>
.pd {
  display: grid;
  gap: 1.25rem;
  padding: 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: var(--mk-shadow);
}
.pd-reasons {
  position: relative;
  min-width: 0;
}
.pd-hint {
  right: 0;
  top: 0;
}
.pd-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.75rem;
}
.pd-reason {
  position: relative;
  padding: 0.375rem 0.75rem;
  border-radius: 999px;
  border: 1px solid var(--ui-border);
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--ui-text-toned);
  cursor: pointer;
}
.pd-reason.on {
  border-color: var(--ui-primary);
  background: color-mix(in oklab, var(--ui-primary) 10%, transparent);
  color: var(--ui-text-highlighted);
}
.pd-reason input,
.pd-switch input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
.pd-reason:has(input:focus-visible),
.pd-switch:has(input:focus-visible) {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.pd-out {
  display: grid;
  gap: 0.625rem;
  padding-top: 1.25rem;
  border-top: 1px solid var(--ui-border);
}
.pd-kind {
  width: fit-content;
  padding: 0.125rem 0.625rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  background: color-mix(in oklab, var(--ui-success) 12%, transparent);
  color: var(--ui-success);
}
.pd-kind[data-kind="Customer must act"] {
  background: color-mix(in oklab, var(--ui-warning) 14%, transparent);
  color: var(--ui-text-highlighted);
}
.pd-kind[data-kind="Never retry"] {
  background: color-mix(in oklab, var(--ui-error) 12%, transparent);
  color: var(--ui-error);
}
.pd-smart {
  font-size: 1rem;
  line-height: 1.55;
  color: var(--ui-text-highlighted);
}
.pd-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0.625rem;
  width: fit-content;
  margin-top: 0.5rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--ui-text-toned);
  cursor: pointer;
}
.pd-track {
  position: relative;
  width: 2.25rem;
  height: 1.25rem;
  border-radius: 999px;
  background: var(--ui-border-accented);
  transition: background-color 0.15s;
}
.pd-track i {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 1rem;
  height: 1rem;
  border-radius: 999px;
  background: var(--mk-card);
  transition: transform 0.15s;
}
.pd-switch:has(input:checked) .pd-track {
  background: var(--ui-primary);
}
.pd-switch:has(input:checked) .pd-track i {
  transform: translateX(1rem);
}
.pd-timing {
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-muted);
}
.pd-note {
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--ui-text-muted);
}
</style>
