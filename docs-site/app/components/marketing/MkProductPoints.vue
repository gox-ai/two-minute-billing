<script setup lang="ts">
/**
 * The points of a product panel. `icons`: a list, each point with its icon, a bold title and one
 * line. `terms`: the same as a definition list without icons, for facts a reader looks up.
 * Two per row from 640 px; `one` keeps one per row (an odd count never leaves an orphan);
 * `wide` puts four in a row from 1024 px, for a list across a whole panel.
 */
const props = withDefaults(
  defineProps<{
    items: { icon?: string; title: string; body: string }[];
    as?: "icons" | "terms";
    one?: boolean;
    wide?: boolean;
  }>(),
  { as: "icons", one: false, wide: false },
);
</script>

<template>
  <dl
    v-if="props.as === 'terms'"
    class="pp-list"
    :class="{ 'pp-one': props.one, 'pp-wide': props.wide }"
  >
    <div v-for="p in props.items" :key="p.title">
      <dt>{{ p.title }}</dt>
      <dd>{{ p.body }}</dd>
    </div>
  </dl>
  <ul v-else class="pp-list" :class="{ 'pp-one': props.one, 'pp-wide': props.wide }">
    <li v-for="p in props.items" :key="p.title" class="pp-ico">
      <UIcon :name="p.icon ?? 'i-lucide-dot'" class="mk-ico mt-0.5 size-4.5 shrink-0" />
      <span>
        <b>{{ p.title }}</b>
        <span>{{ p.body }}</span>
      </span>
    </li>
  </ul>
</template>

<style scoped>
.pp-list {
  display: grid;
  gap: 1.25rem 1.5rem;
  margin-top: 1.75rem;
}
@media (min-width: 640px) {
  .pp-list:not(.pp-one) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (min-width: 1024px) {
  .pp-list.pp-wide {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.pp-ico {
  display: flex;
  gap: 0.625rem;
}
.pp-ico > span {
  display: grid;
  gap: 0.25rem;
  min-width: 0;
}
.pp-list b,
.pp-list dt {
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.pp-ico > span > span,
.pp-list dd {
  font-size: 0.875rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.pp-list dd {
  margin-top: 0.25rem;
}
</style>
