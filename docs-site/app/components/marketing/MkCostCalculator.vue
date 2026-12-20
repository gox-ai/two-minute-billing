<script setup lang="ts">
/**
 * "What it costs at your size": our flat plan at the reader's monthly billing volume, beside a
 * percentage-of-revenue model the reader sets. Plans and the Free band come from the catalogue
 * through the page; the percentage starts at a common market rate and the reader can change it.
 * Nothing here names another product. Figures are monthly, before tax and before gateway fees.
 */
import type { CostPlan } from "~/utils/guide-cost";
import { crossoverMinor, percentFeeMinor, planAt } from "~/utils/guide-cost";
import { useQueryState } from "~/composables/useQueryState";
import MkHint from "./MkHint.vue";

const props = defineProps<{
  plans: CostPlan[];
  freeBandMinor: number;
  currency: string;
  /** The percentage the tool starts at, labelled as a market rate. */
  marketRate: string;
}>();

const fmt = (minor: number) =>
  new Intl.NumberFormat(moneyLocale(props.currency), {
    style: "currency",
    currency: props.currency,
    maximumFractionDigits: minor % 100 === 0 ? 0 : 2,
  }).format(minor / 100);
const sorted = computed(() => [...props.plans].sort((a, b) => a.bandMinor - b.bandMinor));
/** Starts at the middle plan's limit: a business that has outgrown Free. */
const startMajor = Math.round(
  (sorted.value[Math.floor((sorted.value.length - 1) / 2)]?.bandMinor ?? props.freeBandMinor * 5) /
    100,
);

const volumeInput = useQueryState("bill", String(startMajor), (r) =>
  /^\d{1,10}$/.test(r) ? r : undefined,
);
const rateInput = useQueryState("fee", props.marketRate, (r) => (r.length <= 8 ? r : undefined));
const baseInput = useQueryState("base", "0", (r) => (/^\d{1,6}$/.test(r) ? r : undefined));

const num = (s: string) => Number(String(s).replace(",", "."));
const volumeMinor = computed(() => {
  const n = num(volumeInput.value);
  return volumeInput.value !== "" && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
});
const rate = computed(() => {
  const n = num(rateInput.value);
  return rateInput.value !== "" && Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
});
const baseMinor = computed(() => {
  const n = num(baseInput.value);
  return baseInput.value !== "" && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
});

const result = computed(() => {
  if (volumeMinor.value == null || rate.value == null || baseMinor.value == null) return null;
  // Above the top step the price stays the top step's; the agreement is an offer, not a price.
  const top0 = sorted.value.at(-1);
  const ours =
    planAt(volumeMinor.value, props.freeBandMinor, sorted.value) ??
    (top0 ? { name: top0.name, minor: top0.amountMinor } : null);
  const share = percentFeeMinor(volumeMinor.value, rate.value, baseMinor.value);
  const top = Math.max(share, ours?.minor ?? 0, 1);
  const cross = ours?.minor ? crossoverMinor(ours.minor, rate.value, baseMinor.value) : null;
  const year = ours ? (share - ours.minor) * 12 : null;
  return {
    ours,
    share,
    usWidth: ours ? Math.max(ours.minor ? 1.5 : 0, (ours.minor / top) * 100) : 0,
    shareWidth: (share / top) * 100,
    cross,
    year,
  };
});
const rateLabel = computed(() => `${rate.value ?? ""}%`);
const isMarket = computed(() => rateInput.value === props.marketRate && baseInput.value === "0");

/** What the figures say, in one sentence the reader can check by hand. */
const verdict = computed(() => {
  const r = result.value;
  if (!r) return "";
  const top = sorted.value.at(-1);
  if (top && volumeMinor.value != null && volumeMinor.value > top.bandMinor)
    return `Above the highest billing volume shown, the price stays ${fmt(top.amountMinor)} a month. We offer an agreement.`;
  const diff = Math.abs(r.year ?? 0);
  if (r.year == null || diff === 0) return "At this volume the two cost the same.";
  return r.year > 0
    ? `At this volume our fixed monthly fee saves you ${fmt(diff)} a year.`
    : `At this volume the percentage model costs ${fmt(diff)} a year less.`;
});

/** One row per plan: both prices at the top of that plan's limit, where a flat price is worst. */
const rows = computed(() =>
  rate.value == null || baseMinor.value == null
    ? []
    : sorted.value.map((p) => ({
        volume: fmt(p.bandMinor),
        ours: fmt(p.amountMinor),
        share: fmt(percentFeeMinor(p.bandMinor, rate.value!, baseMinor.value!)),
      })),
);

const kit = useGrowthKit();
const used = ref(false);
watch([volumeInput, rateInput, baseInput], () => {
  if (!used.value) kit.event("cost_calc_use", "tool");
  used.value = true;
});
const route = useRoute();
onMounted(() => {
  if (["bill", "fee", "base"].some((k) => route.query[k] != null)) used.value = true;
});
watchEffect(() => {
  const r = result.value;
  if (!used.value || !r || volumeMinor.value == null) return;
  kit.state.value.result = {
    label: `At ${fmt(volumeMinor.value)} billed a month`,
    rows: [
      r.ours
        ? { name: "Two Minute Billing", value: `${fmt(r.ours.minor)} a month`, us: true }
        : { name: "Two Minute Billing", value: "Priced with you", us: true },
      { name: `A ${rateLabel.value} share of revenue`, value: `${fmt(r.share)} a month` },
    ],
    note: verdict.value || undefined,
  };
});
</script>

<template>
  <div class="cc" data-tool>
    <form class="cc-form" aria-labelledby="cc-title" @submit.prevent>
      <div class="cc-in">
        <MkHint id="cost-volume" text="Enter your volume" controls="#cc-volume" class="cc-hint" />
        <p id="cc-title" class="mk-label">Your numbers</p>
        <label for="cc-volume" class="cc-label">What you bill each month</label>
        <div class="cc-field">
          <span aria-hidden="true">{{ currency }}</span>
          <input
            id="cc-volume"
            v-model="volumeInput"
            type="number"
            inputmode="numeric"
            min="0"
            step="100"
            autocomplete="off"
          />
        </div>
        <div
          class="cc-chips"
          role="group"
          aria-label="Set billing volume to the top of a billing range"
        >
          <button
            v-for="p in sorted"
            :key="p.bandMinor"
            type="button"
            :class="{ on: volumeMinor === p.bandMinor }"
            @click="volumeInput = String(Math.round(p.bandMinor / 100))"
          >
            {{ fmt(p.bandMinor) }}
          </button>
        </div>
        <div class="cc-pair">
          <div>
            <label for="cc-rate" class="cc-label">Percentage of what you bill</label>
            <div class="cc-field">
              <input
                id="cc-rate"
                v-model="rateInput"
                type="number"
                inputmode="decimal"
                min="0"
                max="100"
                step="0.01"
                autocomplete="off"
              />
              <span aria-hidden="true">%</span>
            </div>
          </div>
          <div>
            <label for="cc-base" class="cc-label">Base fee a month</label>
            <div class="cc-field">
              <span aria-hidden="true">{{ currency }}</span>
              <input
                id="cc-base"
                v-model="baseInput"
                type="number"
                inputmode="numeric"
                min="0"
                step="1"
                autocomplete="off"
              />
            </div>
          </div>
        </div>
        <p class="cc-help">
          <template v-if="isMarket"
            >{{ marketRate }}% is a common market rate, with no base fee. Change either to match a
            model you are looking at.</template
          >
          <template v-else
            >Both fields are yours to set. {{ marketRate }}% with no base fee is a common market
            rate.</template
          >
        </p>
      </div>
      <div class="cc-out" aria-live="polite">
        <template v-if="result && volumeMinor != null">
          <div class="cc-bar">
            <div>
              <span>{{ "Two Minute Billing" }}</span>
              <b>{{
                result.ours
                  ? result.ours.minor
                    ? `${fmt(result.ours.minor)} a month`
                    : "Free"
                  : "Agreed with you"
              }}</b>
            </div>
            <span class="cc-track"
              ><i class="cc-us" :style="{ width: `${result.usWidth}%` }"
            /></span>
          </div>
          <div class="cc-bar">
            <div>
              <span
                >A {{ rateLabel }} model{{ baseMinor ? ` and ${fmt(baseMinor)} base` : "" }}</span
              >
              <b>{{ fmt(result.share) }} a month</b>
            </div>
            <span class="cc-track"
              ><i class="cc-them" :style="{ width: `${result.shareWidth}%` }"
            /></span>
          </div>
          <p class="cc-verdict">{{ verdict }}</p>
          <p v-if="result.cross" class="cc-cross">
            The two cost the same at about {{ fmt(Math.round(result.cross / 100) * 100) }} a month.
            Above it the percentage model costs more.
          </p>
        </template>
        <p v-else class="cc-empty">Enter your volume and a percentage to see the comparison.</p>
        <p class="cc-small">
          Monthly, before tax. Your payment gateway's own fees apply on top of either.
        </p>
      </div>
    </form>
    <div
      v-if="rows.length"
      class="cc-table mk-table-box"
      role="region"
      aria-labelledby="cc-cap"
      tabindex="0"
      data-checked="2026-12-13"
      data-source="/pricing"
    >
      <table>
        <caption id="cc-cap">
          At the top of each billing range, using your percentage and base fee
        </caption>
        <thead>
          <tr>
            <th scope="col">You bill a month</th>
            <th scope="col">Our price</th>
            <th scope="col">Your percentage model</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.volume">
            <td>{{ r.volume }}</td>
            <td>{{ r.ours }}</td>
            <td>{{ r.share }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.cc {
  display: grid;
  gap: 1.25rem;
  min-width: 0;
}
.cc-form {
  display: grid;
  overflow: hidden;
  color: var(--ui-text);
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--mk-card);
}
.cc-in,
.cc-out {
  display: grid;
  align-content: start;
  gap: 0.875rem;
  padding: 1.5rem;
}
.cc-in {
  position: relative;
}
.cc-hint {
  position: static;
}
.cc-out {
  border-top: 1px solid var(--ui-border);
  background: var(--mk-wash);
}
.cc-label {
  display: block;
  margin-bottom: 0.375rem;
  font-size: 0.875rem;
  color: var(--ui-text-toned);
}
.cc-field {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding-inline: 0.875rem;
  border: 1px solid var(--ui-border-accented);
  border-radius: 0.5rem;
  background: var(--mk-card);
  font-size: 1.125rem;
  font-weight: 600;
}
.cc-field:focus-within {
  outline: 2px solid var(--ui-primary);
  outline-offset: 1px;
}
.cc-field span {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--ui-text-dimmed);
}
.cc-field input {
  width: 100%;
  min-width: 0;
  height: 2.75rem;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}
.cc-field input:focus {
  outline: none;
}
.cc-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}
.cc-chips button {
  padding: 0.25rem 0.625rem;
  border: 1px solid var(--ui-border-accented);
  border-radius: 999px;
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
  color: var(--ui-text-toned);
  cursor: pointer;
}
.cc-chips button:hover {
  border-color: var(--ui-primary);
}
.cc-chips button.on {
  border-color: var(--ui-primary);
  background: var(--mk-accent-soft);
  color: var(--ui-text-highlighted);
}
.cc-chips button:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.cc-pair {
  display: grid;
  gap: 0.875rem;
}
@media (min-width: 480px) {
  .cc-pair {
    grid-template-columns: 1fr 1fr;
  }
}
.cc-help,
.cc-small {
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--ui-text-muted);
}
.cc-bar {
  display: grid;
  gap: 0.4rem;
}
.cc-bar > div {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.875rem;
}
.cc-bar > div > span {
  min-width: 0;
}
.cc-bar b {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  color: var(--ui-text-highlighted);
}
.cc-track {
  display: block;
  height: 14px;
  overflow: hidden;
  border: 1px solid var(--ui-border);
  border-radius: 6px;
  background: var(--mk-card);
}
.cc-track i {
  display: block;
  height: 100%;
  border-radius: 5px;
  transition: width 0.2s ease;
}
.cc-us {
  background: var(--ui-primary);
}
.cc-them {
  background: var(--mk-plain);
}
.cc-verdict {
  padding: 0.875rem 1rem;
  border-radius: 0.75rem;
  background: var(--mk-lime-soft);
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.4;
  color: var(--mk-lime-text);
}
.cc-cross,
.cc-empty {
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-muted);
}
.cc-table {
  padding: 1rem 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--mk-card);
}
.cc-table table {
  width: 100%;
  min-width: 0;
  border-collapse: collapse;
  font-size: 0.9375rem;
}
.cc-table caption {
  padding-bottom: 0.75rem;
  text-align: left;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
@media (max-width: 480px) {
  .cc-table {
    padding-inline: 0.75rem;
  }
  .cc-table table {
    font-size: 0.8125rem;
  }
  .cc-table th,
  .cc-table td {
    padding-right: 0.5rem;
  }
}
.cc-table th {
  padding: 0.5rem 1rem 0.5rem 0;
  border-bottom: 1px solid var(--ui-border-accented);
  text-align: left;
  font-size: 0.75rem;
  font-weight: 500;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--ui-text-dimmed);
}
.cc-table td {
  padding: 0.625rem 1rem 0.625rem 0;
  border-bottom: 1px solid var(--ui-border-muted);
  font-variant-numeric: tabular-nums;
  color: var(--ui-text-muted);
}
.cc-table td:first-child {
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
</style>
