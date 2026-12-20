<script setup lang="ts">
/**
 * The hero's demo: three ways to bill, one card per step, one line saying what Two Minute
 * Billing did, and a strip with the money on the merchant's own gateway. Every figure is an
 * example and agrees with the others: Team is $39.00 + 7.25% tax; a 20% markup on model cost
 * gives a 17% margin.
 *
 * It plays one story (9 s a step) while on screen, then stops; any use stops it for good.
 * Reduced motion shows the first step still. `?demo=` and `?step=` open a story or a step (a
 * step opens paused); the address is read after hydration, because the page is prerendered
 * without it.
 */
type Row = { k: string; c?: string; v: string; total?: boolean };
type Pay = { k: string; v: string; s?: string };
interface Step {
  name: string;
  title: string;
  chip: string;
  ok?: boolean;
  /** Column labels when a row carries a cost and a price. */
  head?: { k: string; c: string; v: string };
  rows: Row[];
  /** What Two Minute Billing did, after its name: no figures, the card shows them. */
  caption: string;
  pay: Pay[];
}
interface Story {
  key: string;
  label: string;
  who: string;
  steps: Step[];
}

const PAID = "Paid";
const COLLECTED = "Collected on your gateway";

const STORIES: Story[] = [
  {
    key: "subscription",
    label: "Subscription",
    who: "Customer: Ana Ruiz, Harbor Pine Studio",
    steps: [
      {
        name: "Subscribe",
        title: "Checkout · Team plan",
        chip: "Subscribed",
        rows: [
          { k: "Team plan, monthly", v: "$39.00" },
          { k: "California sales tax 7.25%", v: "$2.83" },
          { k: "Paid today", v: "$41.83", total: true },
        ],
        caption: "raises the first invoice and charges it on your own gateway account.",
        pay: [
          { k: "This charge", v: "$41.83", s: PAID },
          { k: COLLECTED, v: "$41.83" },
        ],
      },
      {
        name: "Renewal",
        title: "Invoice KW-1187",
        chip: "Paid",
        ok: true,
        rows: [
          { k: "Team plan, renews Nov 21", v: "$39.00" },
          { k: "California sales tax 7.25%", v: "$2.83" },
          { k: "Total", v: "$41.83", total: true },
        ],
        caption: "renews on schedule, charges your gateway and emails the paid invoice.",
        pay: [
          { k: "This charge", v: "$41.83", s: PAID },
          { k: COLLECTED, v: "$83.66" },
        ],
      },
      {
        name: "Upgrade",
        title: "Plan change",
        chip: "Prorated",
        rows: [
          { k: "Team → Business", v: "$39 → $99 a month" },
          { k: "Difference, 20 of 30 days left", v: "$40.00" },
          { k: "California sales tax 7.25%", v: "$2.90" },
          { k: "Due now", v: "$42.90", total: true },
        ],
        caption: "prorates the upgrade and charges the difference now.",
        pay: [
          { k: "This charge", v: "$42.90", s: PAID },
          { k: COLLECTED, v: "$126.56" },
        ],
      },
    ],
  },
  {
    key: "ai",
    label: "AI pricing",
    who: "Customer: Jonah",
    steps: [
      {
        name: "Price",
        title: "Model prices",
        chip: "Model cost + 20%",
        head: { k: "Per call", c: "Model cost", v: "Your price" },
        rows: [
          { k: "Text, per 1M tokens", c: "$2.50", v: "$3.00" },
          { k: "Image, each", c: "$0.05", v: "$0.06" },
        ],
        caption: "prices every call from the model's list price plus your markup.",
        pay: [
          { k: "This step", v: "Not charged yet" },
          { k: COLLECTED, v: "$0.00" },
        ],
      },
      {
        name: "Credits",
        title: "Prepaid credit",
        chip: "Automatic top-up",
        rows: [
          { k: "Checked before each call", v: "Yes" },
          { k: "Top up when below", v: "$10.00" },
          { k: "Added in credit", v: "$50.00", total: true },
        ],
        caption: "checks credit before each call and tops it up before it runs out.",
        pay: [
          { k: "This charge", v: "$50.00", s: PAID },
          { k: COLLECTED, v: "$50.00" },
        ],
      },
      {
        name: "Margin",
        title: "This billing period",
        chip: "Margin 17%",
        ok: true,
        rows: [
          { k: "Usage, paid with credit", v: "$33.00" },
          { k: "Model cost", v: "$27.50" },
          { k: "Margin", v: "$5.50", total: true },
        ],
        caption: "records the model cost on every call, so you see your margin.",
        pay: [
          { k: "This step", v: "No new charge" },
          { k: COLLECTED, v: "$50.00" },
        ],
      },
    ],
  },
  {
    key: "order",
    label: "One-time order",
    who: "Customer: Noah Bennett",
    steps: [
      {
        name: "Order",
        title: "Order · 2 stoneware mugs",
        chip: "Tax added",
        rows: [
          { k: "2 × stoneware mug", v: "$36.00" },
          { k: "California sales tax 7.25%", v: "$2.61" },
          { k: "Total", v: "$38.61", total: true },
        ],
        caption: "adds the sales tax and raises the invoice.",
        pay: [
          { k: "This charge", v: "Not charged yet" },
          { k: COLLECTED, v: "$0.00" },
        ],
      },
      {
        name: "Pay",
        title: "Invoice LM-2207",
        chip: "Paid",
        ok: true,
        rows: [
          { k: "Paid by", v: "Noah Bennett" },
          { k: "Receipt", v: "Emailed" },
          { k: "Total", v: "$38.61", total: true },
        ],
        caption: "takes the payment on your gateway and emails the receipt.",
        pay: [
          { k: "This charge", v: "$38.61", s: PAID },
          { k: COLLECTED, v: "$38.61" },
        ],
      },
    ],
  },
];

const STEP_MS = 9000;

const kit = useGrowthKit();
// The page is prerendered without a query, so the first render is always the first story; the
// address (?demo=, ?step=) is applied after hydration, in onMounted.
const si = ref(0);
const st = ref(0);
const paused = ref(false);
const story = computed(() => STORIES[si.value]!);
const step = computed(() => story.value.steps[st.value]!);

/** The collected total counts up to its new value on each step: the one moving figure. */
const collected = computed(() => step.value.pay.find((p) => p.k === COLLECTED)?.v ?? "$0.00");
const shown = ref(collected.value);
const money = (s: string) => Number(s.replace(/[^0-9.]/g, "")) || 0;
let raf = 0;
watch(collected, (to, from) => {
  cancelAnimationFrame(raf);
  const a = money(from);
  const b = money(to);
  if (a === b || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    shown.value = to;
    return;
  }
  const t0 = performance.now();
  const tick = (t: number) => {
    const k = Math.min((t - t0) / 700, 1);
    const eased = 1 - (1 - k) ** 3;
    shown.value = `$${(a + (b - a) * eased).toFixed(2)}`;
    if (k < 1) raf = requestAnimationFrame(tick);
    else shown.value = to;
  };
  raf = requestAnimationFrame(tick);
});

const root = ref<HTMLElement>();
let timer: ReturnType<typeof setInterval> | undefined;
let visible = false;
let io: IntersectionObserver | undefined;

/** Autoplay walks one story and stops on its last step; Play moves on from there. */
function next() {
  if (st.value < story.value.steps.length - 1) {
    st.value++;
    if (st.value === story.value.steps.length - 1) stop();
  } else {
    si.value = (si.value + 1) % STORIES.length;
    st.value = 0;
  }
}
function run() {
  clearInterval(timer);
  if (!paused.value && visible) timer = setInterval(next, STEP_MS);
}
function stop() {
  paused.value = true;
  clearInterval(timer);
}
function writeUrl() {
  const u = new URL(location.href);
  u.searchParams.set("demo", story.value.key);
  u.searchParams.delete("step");
  // Not router.replace: a query change must not scroll or re-run the page.
  window.history.replaceState(window.history.state, "", u);
}
function pickStory(i: number) {
  stop();
  si.value = i;
  st.value = 0;
  writeUrl();
  kit.event("demo_pick", "hero", { demo: STORIES[i]!.key });
}
function pickStep(i: number) {
  stop();
  st.value = i;
  writeUrl();
}
function toggle() {
  if (paused.value) {
    paused.value = false;
    next();
    run();
  } else stop();
}

// A prerendered page hydrates on its plain path, then the router restores the query:
// follow the route, not the first value of location.search.
const route = useRoute();
function applyQuery() {
  const demo = route.query.demo;
  const qi = STORIES.findIndex((s) => s.key === demo);
  if (qi >= 0) si.value = qi;
  const q = route.query.step;
  if (q != null) {
    st.value = Math.min(Math.max(Number(q) - 1 || 0, 0), story.value.steps.length - 1);
    paused.value = true;
  }
}
watch(() => [route.query.demo, route.query.step], applyQuery);

onMounted(() => {
  applyQuery();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) paused.value = true;
  io = new IntersectionObserver(([e]) => {
    visible = !!e?.isIntersecting;
    run();
  });
  if (root.value) io.observe(root.value);
});
onBeforeUnmount(() => {
  clearInterval(timer);
  cancelAnimationFrame(raf);
  io?.disconnect();
});
</script>

<template>
  <figure
    ref="root"
    class="hd"
    :class="{ 'hd-playing': !paused }"
    :style="{ '--hd-step': `${STEP_MS}ms` }"
    data-md="skip"
    aria-label="Example: three ways to bill, step by step"
    @keydown="stop"
  >
    <div class="hd-tabs" role="group" aria-label="Ways to bill">
      <button
        v-for="(s, i) in STORIES"
        :key="s.key"
        type="button"
        class="hd-tab"
        :aria-pressed="i === si"
        @click="pickStory(i)"
      >
        {{ s.label }}
      </button>
    </div>
    <div class="hd-row">
      <div class="hd-steps" role="group" aria-label="Steps">
        <button
          v-for="(x, i) in story.steps"
          :key="x.name"
          type="button"
          class="hd-step"
          :class="{ 'hd-done': i < st }"
          :aria-pressed="i === st"
          @click="pickStep(i)"
        >
          <span>{{ i + 1 }} · {{ x.name }}</span>
          <i class="hd-track" aria-hidden="true"
            ><i v-if="i === st" :key="`${si}-${st}-${paused}`" class="hd-fill"
          /></i>
        </button>
      </div>
      <span class="hd-eg">Example</span>
      <button
        type="button"
        class="hd-pause"
        :aria-pressed="paused"
        :aria-label="paused ? 'Play the demo' : 'Pause the demo'"
        @click="toggle"
      >
        <UIcon :name="paused ? 'i-lucide-play' : 'i-lucide-pause'" class="size-3.5" />
      </button>
    </div>
    <!-- Every card and caption sits in one grid cell, so the box always has the tallest one's
         height and switching a story or a step never moves the page. Only the current one shows. -->
    <div class="hd-stage" :aria-live="paused ? 'polite' : 'off'">
      <template v-for="(s, i) in STORIES" :key="s.key">
        <div
          v-for="(x, j) in s.steps"
          :key="x.name"
          class="hd-card"
          :class="{ on: i === si && j === st }"
          :aria-hidden="i === si && j === st ? undefined : 'true'"
        >
          <div class="hd-card-top">
            <div>
              <span class="hd-who">{{ s.who }}</span>
              <b class="hd-title">{{ x.title }}</b>
            </div>
            <span class="hd-chip" :class="{ 'hd-chip-ok': x.ok }">{{ x.chip }}</span>
          </div>
          <div class="hd-rows" :class="{ 'hd-cols': x.head }">
            <div v-if="x.head" class="hd-r hd-head">
              <span>{{ x.head.k }}</span
              ><span>{{ x.head.c }}</span
              ><span>{{ x.head.v }}</span>
            </div>
            <div v-for="r in x.rows" :key="r.k" class="hd-r" :class="{ 'hd-tot': r.total }">
              <span>{{ r.k }}</span
              ><span v-if="x.head">{{ r.c }}</span
              ><span>{{ r.v }}</span>
            </div>
          </div>
        </div>
      </template>
    </div>
    <div class="hd-caps">
      <template v-for="(s, i) in STORIES" :key="s.key">
        <p
          v-for="(x, j) in s.steps"
          :key="x.name"
          class="hd-cap"
          :class="{ on: i === si && j === st }"
          :aria-hidden="i === si && j === st ? undefined : 'true'"
        >
          <b>Two Minute Billing</b> {{ x.caption }}
        </p>
      </template>
    </div>
    <div class="hd-money">
      <span v-for="p in step.pay" :key="p.k" class="hd-m" :class="{ 'hd-sum': p.k === COLLECTED }">
        <small>{{ p.k }}</small
        ><b>
          {{ p.k === COLLECTED ? shown : p.v }}
          <em v-if="p.s" :key="`${si}-${st}`" class="hd-paid">{{ p.s }}</em>
        </b>
      </span>
    </div>
  </figure>
</template>

<style scoped>
.hd {
  position: relative;
  display: grid;
  gap: 0.875rem;
  min-width: 0;
  padding: 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--mk-wash);
}
.hd > * {
  min-width: 0;
}
.hd-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.375rem;
}
.hd-tab,
.hd-pause {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 0.4375rem 0.75rem;
  border-radius: 999px;
  border: 1px solid var(--ui-border);
  background: var(--mk-card);
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--ui-text-toned);
  cursor: pointer;
}
.hd-tab:hover,
.hd-pause:hover {
  border-color: var(--mk-spoke);
}
.hd-tab[aria-pressed="true"] {
  border-color: var(--ui-primary);
  color: var(--ui-primary);
  box-shadow: 0 0 0 3px color-mix(in oklab, var(--ui-primary) 12%, transparent);
}
.hd-pause {
  flex: none;
  display: inline-grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  padding: 0;
}
.hd-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
/* The steps read as a timeline: one track per step, the current one filling over its time. */
.hd-steps {
  flex: 1;
  display: grid;
  grid-auto-columns: minmax(0, 1fr);
  grid-auto-flow: column;
  gap: 0.5rem;
}
.hd-step {
  display: grid;
  gap: 0.3125rem;
  text-align: left;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
  cursor: pointer;
}
.hd-step > span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.hd-step[aria-pressed="true"] {
  color: var(--ui-text-highlighted);
  font-weight: 600;
}
.hd-track {
  position: relative;
  display: block;
  height: 3px;
  border-radius: 999px;
  background: var(--mk-spoke);
  overflow: hidden;
}
.hd-done .hd-track,
.hd-fill {
  background: var(--ui-primary);
}
.hd-fill {
  position: absolute;
  inset: 0;
  border-radius: inherit;
}
.hd-playing .hd-fill {
  transform-origin: left;
  animation: hd-fill var(--hd-step) linear both;
}
@keyframes hd-fill {
  from {
    transform: scaleX(0);
  }
  to {
    transform: scaleX(1);
  }
}
.hd-eg {
  flex: none;
  font-size: 0.75rem;
  color: var(--ui-text-dimmed);
}
.hd-stage,
.hd-caps {
  display: grid;
}
.hd-stage > *,
.hd-caps > * {
  grid-area: 1 / 1;
  visibility: hidden;
  opacity: 0;
}
.hd-stage > .on,
.hd-caps > .on {
  visibility: visible;
  opacity: 1;
  transition: opacity 0.35s ease-out;
}
.hd-stage > .on {
  animation: hd-in 0.35s ease-out;
}
@keyframes hd-in {
  from {
    transform: translateY(6px);
  }
}
.hd-card {
  display: grid;
  gap: 0.875rem;
  align-content: start;
  padding: 1.25rem 1.375rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.625rem;
  background: var(--mk-card);
  box-shadow: var(--mk-shadow);
}
.hd-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}
.hd-who {
  display: block;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
.hd-title {
  display: block;
  margin-top: 0.125rem;
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.hd-chip {
  flex: none;
  padding: 0.125rem 0.5rem;
  border-radius: 999px;
  border: 1px solid var(--mk-plain-line);
  background: var(--mk-plain-soft);
  color: var(--mk-plain-text);
  font-size: 0.8125rem;
  font-weight: 500;
}
.hd-chip-ok {
  border-color: color-mix(in oklab, var(--mk-ok) 35%, transparent);
  background: color-mix(in oklab, var(--mk-ok) 12%, transparent);
  color: var(--mk-ok);
}
.hd-rows {
  display: grid;
  gap: 0.375rem;
  font-size: 0.9375rem;
  color: var(--ui-text-toned);
  font-variant-numeric: tabular-nums;
}
.hd-r {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}
.hd-r > :last-child {
  text-align: right;
}
.hd-cols .hd-r {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 6rem 6rem;
}
.hd-cols .hd-r > :not(:first-child) {
  text-align: right;
}
.hd-cols .hd-r > :last-child {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.hd-head {
  padding-bottom: 0.375rem;
  border-bottom: 1px solid var(--ui-border);
  font-size: 0.75rem;
  color: var(--ui-text-muted);
}
.hd-cols .hd-head > :last-child {
  font-weight: 500;
  color: var(--ui-text-muted);
}
.hd-tot {
  padding-top: 0.5rem;
  border-top: 1px solid var(--ui-border);
}
.hd-tot > :last-child {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.hd-cap {
  font-size: 0.9375rem;
  line-height: 1.5;
  color: var(--ui-text-toned);
}
.hd-cap b {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.hd-money {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--ui-border);
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
}
.hd-money > span {
  display: grid;
}
.hd-money small {
  font-size: 0.75rem;
  color: var(--ui-text-muted);
}
.hd-money b {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.hd-sum {
  text-align: right;
}
.hd-sum b {
  justify-content: flex-end;
  font-size: 1.125rem;
}
.hd-paid {
  padding: 0 0.4375rem;
  border-radius: 999px;
  font-style: normal;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--mk-ok);
  background: color-mix(in oklab, var(--mk-ok) 12%, transparent);
  animation: hd-pop 0.45s ease-out 0.25s both;
}
@keyframes hd-pop {
  from {
    opacity: 0;
    transform: scale(0.8);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
@media (prefers-reduced-motion: reduce) {
  .hd-stage > .on,
  .hd-caps > .on {
    transition: none;
    animation: none;
  }
  .hd-paid,
  .hd-playing .hd-fill {
    animation: none;
  }
}
@media (max-width: 639px) {
  .hd {
    padding: 0.875rem;
    gap: 0.625rem;
  }
  .hd-tabs {
    gap: 0.25rem;
  }
  .hd-tab {
    padding: 0.375rem 0.125rem;
    font-size: 0.8125rem;
    letter-spacing: -0.01em;
  }
  .hd-eg {
    display: none;
  }
  .hd-steps {
    gap: 0.375rem;
  }
  .hd-step {
    font-size: 0.75rem;
  }
  .hd-card {
    padding: 0.875rem 1rem;
    gap: 0.625rem;
  }
  .hd-cols .hd-r {
    grid-template-columns: minmax(0, 1fr) 4.5rem 4.5rem;
  }
  .hd-cap {
    font-size: 0.875rem;
  }
}
</style>
