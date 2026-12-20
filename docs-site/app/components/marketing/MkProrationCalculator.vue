<script setup lang="ts">
/**
 * The proration calculator: what a mid-period plan change or a cancellation credits and charges.
 * It uses the arithmetic the billing engine uses (utils/proration.ts, pinned by a unit test):
 * price x unused time / period, rounded half-up to the cent, with the unused time measured to the
 * exact moment or by whole days. Subscriptions only. Starts on example dates; every field is the
 * reader's to change, and the page address carries them. Nothing is sent anywhere.
 */
import { queryOneOf, useQueryState } from "~/composables/useQueryState";
import type { PeriodUnit, ProrationEvent, ProrationMode } from "~/utils/proration";
import { estimateProration } from "~/utils/proration";
import MkHint from "./MkHint.vue";

const date = (r: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(r) && !Number.isNaN(Date.parse(r)) ? r : undefined;
const time = (r: string) => (/^\d{2}:\d{2}$/.test(r) ? r : undefined);
const price = (r: string) => (/^\d{1,7}(\.\d{0,2})?$/.test(r) ? r : undefined);

const event = useQueryState<ProrationEvent>(
  "ev",
  "change",
  queryOneOf(["change", "cancel"] as const),
);
const oldPrice = useQueryState("old", "60", price);
const newPrice = useQueryState("new", "150", price);
const unit = useQueryState<PeriodUnit>("per", "month", queryOneOf(["month", "year"] as const));
const start = useQueryState("start", "2026-06-01", date);
const atDate = useQueryState("on", "2026-06-16", date);
const atTime = useQueryState("time", "00:00", time);
const mode = useQueryState<ProrationMode>(
  "mode",
  "exact",
  queryOneOf(["exact", "whole_day"] as const),
);

const minor = (s: string) => {
  const n = Number(s);
  return s !== "" && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
};
const usd = (m: number) =>
  `${m < 0 ? "-" : ""}$${(Math.abs(m) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const days = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, ""));
const utc = (d: string, t = "00:00") => new Date(`${d}T${t}:00Z`);

const result = computed(() => {
  const o = minor(oldPrice.value);
  const n = event.value === "cancel" ? 0 : minor(newPrice.value);
  if (o == null || n == null || !start.value || !atDate.value) return null;
  return estimateProration({
    oldMinor: o,
    newMinor: n,
    periodStart: utc(start.value),
    unit: unit.value,
    change: utc(atDate.value, atTime.value || "00:00"),
    mode: mode.value,
    event: event.value,
  });
});
/** The share of the period already used, for the bar. */
const usedPct = computed(() => {
  const r = result.value;
  return r ? Math.min(100, Math.max(0, (1 - r.remainingMs / r.totalMs) * 100)) : 0;
});
const upgrade = computed(() => (result.value?.netMinor ?? 0) >= 0);
const endLabel = computed(() =>
  result.value
    ? new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(
        result.value.periodEnd,
      )
    : "",
);

const kit = useGrowthKit();
const used = ref(false);
watch([event, oldPrice, newPrice, unit, start, atDate, atTime, mode], () => {
  if (!used.value) kit.event("proration_calc_use", "tool", { mode: mode.value, kind: event.value });
  used.value = true;
});
const route = useRoute();
onMounted(() => {
  if (
    ["ev", "old", "new", "per", "start", "on", "time", "mode"].some((k) => route.query[k] != null)
  )
    used.value = true;
});
watchEffect(() => {
  const r = result.value;
  if (!used.value || !r) return;
  kit.state.value.result = {
    label: `${days(r.daysLeft)} of ${days(r.periodDays)} days left in the period`,
    rows: [
      { name: "Credit for unused time", value: usd(r.creditMinor) },
      ...(event.value === "change"
        ? [{ name: "Charge for the rest", value: usd(r.chargeMinor) }]
        : []),
      {
        name:
          event.value === "cancel"
            ? "Credit to the customer"
            : upgrade.value
              ? "Due now"
              : "Credit",
        value: usd(Math.abs(r.netMinor)),
        us: true,
      },
    ],
    note: "Worked with the same rule as the billing engine.",
  };
});
</script>

<template>
  <form class="pc" aria-labelledby="pc-title" data-tool @submit.prevent>
    <div class="pc-in">
      <MkHint
        id="proration-calc"
        text="Change the dates"
        controls="#pc-on, #pc-old"
        class="pc-hint"
      />
      <p id="pc-title" class="mk-label">Example: a subscription change</p>
      <div class="pc-seg" role="radiogroup" aria-label="What happens">
        <label :class="{ on: event === 'change' }">
          <input v-model="event" type="radio" name="pc-ev" value="change" />
          <span>Change plan</span>
        </label>
        <label :class="{ on: event === 'cancel' }">
          <input v-model="event" type="radio" name="pc-ev" value="cancel" />
          <span>Cancel now</span>
        </label>
      </div>
      <div class="pc-grid">
        <div>
          <label for="pc-old" class="pc-label">{{
            event === "cancel" ? "Price paid" : "Old price"
          }}</label>
          <div class="pc-field">
            <span aria-hidden="true">$</span>
            <input
              id="pc-old"
              v-model="oldPrice"
              type="number"
              inputmode="decimal"
              min="0"
              step="0.01"
              autocomplete="off"
            />
          </div>
        </div>
        <div v-if="event === 'change'">
          <label for="pc-new" class="pc-label">New price</label>
          <div class="pc-field">
            <span aria-hidden="true">$</span>
            <input
              id="pc-new"
              v-model="newPrice"
              type="number"
              inputmode="decimal"
              min="0"
              step="0.01"
              autocomplete="off"
            />
          </div>
        </div>
        <div>
          <label for="pc-per" class="pc-label">Billed</label>
          <select id="pc-per" v-model="unit" class="pc-field pc-select">
            <option value="month">Monthly</option>
            <option value="year">Yearly</option>
          </select>
        </div>
        <div>
          <label for="pc-start" class="pc-label">Period starts</label>
          <input id="pc-start" v-model="start" class="pc-field pc-date" type="date" />
        </div>
        <div>
          <label for="pc-on" class="pc-label">{{
            event === "cancel" ? "Cancelled on" : "Changed on"
          }}</label>
          <input id="pc-on" v-model="atDate" class="pc-field pc-date" type="date" />
        </div>
        <div v-if="mode === 'exact'">
          <label for="pc-time" class="pc-label">At (UTC)</label>
          <input id="pc-time" v-model="atTime" class="pc-field pc-date" type="time" />
        </div>
      </div>
      <fieldset class="pc-mode">
        <legend class="pc-label">Measure unused time</legend>
        <div class="pc-seg" role="radiogroup" aria-label="How unused time is measured">
          <label :class="{ on: mode === 'exact' }">
            <input v-model="mode" type="radio" name="pc-mode" value="exact" />
            <span>By exact time</span>
          </label>
          <label :class="{ on: mode === 'whole_day' }">
            <input v-model="mode" type="radio" name="pc-mode" value="whole_day" />
            <span>By whole days</span>
          </label>
        </div>
      </fieldset>
    </div>

    <div class="pc-out" aria-live="polite">
      <template v-if="result">
        <div class="pc-timeline">
          <div class="pc-track" aria-hidden="true">
            <i class="pc-used" :style="{ width: `${usedPct}%` }" />
          </div>
          <p>
            <span>{{ days(result.periodDays - result.daysLeft) }} days used</span>
            <span>{{ days(result.daysLeft) }} of {{ days(result.periodDays) }} days unused</span>
          </p>
        </div>
        <dl class="pc-lines">
          <div>
            <dt>
              Credit for unused time on the {{ event === "cancel" ? "plan" : "old plan" }}
              <small
                >{{ usd(minor(oldPrice) ?? 0) }} × {{ days(result.daysLeft) }} ÷
                {{ days(result.periodDays) }} days</small
              >
            </dt>
            <dd>-{{ usd(result.creditMinor) }}</dd>
          </div>
          <div v-if="event === 'change'">
            <dt>
              Charge for the rest of the period on the new plan
              <small
                >{{ usd(minor(newPrice) ?? 0) }} × {{ days(result.daysLeft) }} ÷
                {{ days(result.periodDays) }} days</small
              >
            </dt>
            <dd>{{ usd(result.chargeMinor) }}</dd>
          </div>
          <div class="pc-total">
            <dt>
              {{
                event === "cancel"
                  ? "Credit to the customer"
                  : upgrade
                    ? "Due now, before tax"
                    : "Credit for the customer, before tax"
              }}
            </dt>
            <dd>{{ usd(Math.abs(result.netMinor)) }}</dd>
          </div>
        </dl>
        <p class="pc-small">
          The period ends {{ endLabel }}. Each figure is rounded half-up to the cent.
          <template v-if="mode === 'whole_day'">
            By whole days,
            {{
              event === "cancel"
                ? "the customer keeps the day they cancel in"
                : "the day of the change still counts as unused time"
            }}.
          </template>
        </p>
      </template>
      <p v-else class="pc-empty">Enter two prices and two dates to see the figures.</p>
    </div>
  </form>
</template>

<style scoped>
.pc {
  display: grid;
  overflow: hidden;
  color: var(--ui-text);
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: var(--mk-shadow);
}
.pc-in,
.pc-out {
  display: grid;
  align-content: start;
  gap: 1rem;
  padding: 1.5rem;
}
.pc-in {
  position: relative;
}
.pc-hint {
  position: static;
}
.pc-out {
  border-top: 1px solid var(--ui-border);
  background: var(--mk-wash);
}
.pc-seg {
  display: inline-grid;
  grid-template-columns: 1fr 1fr;
  width: fit-content;
  padding: 3px;
  border-radius: 0.5rem;
  background: var(--mk-plain-soft);
  box-shadow: inset 0 0 0 1px var(--mk-plain-line);
}
.pc-seg label {
  position: relative;
  padding: 0.375rem 0.875rem;
  border-radius: 0.375rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--ui-text-muted);
  cursor: pointer;
}
.pc-seg label.on {
  background: var(--mk-card);
  color: var(--ui-text-highlighted);
  box-shadow:
    0 1px 2px rgb(16 24 40 / 0.08),
    0 0 0 1px var(--ui-border);
}
.pc-seg input {
  position: absolute;
  opacity: 0;
  inset: 0;
  cursor: pointer;
}
.pc-seg label:has(input:focus-visible) {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.pc-grid {
  display: grid;
  gap: 0.875rem;
}
@media (min-width: 480px) {
  .pc-grid {
    grid-template-columns: 1fr 1fr;
  }
}
.pc-label {
  display: block;
  margin-bottom: 0.375rem;
  font-size: 0.875rem;
  color: var(--ui-text-toned);
}
.pc-field {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  padding-inline: 0.75rem;
  border: 1px solid var(--ui-border-accented);
  border-radius: 0.5rem;
  background: var(--mk-card);
  font-size: 1rem;
  font-weight: 500;
}
.pc-field:focus-within {
  outline: 2px solid var(--ui-primary);
  outline-offset: 1px;
}
.pc-field span {
  color: var(--ui-text-dimmed);
}
.pc-field input {
  width: 100%;
  min-width: 0;
  height: 2.5rem;
  font-variant-numeric: tabular-nums;
}
.pc-field input:focus {
  outline: none;
}
.pc-select,
.pc-date {
  height: 2.5rem;
}
.pc-mode {
  min-width: 0;
  padding: 0;
  border: 0;
}
.pc-timeline {
  display: grid;
  gap: 0.5rem;
}
.pc-track {
  height: 14px;
  overflow: hidden;
  border: 1px solid var(--ui-border);
  border-radius: 6px;
  background: var(--ui-primary);
}
.pc-used {
  display: block;
  height: 100%;
  background: var(--mk-plain);
  transition: width 0.2s ease;
}
.pc-timeline p {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
.pc-lines {
  display: grid;
  border-top: 1px solid var(--ui-border);
}
.pc-lines > div {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  padding-block: 0.75rem;
  border-bottom: 1px solid var(--ui-border-muted);
  font-size: 0.9375rem;
}
.pc-lines dt {
  display: grid;
  gap: 0.125rem;
  color: var(--ui-text-muted);
}
.pc-lines dt small {
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
  color: var(--ui-text-dimmed);
}
.pc-lines dd {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  color: var(--ui-text-highlighted);
}
.pc-total {
  border-bottom: 0 !important;
}
.pc-total dt,
.pc-total dd {
  font-weight: 600;
  color: var(--ui-text-highlighted) !important;
}
.pc-total dd {
  font-size: 1.375rem;
}
.pc-small,
.pc-empty {
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--ui-text-muted);
}
.pc-empty {
  font-size: 0.9375rem;
}
</style>
