<script setup lang="ts">
/**
 * "What it costs at your size": the reader selects a monthly billing volume and reads each
 * product's monthly cost at it, as bars. Rows come from the page (figures worked out from
 * published rates; ours from the catalogue). A <form> so its words count as a tool, not a claim.
 */
import { useQueryState } from "~/composables/useQueryState";
import MkHint from "./MkHint.vue";

export interface CostPickRow {
  label: string;
  /** Whole dollars a month per size, or null with `none` shown instead. */
  values: (number | null)[];
  none?: string;
  /** Our own row: drawn in the action colour. */
  us?: boolean;
}

const props = withDefaults(
  defineProps<{
    id: string;
    sizes: number[];
    rows: CostPickRow[];
    /** The size selected first. */
    start?: number;
    note?: string;
    /** Many rows: on a phone, figures only, no bars. */
    compact?: boolean;
  }>(),
  { start: 1, note: "", compact: false },
);

const first = Math.min(props.start, props.sizes.length - 1);
const pick = useQueryState(
  "size",
  first,
  (raw) => {
    const i = props.sizes.indexOf(Number(raw));
    return i >= 0 ? i : undefined;
  },
  (i) => String(props.sizes[i] ?? ""),
);
const money = (n: number) => `$${n.toLocaleString("en-US")}`;
const top = computed(() => Math.max(1, ...props.rows.map((r) => r.values[pick.value] ?? 0)));
const kit = useGrowthKit();
watch(pick, (i) => {
  kit.event("cost_size_select", "tool", { size: String(props.sizes[i] ?? "") });
  publish(i);
});
// A link that carries a size counts as used.
const route = useRoute();
onMounted(() => {
  if (route.query.size != null) publish(pick.value);
});
function publish(i: number) {
  // The exit offer shows the reader's own size back.
  kit.state.value.result = {
    label: `At ${money(props.sizes[i] ?? 0)} billed a month`,
    rows: props.rows.map((r) => {
      const v = r.values[i];
      return {
        name: r.label,
        value: v == null ? (r.none ?? "Not published") : `${money(v)} a month`,
        us: r.us,
      };
    }),
  };
}
</script>

<template>
  <form class="mk-cost" :class="{ compact }" :aria-labelledby="`${id}-legend`" @submit.prevent>
    <fieldset>
      <legend :id="`${id}-legend`" class="mk-label">What it costs a month at your size</legend>
      <div
        class="mk-cost-sizes"
        role="radiogroup"
        aria-label="Your billing a month"
        :style="{ '--n': sizes.length }"
      >
        <MkHint
          :id="`${id}-size`"
          text="Select your size"
          controls=".mk-cost-size input"
          class="mk-cost-hint"
        />
        <label v-for="(s, i) in sizes" :key="s" class="mk-cost-size" :class="{ on: pick === i }">
          <input v-model="pick" type="radio" :name="`${id}-size`" :value="i" />
          <span>{{ money(s) }}</span>
        </label>
      </div>
    </fieldset>
    <ul class="mk-cost-rows" aria-live="polite">
      <li v-for="r in rows" :key="r.label" class="mk-cost-row" :class="{ us: r.us }">
        <div class="mk-cost-line">
          <span>{{ r.label }}</span>
          <b>{{
            r.values[pick] == null
              ? (r.none ?? "Not published")
              : r.values[pick] === 0
                ? "Free"
                : `${money(r.values[pick]!)} a month`
          }}</b>
        </div>
        <span class="mk-cost-track" aria-hidden="true"
          ><i
            :style="{
              width: `${r.values[pick] == null ? 0 : Math.max(r.values[pick] ? 1.5 : 0, (r.values[pick]! / top) * 100)}%`,
            }"
        /></span>
      </li>
    </ul>
    <p v-if="note" class="mk-cost-note">{{ note }}</p>
  </form>
</template>
