<script setup lang="ts">
/**
 * Select a gateway to see where it serves, its payment methods and its currencies, from the same
 * data as /integrations (data/gateways.json). The selection is in the address (?gateway=), so a
 * shared link opens on it, and the exit offer can name it.
 * Slots: `text` sits above the logos, `visual` above the details. Desktop: two columns;
 * below 1024px: text, logos, visual, details.
 */
import PartnerLogo from "~/components/content/PartnerLogo.vue";
import type { PartnerLogoKey } from "~/utils/partner-logos";
import gatewayData from "../../../data/gateways.json";
import MkHint from "./MkHint.vue";

const gateways = gatewayData.gateways;
const route = useRoute();
const kit = useGrowthKit();

const key = ref(
  gateways.some((g) => g.key === route.query.gateway) ? String(route.query.gateway) : "stripe",
);
const g = computed(() => gateways.find((x) => x.key === key.value) ?? gateways[0]!);
const methods = computed(() => {
  const m = g.value.methods.join(", ");
  const w = g.value.payNowWallets;
  return w?.length ? `${m}, with ${w.join(" and ")}` : m;
});

if (route.query.gateway && g.value.key === route.query.gateway)
  kit.state.value.picked = g.value.name;
// A prerendered page hydrates on its plain path, then the router restores the query.
watch(
  () => route.query.gateway,
  (q) => {
    if (gateways.some((x) => x.key === q)) {
      key.value = String(q);
      kit.state.value.picked = g.value.name;
    }
  },
);

function pick(k: string) {
  key.value = k;
  kit.state.value.picked = g.value.name;
  // Not router.replace: a query change must not scroll or re-run the page.
  const u = new URL(location.href);
  u.searchParams.set("gateway", k);
  window.history.replaceState(window.history.state, "", u);
  kit.event("gateway_pick", "payments", { gateway: k });
}
</script>

<template>
  <div class="mk-gwp">
    <div class="mk-gwp-col">
      <div v-if="$slots.text" class="mk-gwp-text"><slot name="text" /></div>
      <div class="mk-gwp-pick">
        <MkHint id="gateway" text="Select a gateway" controls=".mk-gwp-chip" class="mk-gwp-hint" />
        <div class="mk-gwp-chips" role="group" aria-label="Payment gateways">
          <button
            v-for="x in gateways"
            :key="x.key"
            type="button"
            class="mk-gwp-chip"
            :aria-pressed="x.key === key"
            @click="pick(x.key)"
          >
            <PartnerLogo
              :name="x.key as PartnerLogoKey"
              :area="900"
              :max-width="96"
              :label="x.name"
            />
          </button>
        </div>
      </div>
    </div>
    <div class="mk-gwp-col">
      <div v-if="$slots.visual" class="mk-gwp-visual"><slot name="visual" /></div>
      <div class="mk-gwp-card">
        <p class="mk-gwp-name">{{ g.name }}</p>
        <dl class="mk-gwp-out" aria-live="polite">
          <div>
            <dt class="mk-label">Where it serves</dt>
            <dd>{{ g.regions }}</dd>
          </div>
          <div>
            <dt class="mk-label">Payment methods</dt>
            <dd>{{ methods }}</dd>
          </div>
          <div>
            <dt class="mk-label">Currencies</dt>
            <dd>{{ g.currencies }}</dd>
          </div>
        </dl>
        <ULink :to="g.guide" class="mk-gwp-guide"
          >Connect {{ g.name }}: the setup guide<UIcon name="i-lucide-arrow-right" class="size-3.5"
        /></ULink>
      </div>
    </div>
  </div>
</template>
