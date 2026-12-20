<script setup lang="ts">
/**
 * A solution page's price table in one currency, read from the plan catalogue (/api/plans) at
 * build time with the date it was read. No price is typed: a catalogue change plus a rebuild
 * updates it. INR keeps Western digit grouping, like the rest of the site.
 */
import MkLink from "./MkLink.vue";

const props = defineProps<{ currency: "USD" | "EUR" | "INR"; caption: string }>();

const { data: plans } = await useFetch("/api/plans", { key: "plans" });
const steps = computed(() =>
  stepPricesOf({ preferred: props.currency, plans: plans.value?.plans ?? [] }),
);
const checked = useState("sol-cat-checked", () => new Date().toISOString().slice(0, 10));
const checkedText = computed(() =>
  new Date(`${checked.value}T00:00:00Z`).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }),
);
const f = (minor: number) =>
  new Intl.NumberFormat(moneyLocale(props.currency), {
    style: "currency",
    currency: props.currency,
    maximumFractionDigits: 0,
  }).format(minor / 100);

const rows = computed(() => {
  const free = (plans.value?.free ?? []).find((p) => p.currency === props.currency);
  const paid = (plans.value?.plans ?? [])
    .filter((p) => p.currency === props.currency && p.interval === "month" && p.amountMinor > 0)
    .sort((a, b) => a.amountMinor - b.amountMinor)
    .map((p) => {
      const band = bandOf(p);
      return {
        bills: band ? `Up to ${f(band)} a month` : "",
        price: `${f(p.amountMinor)} a month`,
      };
    });
  return [
    ...(free?.bandMinor ? [{ bills: `Under ${f(free.bandMinor)} a month`, price: f(0) }] : []),
    ...paid,
  ];
});
</script>

<template>
  <div v-if="rows.length" class="mk-spl">
    <div
      class="mk-table-box mk-spl-box"
      role="region"
      :aria-label="caption"
      tabindex="0"
      :data-checked="checked"
      data-source="/api/plans"
    >
      <table class="mk-spl-table">
        <caption>
          {{
            caption
          }}
        </caption>
        <thead>
          <tr>
            <th scope="col" class="mk-label">You bill</th>
            <th scope="col" class="mk-label">Price</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.bills">
            <th scope="row">{{ r.bills }}</th>
            <td>{{ r.price }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="mk-spl-src">Still {{ steps.top }} a month above that. Agreement available.</p>
    <p class="mk-spl-src">
      From our plan catalog, checked <time :datetime="checked">{{ checkedText }}</time
      >. <MkLink to="/pricing">See all fees by billing range</MkLink>.
    </p>
  </div>
</template>

<style scoped>
.mk-spl-box {
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}
.mk-spl-table {
  width: 100%;
  min-width: 22rem;
  border-collapse: collapse;
  font-size: 0.9375rem;
}
.mk-spl-table caption {
  padding: 0.875rem 1rem 0.25rem;
  text-align: left;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.mk-spl-table th,
.mk-spl-table td {
  padding: 0.625rem 1rem;
  text-align: left;
  border-bottom: 1px solid var(--ui-border-muted);
}
.mk-spl-table tbody tr:last-child > * {
  border-bottom: 0;
}
.mk-spl-table tbody th {
  position: sticky;
  left: 0;
  background: var(--mk-card);
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.mk-spl-table td:last-child {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  color: var(--ui-text-highlighted);
}
.mk-spl-table thead th:last-child {
  text-align: right;
}
.mk-spl-table td {
  color: var(--ui-text-muted);
}
.mk-spl-src {
  margin-top: 0.75rem;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
</style>
