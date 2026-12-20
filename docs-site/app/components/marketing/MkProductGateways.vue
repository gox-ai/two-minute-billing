<script setup lang="ts">
/**
 * The gateway table on /product/payments, with a filter by what a US reader asks first: cards,
 * ACH bank debit or wallets. Rows come from data/gateways.json (written from the gateway
 * catalogue by `pnpm gen:gateway-guides`; a method not proven live is never listed). Square's
 * ACH is for paying an invoice now, not for saved recurring debits, and says so.
 */
import { queryOneOf, useQueryState } from "~/composables/useQueryState";
import data from "../../../data/gateways.json";
import PartnerLogo from "~/components/content/PartnerLogo.vue";
import type { PartnerLogoKey } from "~/utils/partner-logos";
import MkHint from "./MkHint.vue";

interface Gateway {
  key: PartnerLogoKey;
  name: string;
  methods: string[];
  payNowWallets: string[];
}
const gateways = data.gateways as Gateway[];

const ach = (g: Gateway) => {
  const m = g.methods.find((x) => /\bACH\b/.test(x));
  if (!m) return "";
  return /pay now/.test(m) ? "Pay now only" : m.includes("eCheck") ? "Yes (eCheck)" : "Yes";
};
const cards = (g: Gateway) => g.methods.includes("Cards");
const other = (g: Gateway) =>
  g.methods
    .filter((m) => m !== "Cards" && !/\bACH\b/.test(m))
    .map((m) => m.replace(/ \(pay now\)$/, ""));

const FILTERS = [
  { key: "all", label: "All" },
  { key: "cards", label: "Cards" },
  { key: "ach", label: "ACH bank debit" },
  { key: "wallets", label: "Wallets" },
] as const;
type Filter = (typeof FILTERS)[number]["key"];
const filter = useQueryState<Filter>("methods", "all", queryOneOf(FILTERS.map((f) => f.key)));
const rows = computed(() =>
  gateways.filter((g) =>
    filter.value === "cards"
      ? cards(g)
      : filter.value === "ach"
        ? !!ach(g)
        : filter.value === "wallets"
          ? g.payNowWallets.length > 0
          : true,
  ),
);
const kit = useGrowthKit();
watch(filter, (f) => kit.event("gateway_filter", "tool", { filter: f }));

/** The page's last change (the byline date): the day this table was last read from the catalogue. */
const pageDates = useState<{ path: string; m?: string } | null>("tm-page-seo");
const checked = computed(() => pageDates.value?.m?.slice(0, 10));
const checkedLabel = computed(() =>
  checked.value
    ? new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(
        new Date(`${checked.value}T00:00:00Z`),
      )
    : "",
);
</script>

<template>
  <div class="pg" :data-checked="checked">
    <div class="pg-filter" role="group" aria-label="Show gateways that offer">
      <MkHint
        id="payments-filter"
        text="Filter by method"
        controls=".pg-filter button"
        class="pg-hint"
      />
      <button
        v-for="f in FILTERS"
        :key="f.key"
        type="button"
        :aria-pressed="filter === f.key"
        :class="{ on: filter === f.key }"
        @click="filter = f.key"
      >
        {{ f.label }}
      </button>
    </div>
    <div
      class="pg-box"
      role="region"
      aria-label="Payment gateways and their payment methods"
      tabindex="0"
    >
      <table class="pg-table">
        <caption>
          {{
            rows.length
          }}
          of
          {{
            gateways.length
          }}
          payment gateways, with the payment methods each gives your customers
        </caption>
        <thead>
          <tr>
            <th scope="col">Gateway</th>
            <th scope="col">Cards</th>
            <th scope="col">ACH bank debit (US)</th>
            <th scope="col">Other methods</th>
            <th scope="col">Wallets on pay now</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="g in rows" :key="g.key">
            <th scope="row">
              <PartnerLogo :name="g.key" :label="g.name" :area="700" :max-width="110" /><span
                class="sr-only"
                >{{ g.name }}</span
              >
            </th>
            <td>{{ cards(g) ? "Yes" : "No" }}</td>
            <td>{{ ach(g) || "No" }}</td>
            <td>{{ other(g).join(", ") || "None" }}</td>
            <td>{{ g.payNowWallets.join(", ") || "None" }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="pg-src">
      Source: our gateway catalog, the methods proven live on each adapter<template
        v-if="checkedLabel"
        >, checked {{ checkedLabel }}</template
      >. Your gateway account decides which of them you can turn on.
    </p>
  </div>
</template>

<style scoped>
.pg {
  display: grid;
  gap: 1rem;
}
.pg-filter {
  position: relative;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5rem;
}
@media (min-width: 640px) {
  .pg-filter {
    display: flex;
  }
}
.pg-hint {
  left: 0;
  top: -1.75rem;
}
.pg-filter button {
  padding: 0.375rem 0.875rem;
  border-radius: 999px;
  border: 1px solid var(--ui-border);
  background: var(--mk-card);
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--ui-text-toned);
  cursor: pointer;
}
.pg-filter button.on {
  border-color: var(--ui-primary);
  background: color-mix(in oklab, var(--ui-primary) 10%, var(--mk-card));
  color: var(--ui-text-highlighted);
}
.pg-filter button:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.pg-box {
  overflow-x: auto;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--mk-card);
}
.pg-box:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.pg-table {
  width: 100%;
  min-width: 44rem;
  border-collapse: collapse;
  font-size: 0.875rem;
  line-height: 1.5;
}
.pg-table caption {
  padding: 0.875rem 1.25rem;
  text-align: left;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
  border-bottom: 1px solid var(--ui-border);
}
.pg-table th,
.pg-table td {
  padding: 0.75rem 1.25rem;
  text-align: left;
  vertical-align: middle;
  border-bottom: 1px solid var(--ui-border-muted);
}
.pg-table thead th {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--ui-text-dimmed);
}
.pg-table tbody tr:last-child > * {
  border-bottom: 0;
}
.pg-table td {
  color: var(--ui-text-toned);
}
.pg-src {
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--ui-text-muted);
}
</style>
