<script setup lang="ts">
/**
 * A ruled text table for the company pages (/integrations, /open-source, /security): a caption,
 * a scroll box (role=region, focusable) and a source line under it. The first cell of a row is
 * its header. Slot `cell` (row, col, text) replaces one cell's content, such as a logo or a link.
 */
const props = defineProps<{
  caption: string;
  head: string[];
  rows: string[][];
  /** What the facts come from, already worded ("our HubSpot setup guide"). */
  source?: string;
  sourceTo?: string;
  /** YYYY-MM-DD: when the facts were last checked. */
  checked?: string;
}>();

const checkedLabel = computed(() =>
  props.checked
    ? new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(
        new Date(`${props.checked}T00:00:00Z`),
      )
    : "",
);
</script>

<template>
  <div class="mk-ctab">
    <div class="mk-ctab-wrap" role="region" :aria-label="caption" tabindex="0">
      <table :data-checked="checked" :data-source="sourceTo">
        <caption>
          {{
            caption
          }}
        </caption>
        <thead>
          <tr>
            <th v-for="h in head" :key="h" scope="col">{{ h }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(r, i) in rows" :key="r[0]">
            <template v-for="(c, j) in r" :key="j">
              <th v-if="j === 0" scope="row">
                <slot name="cell" :row="i" :col="j" :text="c">{{ c }}</slot>
              </th>
              <td v-else :data-label="head[j]">
                <slot name="cell" :row="i" :col="j" :text="c">{{ c }}</slot>
              </td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="source" class="mk-ctab-src">
      Source:
      <ULink v-if="sourceTo" :to="sourceTo">{{ source }}</ULink
      ><template v-else>{{ source }}</template
      ><template v-if="checkedLabel">, checked {{ checkedLabel }}</template
      >.
    </p>
  </div>
</template>

<style scoped>
.mk-ctab-wrap {
  overflow-x: auto;
  border: 1px solid var(--ui-border);
  border-radius: 0.625rem;
  background: var(--ui-bg);
}
.mk-ctab-wrap:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
table {
  width: 100%;
  min-width: 20rem;
  border-collapse: collapse;
  font-size: 0.9375rem;
  line-height: 1.55;
}
caption {
  caption-side: top;
  padding: 0.875rem 1.25rem;
  border-bottom: 1px solid var(--ui-border);
  text-align: left;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
th,
td {
  padding: 0.75rem 0.875rem;
  text-align: left;
  vertical-align: top;
}
thead th {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--ui-text-muted);
}
tbody tr {
  border-top: 1px solid var(--ui-border);
}
tbody th {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
td {
  color: var(--ui-text-toned);
}
/* Phones: each row is a block, and each cell names its column. */
@media (max-width: 639px) {
  table,
  tbody,
  tr {
    display: block;
    min-width: 0;
  }
  thead {
    display: none;
  }
  tr {
    padding: 0.75rem 1rem;
  }
  tbody th,
  td {
    display: block;
    padding: 0.125rem 0;
  }
  td[data-label]:not([data-label=""])::before {
    content: attr(data-label);
    display: block;
    margin-top: 0.375rem;
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--ui-text-dimmed);
  }
  caption {
    display: block;
    padding: 0.75rem 1rem;
  }
}
@media (min-width: 640px) {
  th,
  td {
    padding: 0.875rem 1.25rem;
  }
}
.mk-ctab-src {
  margin-top: 0.625rem;
  font-size: 0.75rem;
  color: var(--ui-text-dimmed);
}
.mk-ctab-src a {
  text-decoration: underline;
  text-underline-offset: 2px;
}
.mk-ctab-src a:hover {
  color: var(--ui-primary);
}
</style>
