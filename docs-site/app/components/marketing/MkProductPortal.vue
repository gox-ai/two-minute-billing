<script setup lang="ts">
/**
 * "What your customers can do" on /product/checkout-portal: the reader turns portal actions on
 * and off, as under Settings → Customer portal, and the sketch of the portal beside them shows
 * only what is on. The first three start on because the hosted checkout and portal guide calls
 * them worth enabling for most businesses; the rest are a commercial choice and start off.
 */
import { useQueryState } from "~/composables/useQueryState";
import MkHint from "./MkHint.vue";

interface Action {
  key: string;
  label: string;
  button: string;
}

const ACTIONS: Action[] = [
  { key: "card", label: "Update the payment method", button: "Change card" },
  { key: "invoices", label: "Download invoices", button: "Invoices" },
  { key: "pay", label: "See and pay what is owed", button: "Pay now" },
  { key: "plan", label: "Change plan", button: "Change plan" },
  { key: "pause", label: "Pause and resume", button: "Pause" },
  { key: "skip", label: "Skip a renewal", button: "Skip next" },
  { key: "cancel", label: "Cancel", button: "Cancel" },
];
const enabled = useQueryState<string[]>(
  "on",
  ["card", "invoices", "pay"],
  (raw) => (raw === "none" ? [] : raw.split(",").filter((k) => ACTIONS.some((a) => a.key === k))),
  (v) => (v.length ? v.join(",") : "none"),
);
const on = computed(() =>
  Object.fromEntries(ACTIONS.map((a) => [a.key, enabled.value.includes(a.key)])),
);
const shown = computed(() => ACTIONS.filter((a) => on.value[a.key]));
const kit = useGrowthKit();
function flip(a: Action) {
  const next = !on.value[a.key];
  enabled.value = ACTIONS.map((x) => x.key).filter((k) => (k === a.key ? next : on.value[k]));
  kit.event("portal_switch", "tool", { action: a.key, on: String(next) });
}
</script>

<template>
  <div class="ppo" data-tool>
    <div class="ppo-switches">
      <p class="mk-label">Settings › Customer portal</p>
      <MkHint id="portal-switches" text="Turn one on" controls=".ppo-sw" class="ppo-hint" />
      <ul>
        <li v-for="a in ACTIONS" :key="a.key">
          <button
            type="button"
            role="switch"
            class="ppo-sw"
            :aria-checked="on[a.key]"
            @click="flip(a)"
          >
            <span class="ppo-track" aria-hidden="true"><i /></span>
            {{ a.label }}
          </button>
        </li>
      </ul>
    </div>
    <div class="ppo-preview" aria-live="polite">
      <p class="mk-label">What your customer sees</p>
      <div class="ppo-portal">
        <p class="ppo-plan">Growth plan <span>Active</span></p>
        <p class="ppo-sub">Example subscription</p>
        <ul class="ppo-btns">
          <li v-for="a in shown" :key="a.key">{{ a.button }}</li>
        </ul>
        <p v-if="!shown.length" class="ppo-empty">
          Nothing to do here: every action waits for your team.
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ppo {
  display: grid;
  gap: 1.5rem;
  padding: 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: var(--mk-shadow);
}
@media (min-width: 640px) {
  .ppo {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
}
.ppo-switches {
  position: relative;
}
.ppo-hint {
  left: 0;
  top: -2.25rem;
}
.ppo-switches ul {
  display: grid;
  gap: 0.5rem;
  margin-top: 0.75rem;
}
.ppo-sw {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  width: 100%;
  padding: 0.25rem 0;
  font-size: 0.875rem;
  text-align: left;
  color: var(--ui-text-toned);
  cursor: pointer;
}
.ppo-sw:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
  border-radius: 0.25rem;
}
.ppo-track {
  position: relative;
  flex-shrink: 0;
  width: 2.25rem;
  height: 1.25rem;
  border-radius: 999px;
  background: var(--ui-border-accented);
  transition: background-color 0.15s;
}
.ppo-track i {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 1rem;
  height: 1rem;
  border-radius: 999px;
  background: var(--mk-card);
  transition: transform 0.15s;
}
.ppo-sw[aria-checked="true"] .ppo-track {
  background: var(--ui-primary);
}
.ppo-sw[aria-checked="true"] .ppo-track i {
  transform: translateX(1rem);
}
.ppo-sw[aria-checked="true"] {
  color: var(--ui-text-highlighted);
}
.ppo-portal {
  margin-top: 0.75rem;
  padding: 1rem;
  border-radius: 0.625rem;
  background: var(--mk-tint);
  box-shadow: inset 0 0 0 1px var(--ui-border);
}
.ppo-plan {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.ppo-plan span {
  padding: 0 0.5rem;
  border-radius: 999px;
  background: color-mix(in oklab, var(--ui-success) 14%, transparent);
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--ui-success);
}
.ppo-sub {
  margin-top: 0.125rem;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
.ppo-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
  margin-top: 1rem;
}
.ppo-btns li {
  padding: 0.25rem 0.625rem;
  border-radius: 0.375rem;
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--ui-border);
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.ppo-empty {
  margin-top: 1rem;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
</style>
