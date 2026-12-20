<script setup lang="ts">
/**
 * /integrations' own tool: select a gateway and a tool, and see what reaches the tool and what
 * does not. The gateway never changes the answer: every tool reads billing records, not gateway
 * payments. The selection is in the address (?gateway=&tool=), so a shared link opens on it.
 */
import gatewayData from "../../../data/gateways.json";
import MkHint from "./MkHint.vue";

const props = defineProps<{ eventCount?: number }>();

type ToolKey = "hubspot" | "firstpromoter" | "webhooks";
/** `say` is the name inside a sentence; `to` is where its events go. */
const TOOLS: { key: ToolKey; name: string; say: string; to: string }[] = [
  { key: "hubspot", name: "HubSpot", say: "HubSpot", to: "HubSpot" },
  { key: "firstpromoter", name: "FirstPromoter", say: "FirstPromoter", to: "FirstPromoter" },
  { key: "webhooks", name: "Your code", say: "your own code", to: "your endpoints" },
];

const gateways = gatewayData.gateways;
const route = useRoute();
const kit = useGrowthKit();

const isGateway = (q: unknown) => gateways.some((g) => g.key === q);
const isTool = (q: unknown) => TOOLS.some((t) => t.key === q);
const gw = ref(isGateway(route.query.gateway) ? String(route.query.gateway) : "paypal");
const tool = ref<ToolKey>(isTool(route.query.tool) ? (route.query.tool as ToolKey) : "hubspot");

const g = computed(() => gateways.find((x) => x.key === gw.value) ?? gateways[0]!);
const t = computed(() => TOOLS.find((x) => x.key === tool.value)!);

const reaches = computed(() => {
  if (tool.value === "hubspot")
    return [
      "The customer, as a HubSpot contact and company",
      "The subscription, as a deal with its MRR, ARR or next billing amount",
      "The billing card on the record, with the amount due",
      "Each issued invoice, to a custom object, when you turn it on (HubSpot Enterprise)",
    ];
  if (tool.value === "firstpromoter")
    return [
      "A sign-up, when the customer has a referral id",
      "A sale for each paid invoice, after discounts and before tax",
      "A refund, so the commission follows the money",
      "A cancellation",
    ];
  return [
    `An event for each billing change${props.eventCount ? `: ${props.eventCount} event types` : ""}`,
    "Invoice paid, payment failed and subscription changes, to the endpoints you subscribe",
    "A retry when your endpoint is down, and a resend from the dashboard",
  ];
});

const misses = computed(() => {
  const out = [`A payment in your ${g.value.name} account that we did not bill`];
  if (tool.value === "hubspot")
    out.push("Records of a test business: HubSpot connects to live businesses only");
  if (tool.value === "firstpromoter")
    out.push("A sale for a customer with no referral id: that customer is not a referral");
  return out;
});

function sync() {
  kit.state.value.picked = `${g.value.name} and ${t.value.say}`;
  const u = new URL(location.href);
  u.searchParams.set("gateway", gw.value);
  u.searchParams.set("tool", tool.value);
  // Not router.replace: a query change must not scroll or re-run the page.
  window.history.replaceState(window.history.state, "", u);
  kit.event("stack_pick", "paypal-hubspot", { gateway: gw.value, tool: tool.value });
}
function pickTool(k: ToolKey) {
  tool.value = k;
  sync();
}
// A prerendered page hydrates on its plain path, then the router restores the query.
watch(
  () => [route.query.gateway, route.query.tool],
  ([qg, qt]) => {
    if (isGateway(qg)) gw.value = String(qg);
    if (isTool(qt)) tool.value = qt as ToolKey;
  },
);
</script>

<template>
  <div class="mk-cst">
    <div class="mk-cst-in">
      <div class="mk-cst-field">
        <label for="mk-cst-gw" class="mk-label">Your payment gateway</label>
        <div class="mk-cst-hintbox">
          <MkHint
            id="stack-gateway"
            text="Select your gateway"
            controls="#mk-cst-gw"
            class="mk-cst-hint"
          />
          <select id="mk-cst-gw" v-model="gw" class="mk-cst-select" @change="sync">
            <option v-for="x in gateways" :key="x.key" :value="x.key">{{ x.name }}</option>
          </select>
        </div>
      </div>
      <div class="mk-cst-field">
        <span id="mk-cst-tool-l" class="mk-label">Your tool</span>
        <div class="mk-cst-hintbox">
          <MkHint
            id="stack-tool"
            text="Select a tool"
            controls=".mk-cst-seg button"
            class="mk-cst-hint"
          />
          <div class="mk-cst-seg" role="group" aria-labelledby="mk-cst-tool-l">
            <button
              v-for="x in TOOLS"
              :key="x.key"
              type="button"
              :aria-pressed="x.key === tool"
              @click="pickTool(x.key)"
            >
              {{ x.name }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <div class="mk-cst-out" aria-live="polite">
      <p class="mk-cst-verdict">{{ g.name }} and {{ t.say }}: <b>yes, for what we bill.</b></p>
      <p class="mk-cst-note">
        {{ g.name }} collects the payment; we bill it and send the result on. The gateway does not
        change what {{ t.to }} get{{ t.key === "webhooks" ? "" : "s" }}.
        <template v-if="g.key === 'paypal'">
          PayPal takes PayPal wallet payments only, so connect a second gateway to take cards.
        </template>
      </p>
      <div class="mk-cst-cols">
        <div>
          <p class="mk-cst-h">Reaches {{ t.to }}</p>
          <ul>
            <li v-for="r in reaches" :key="r">
              <UIcon name="i-lucide-check" class="mk-cst-yes size-4 shrink-0" />
              {{ r }}
            </li>
          </ul>
        </div>
        <div>
          <p class="mk-cst-h">Does not</p>
          <ul>
            <li v-for="m in misses" :key="m">
              <UIcon name="i-lucide-minus" class="mk-cst-no size-4 shrink-0" />
              {{ m }}
            </li>
          </ul>
        </div>
      </div>
      <ULink :to="g.guide" class="mk-cst-guide"
        >Connect {{ g.name }}: the setup guide<UIcon name="i-lucide-arrow-right" class="size-3.5"
      /></ULink>
    </div>
  </div>
</template>

<style scoped>
.mk-cst {
  display: grid;
  gap: 1.25rem;
  padding: 1.5rem;
  border: 1px solid color-mix(in oklab, var(--mk-night-head) 10%, transparent);
  border-radius: 0.875rem;
  background: color-mix(in oklab, var(--mk-night-head) 4%, transparent);
  color: var(--mk-night-body);
}
.mk-cst .mk-label {
  display: block;
  margin-bottom: 0.5rem;
  color: var(--mk-night-label);
}
.mk-cst-in {
  display: grid;
  gap: 1rem;
}
.mk-cst-hintbox {
  position: relative;
}
.mk-cst-hint {
  position: absolute;
  bottom: calc(100% + 0.25rem);
  right: 0;
}
.mk-cst-select {
  width: 100%;
  max-width: 20rem;
  min-height: 2.75rem;
  padding: 0 0.875rem;
  border: 1px solid color-mix(in oklab, var(--mk-night-head) 18%, transparent);
  border-radius: 0.625rem;
  background: var(--mk-night-deep, var(--mk-night));
  color: var(--mk-night-head);
  font-size: 0.9375rem;
}
.mk-cst-seg {
  display: flex;
  gap: 0.375rem;
}
.mk-cst-seg button {
  flex: 1 1 auto;
  min-height: 2.75rem;
  padding: 0 0.75rem;
  white-space: nowrap;
  border: 1px solid color-mix(in oklab, var(--mk-night-head) 18%, transparent);
  border-radius: 999px;
  color: var(--mk-night-body);
  font-size: 0.875rem;
  font-weight: 500;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease;
}
.mk-cst-seg button:hover {
  border-color: color-mix(in oklab, var(--mk-night-head) 40%, transparent);
}
.mk-cst-seg button[aria-pressed="true"] {
  border-color: var(--mk-night-link);
  background: color-mix(in oklab, var(--mk-night-link) 14%, transparent);
  color: var(--mk-night-head);
}
.mk-cst-select:focus-visible,
.mk-cst-seg button:focus-visible {
  outline: 2px solid var(--mk-night-link);
  outline-offset: 2px;
}
.mk-cst-out {
  display: grid;
  gap: 0.75rem;
  padding-top: 1.25rem;
  border-top: 1px solid color-mix(in oklab, var(--mk-night-head) 10%, transparent);
}
.mk-cst-verdict {
  font-size: 1.125rem;
  color: var(--mk-night-head);
}
.mk-cst-verdict b {
  font-weight: 600;
  color: var(--mk-night-link);
}
.mk-cst-note {
  font-size: 0.9375rem;
  line-height: 1.6;
}
.mk-cst-cols {
  display: grid;
  gap: 1.25rem;
  margin-top: 0.25rem;
}
.mk-cst-h {
  margin-bottom: 0.5rem;
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--mk-night-muted);
}
.mk-cst-cols ul {
  display: grid;
  gap: 0.5rem;
}
.mk-cst-cols li {
  display: flex;
  gap: 0.5rem;
  font-size: 0.9375rem;
  line-height: 1.5;
}
.mk-cst-cols li :deep(svg) {
  margin-top: 0.2rem;
}
.mk-cst-yes {
  color: var(--mk-night-link);
}
.mk-cst-no {
  color: var(--mk-night-label);
}
.mk-cst-guide {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  width: fit-content;
  margin-top: 0.25rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--mk-night-link);
}
</style>
