<script setup lang="ts">
/**
 * A solution page's own tool: the reader selects their case and reads what the product does for
 * it. The selection is in the address (`?<param>=`), so a shared link opens on it, and the exit
 * offer can name it. Every option's words come from the page; `example` marks made-up figures.
 * `look` changes the control row: chips in a row, or a rail beside the answer.
 */
import MkHint from "./MkHint.vue";
import MkProse from "./MkProse.vue";

export interface SolutionOption {
  key: string;
  label: string;
  /** The answer's first line. */
  title: string;
  /** One or two sentences; `[words](/path)` links become MkLink. */
  body: string;
  /** Label and value rows under the answer. */
  rows?: { k: string; v: string }[];
  /** A request or response, shown as code under the answer. */
  code?: string;
}

const props = withDefaults(
  defineProps<{
    /** The query parameter, also the analytics name and the hint's session key. */
    param: string;
    /** What the reader selects, for screen readers and the legend. */
    legend: string;
    hint: string;
    options: SolutionOption[];
    /** A line under the answer: "Example figures" or a source. */
    note?: string;
    look?: "chips" | "rail";
  }>(),
  { note: "", look: "chips" },
);

/** Chips per row, so the last row is never one chip alone: 4, or 3 when that divides evenly. */
const cols = computed(() => {
  const n = props.options.length;
  return n <= 4 ? n : n % 4 === 0 ? 4 : n % 3 === 0 ? 3 : 4;
});

const route = useRoute();
const kit = useGrowthKit();
const valid = (q: unknown) => props.options.some((o) => o.key === q);
const key = ref(
  valid(route.query[props.param]) ? String(route.query[props.param]) : props.options[0]!.key,
);
const on = computed(() => props.options.find((o) => o.key === key.value) ?? props.options[0]!);

// A prerendered page hydrates on its plain path, then the router restores the query.
watch(
  () => route.query[props.param],
  (q) => {
    if (valid(q)) {
      key.value = String(q);
      kit.state.value.picked = on.value.label;
    }
  },
);

function pick(k: string) {
  key.value = k;
  kit.state.value.picked = on.value.label;
  // Not router.replace: a query change must not scroll or re-run the page.
  const u = new URL(location.href);
  u.searchParams.set(props.param, k);
  window.history.replaceState(window.history.state, "", u);
  kit.event("solution_pick", props.param, { option: k });
}
</script>

<template>
  <div class="mk-sp" :class="`mk-sp-${look}`">
    <div class="mk-sp-pick">
      <p :id="`sp-${param}`" class="mk-label">{{ legend }}</p>
      <MkHint :id="`sp-${param}`" :text="hint" controls=".mk-sp-opt" class="mk-sp-hint" />
      <div
        class="mk-sp-opts"
        role="group"
        :aria-labelledby="`sp-${param}`"
        :style="{ '--cols': cols }"
      >
        <button
          v-for="o in options"
          :key="o.key"
          type="button"
          class="mk-sp-opt"
          :aria-pressed="o.key === key"
          @click="pick(o.key)"
        >
          {{ o.label }}
        </button>
      </div>
    </div>
    <div class="mk-sp-out" aria-live="polite">
      <p class="mk-sp-title">{{ on.title }}</p>
      <p class="mk-sp-body"><MkProse :text="on.body" /></p>
      <dl v-if="on.rows?.length" class="mk-sp-rows">
        <div v-for="r in on.rows" :key="r.k">
          <dt>{{ r.k }}</dt>
          <dd>{{ r.v }}</dd>
        </div>
      </dl>
      <pre v-if="on.code" class="mk-code mk-sp-code" tabindex="0"><code>{{ on.code }}</code></pre>
      <p v-if="note" class="mk-sp-note">{{ note }}</p>
    </div>
  </div>
</template>

<style scoped>
.mk-sp {
  display: grid;
  gap: 1.25rem;
  min-width: 0;
}
.mk-sp-rail {
  grid-template-columns: minmax(0, 1fr);
}
@media (min-width: 768px) {
  .mk-sp-rail {
    grid-template-columns: minmax(0, 15rem) minmax(0, 1fr);
    align-items: start;
  }
  .mk-sp-rail .mk-sp-opts {
    grid-template-columns: minmax(0, 1fr);
  }
  .mk-sp-rail .mk-sp-opt {
    text-align: left;
  }
}
.mk-sp-pick {
  position: relative;
  display: grid;
  gap: 0.75rem;
  min-width: 0;
}
.mk-sp-hint {
  position: static;
  justify-self: start;
  white-space: normal;
}
.mk-sp-opts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5rem;
}
.mk-sp-opt:last-child:nth-child(odd) {
  grid-column: span 2;
}
@media (min-width: 640px) {
  .mk-sp-opts {
    grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
  }
  .mk-sp-opt:last-child:nth-child(odd) {
    grid-column: auto;
  }
}
.mk-sp-opt {
  min-height: 2.5rem;
  padding: 0.5rem 0.875rem;
  border-radius: 0.5rem;
  font-size: 0.9375rem;
  font-weight: 500;
  color: var(--ui-text);
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
  transition:
    box-shadow 0.15s ease,
    background-color 0.15s ease,
    transform 0.15s ease;
}
.mk-sp-opt:hover {
  box-shadow: 0 0 0 1px var(--ui-border-accented);
  transform: translateY(-1px);
}
.mk-sp-opt:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.mk-sp-opt[aria-pressed="true"] {
  color: var(--ui-text-highlighted);
  background: color-mix(in oklab, var(--ui-primary) 10%, var(--mk-card));
  box-shadow: 0 0 0 1.5px var(--ui-primary);
}
.mk-sp-out {
  min-width: 0;
  padding: 1.25rem 1.375rem;
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}
.mk-sp-title {
  font-size: 1.0625rem;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.mk-sp-body {
  margin-top: 0.5rem;
  font-size: 0.9375rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.mk-sp-rows {
  margin-top: 1rem;
  border-top: 1px solid var(--ui-border);
}
.mk-sp-rows > div {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.25rem 1rem;
  padding-block: 0.5rem;
  border-bottom: 1px solid var(--ui-border-muted);
  font-size: 0.875rem;
}
.mk-sp-rows dt {
  color: var(--ui-text-muted);
}
.mk-sp-rows dd {
  font-weight: 500;
  color: var(--ui-text-highlighted);
  text-align: right;
}
.mk-sp-code {
  margin-top: 1rem;
  padding: 0.875rem 1rem;
  overflow-x: auto;
  border-radius: 0.5rem;
  font-family: "Geist Mono", ui-monospace, monospace;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.mk-sp-code:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.mk-sp-note {
  margin-top: 0.75rem;
  font-size: 0.8125rem;
  color: var(--ui-text-dimmed);
}
</style>
