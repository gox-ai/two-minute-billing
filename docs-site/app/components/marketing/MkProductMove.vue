<script setup lang="ts">
/**
 * "Moving over": the product pages' dark band. On Cloud we move a business's records for it,
 * free; a self-hosted install uses the open-source importer or the CSV import. The page names
 * what it brings over (`what`) and adds its own sentence (`lead`, MkProse links allowed).
 * The page's demo request stays in the closing call (MkCta), so the band carries no button.
 */
import MkFold from "./MkFold.vue";
import MkProse from "./MkProse.vue";

const props = withDefaults(defineProps<{ title?: string; lead: string; what: string }>(), {
  title: "Moving from your current billing tool",
});
</script>

<template>
  <MkFold id="moving" name="moving" surface="dark" job="reassure" class="mk-band pm-band">
    <UContainer class="pm-grid">
      <div>
        <h2 class="mk-h2 pm-h">{{ props.title }}</h2>
        <p class="pm-p"><MkProse :text="props.lead" /></p>
      </div>
      <dl class="pm-ways">
        <div>
          <dt>On Two Minute Billing Cloud</dt>
          <dd>
            We move {{ props.what }} for you, free. Card numbers never travel: customers keep the
            cards saved at your payment gateway.
          </dd>
        </div>
        <div>
          <dt>Self-hosted</dt>
          <dd>
            <MkProse
              text="The importer is open source. The CSV import takes one file for each kind of record, shows what changes before it writes, and can be undone. See [importing from CSV files](/help/guides/import-your-data)."
            />
          </dd>
        </div>
      </dl>
    </UContainer>
  </MkFold>
</template>

<style scoped>
.pm-band {
  background: var(--mk-night);
  color: var(--mk-night-text);
}
:global(.dark) .pm-band {
  background: var(--mk-night-deep);
  border-block: 1px solid rgb(255 255 255 / 0.06);
}
.pm-grid {
  display: grid;
  gap: 2rem;
}
.pm-grid > div {
  max-width: 48rem;
}
.pm-h {
  color: var(--mk-night-head);
}
.pm-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.65;
  color: var(--mk-night-body);
}
.pm-ways {
  display: grid;
  gap: 1.25rem;
  max-width: 48rem;
}
.pm-ways > div {
  padding-top: 1.25rem;
  border-top: 1px solid rgb(255 255 255 / 0.14);
}
.pm-ways dt {
  font-weight: 600;
  color: var(--mk-night-head);
}
.pm-ways dd {
  margin-top: 0.375rem;
  line-height: 1.6;
  color: var(--mk-night-body);
}
.pm-band :deep(.mk-link) {
  color: var(--mk-night-link);
  text-decoration-color: rgb(127 214 225 / 0.4);
}
.pm-band :deep(.mk-link-plus) {
  background: rgb(127 214 225 / 0.16);
  color: var(--mk-night-link);
}
</style>
