<script setup lang="ts">
/**
 * The buyer checklist: the reader ticks what the business needs, and the list beside it turns
 * into questions to ask any billing tool. No scoring and no backend: the ticks live in the page
 * address, so a link carries them, and "Copy" puts the list on the clipboard as a Markdown
 * checklist. A <form> so its words count as a tool, not a claim.
 */
import { useQueryState } from "~/composables/useQueryState";
import MkCopy from "./MkCopy.vue";

export interface ChecklistGroup {
  id: string;
  title: string;
  items: { id: string; label: string; ask: string }[];
}

const props = defineProps<{ groups: ChecklistGroup[]; url: string }>();

const known = new Set(props.groups.flatMap((g) => g.items.map((i) => i.id)));
const ticked = useQueryState<string[]>(
  "need",
  [],
  (raw) => raw.split(",").filter((id) => known.has(id)),
  (v) => v.join(","),
);
const on = computed(() => new Set(ticked.value));
function toggle(id: string, checked: boolean) {
  const next = new Set(ticked.value);
  if (checked) next.add(id);
  else next.delete(id);
  // Keep the page's order, so the address and the list read the same way.
  ticked.value = props.groups.flatMap((g) => g.items.map((i) => i.id)).filter((x) => next.has(x));
}
function clear() {
  ticked.value = [];
}

const chosen = computed(() =>
  props.groups
    .map((g) => ({ ...g, items: g.items.filter((i) => on.value.has(i.id)) }))
    .filter((g) => g.items.length > 0),
);
const count = computed(() => ticked.value.length);
const total = props.groups.reduce((n, g) => n + g.items.length, 0);

/** The list as Markdown, for a doc, a ticket or an email to a vendor. */
function asText(): string {
  const lines = ["Subscription billing software: what we need", props.url, ""];
  for (const g of chosen.value) {
    lines.push(g.title);
    for (const i of g.items) lines.push(`- [ ] ${i.label}`, `  Ask: ${i.ask}`);
    lines.push("");
  }
  return lines.join("\n").trim();
}

const kit = useGrowthKit();
const used = ref(false);
watch(ticked, () => {
  if (!used.value) kit.event("checklist_tick", "tool");
  used.value = true;
});
const route = useRoute();
onMounted(() => {
  if (route.query.need != null) used.value = true;
});
watchEffect(() => {
  if (!used.value || count.value === 0) return;
  kit.state.value.result = {
    label: `Your billing checklist: ${count.value} of ${total} ticked`,
    rows: chosen.value
      .slice(0, 4)
      .map((g) => ({ name: g.title, value: `${g.items.length} to check`, us: false })),
    note: "Ask every tool the same questions, in the same order.",
  };
});
</script>

<template>
  <form class="bc" aria-labelledby="bc-title" data-tool @submit.prevent>
    <div class="bc-pick">
      <p id="bc-title" class="mk-label">Tick what your business needs</p>
      <div class="bc-groups">
        <fieldset v-for="g in groups" :key="g.id" class="bc-group">
          <legend>{{ g.title }}</legend>
          <label v-for="i in g.items" :key="i.id" class="bc-item" :class="{ on: on.has(i.id) }">
            <input
              type="checkbox"
              :checked="on.has(i.id)"
              @change="toggle(i.id, ($event.target as HTMLInputElement).checked)"
            />
            <span>{{ i.label }}</span>
          </label>
        </fieldset>
      </div>
    </div>
    <div class="bc-out" aria-live="polite">
      <div class="bc-out-in">
        <div class="bc-out-top">
          <p class="mk-label">Your list</p>
          <b>{{ count }} of {{ total }}</b>
        </div>
        <div v-if="count === 0" class="bc-empty">
          <p>Tick the boxes you need. Each one becomes a question you can ask any billing tool.</p>
          <p class="mk-label">What you will see</p>
          <ul class="bc-sample" aria-hidden="true">
            <li>
              <span>Per-seat or per-unit pricing</span>
              <small
                >Ask: Can a customer add or remove seats mid-period, and how is that charged?</small
              >
            </li>
            <li>
              <span>US sales tax by state</span>
              <small
                >Ask: Does it calculate sales tax on each line, and who files and remits?</small
              >
            </li>
          </ul>
        </div>
        <div v-else class="bc-list">
          <div v-for="g in chosen" :key="g.id">
            <h3>{{ g.title }}</h3>
            <ul>
              <li v-for="i in g.items" :key="i.id">
                <span>{{ i.label }}</span>
                <small>Ask: {{ i.ask }}</small>
              </li>
            </ul>
          </div>
        </div>
        <div class="bc-actions">
          <MkCopy :source="asText">
            <template #default="{ copy, copied }">
              <UButton
                type="button"
                color="neutral"
                variant="outline"
                :disabled="count === 0"
                :leading-icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
                @click="copy"
              >
                {{ copied ? "Copied" : "Copy as a checklist" }}
              </UButton>
            </template>
          </MkCopy>
          <UButton
            type="button"
            color="neutral"
            variant="ghost"
            :disabled="count === 0"
            @click="clear"
          >
            Clear
          </UButton>
        </div>
      </div>
    </div>
  </form>
</template>

<style scoped>
.bc {
  display: grid;
  color: var(--ui-text);
  overflow: clip;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: var(--mk-shadow);
}
@media (min-width: 1024px) {
  .bc {
    grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr);
  }
  .bc-groups {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  /* The list follows the reader down the boxes. */
  .bc-out-in {
    position: sticky;
    top: 6rem;
  }
}
.bc-groups {
  display: grid;
  gap: 1.25rem 1.5rem;
}
.bc-pick,
.bc-out {
  display: grid;
  align-content: start;
  gap: 1rem;
  padding: 1.5rem;
}
.bc-out {
  border-top: 1px solid var(--ui-border);
  background: var(--mk-wash);
}
@media (min-width: 1024px) {
  .bc-out {
    border-top: 0;
    border-left: 1px solid var(--ui-border);
  }
}
.bc-group {
  display: grid;
  gap: 0.25rem;
  min-width: 0;
  padding: 0;
  border: 0;
}
.bc-group legend {
  margin-bottom: 0.25rem;
  padding: 0;
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.bc-item {
  display: grid;
  grid-template-columns: 1.25rem minmax(0, 1fr);
  gap: 0.625rem;
  align-items: start;
  padding: 0.4375rem 0.625rem;
  border-radius: 0.5rem;
  font-size: 0.9375rem;
  line-height: 1.45;
  color: var(--ui-text-muted);
  cursor: pointer;
}
.bc-item:hover {
  background: var(--mk-wash);
}
.bc-item.on {
  background: var(--mk-accent-soft);
  color: var(--ui-text-highlighted);
}
.bc-item input {
  width: 1.125rem;
  height: 1.125rem;
  margin-top: 0.1875rem;
  accent-color: var(--ui-primary);
  cursor: pointer;
}
.bc-item:has(input:focus-visible) {
  outline: 2px solid var(--ui-primary);
  outline-offset: 1px;
}
.bc-out-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}
.bc-out-top b {
  font-size: 1.5rem;
  font-weight: 600;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  color: var(--ui-text-highlighted);
}
.bc-out-in {
  display: grid;
  gap: 1rem;
}
.bc-empty {
  display: grid;
  gap: 0.75rem;
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-muted);
}
.bc-sample {
  display: grid;
  gap: 0.625rem;
  opacity: 0.55;
}
.bc-sample li {
  display: grid;
  gap: 0.125rem;
  padding-left: 0.75rem;
  border-left: 2px dashed var(--ui-border-accented);
  font-size: 0.9375rem;
  color: var(--ui-text-highlighted);
}
.bc-sample small {
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
.bc-list {
  display: grid;
  gap: 1rem;
}
.bc-list h3 {
  margin-bottom: 0.375rem;
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.bc-list ul {
  display: grid;
  gap: 0.625rem;
}
.bc-list li {
  display: grid;
  gap: 0.125rem;
  padding-left: 0.75rem;
  border-left: 2px solid var(--ui-border-accented);
  font-size: 0.9375rem;
  line-height: 1.45;
  color: var(--ui-text-highlighted);
}
.bc-list small {
  font-size: 0.8125rem;
  line-height: 1.45;
  color: var(--ui-text-muted);
}
.bc-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>
