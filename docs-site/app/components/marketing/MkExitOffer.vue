<script setup lang="ts">
/**
 * The exit offer: once a session, on a desktop, when the pointer leaves the top of the window
 * after real reading (past the first screen, and 20 seconds or a page tool used). Its words come
 * from what the reader did: the gateway they selected, else the fold they read longest (`topics`
 * names each fold for the reader). Beside the words, a card shows the reader's own numbers from
 * the page tool (kit state `result`), else what they start with; and a way to send the page, with
 * those numbers in its address, to the person who decides. Nothing shows to a visitor who already
 * went to sign up.
 */
import type { KitResult } from "~/composables/useGrowthKit";
import MkCopy from "./MkCopy.vue";
import MkCtaButton from "./MkCtaButton.vue";

const props = withDefaults(
  defineProps<{
    /** The title when there is nothing page-specific to say. */
    title: string;
    /** The title above "You read the most about ..." (the page's offer). Defaults to `title`. */
    topicTitle?: string;
    reason: string;
    /** data-fold name → what that fold is about, in a few words ("payments"). */
    topics?: Record<string, string>;
    /** The sentence that closes the page-aware line: a fact true on every page. */
    close?: string;
    /** The line when the reader did nothing page-specific. */
    intro?: string;
    label?: string;
    /** The page's three short points, as ticks. */
    points?: string[];
    /** The page's plan currency: the card's Free plan price is shown in it. */
    currency?: "USD" | "EUR" | "INR";
  }>(),
  {
    topics: () => ({}),
    currency: "USD",
    close: "Every feature is on the Free plan.",
    intro:
      "Connect the payment gateway account you already have, and bill your first customer on it.",
    label: "Start for free",
    points: () => [],
  },
);

const kit = useGrowthKit();
const dlg = ref<HTMLDialogElement>();
const dwell: Record<string, number> = {};
let current = "";
const t0 = Date.now();
const ios: IntersectionObserver[] = [];
let tick: ReturnType<typeof setInterval> | undefined;

const words = computed(() => {
  const g = kit.state.value.picked;
  if (g) {
    return {
      title: `Bill through ${g} on your own account`,
      lead: `Connect the ${g} account you already have. ${props.close}`,
    };
  }
  // The reader worked out their own numbers: the card shows them, the words point to it.
  if (kit.state.value.result) {
    return {
      title: props.topicTitle ?? props.title,
      lead: "Here are the numbers you worked out on this page. Send them to the person who decides, or start free now.",
    };
  }
  const top = Object.entries(dwell).sort((a, b) => b[1] - a[1])[0];
  const what = top && props.topics[top[0]];
  return {
    title: what ? (props.topicTitle ?? props.title) : props.title,
    lead: what ? `You read the most about ${what}. ${props.close}` : props.intro,
  };
});
const freePrice = computed(
  () =>
    `${new Intl.NumberFormat(moneyLocale(props.currency), { style: "currency", currency: props.currency, maximumFractionDigits: 0 }).format(0)} a month`,
);
/** The card: the page tool's result, else what every reader starts with. */
const card = computed<KitResult>(
  () =>
    kit.state.value.result ?? {
      label: "What you start with",
      rows: [
        { name: "Free plan", value: freePrice.value, us: true },
        kit.state.value.picked
          ? { name: "Payments", value: `${kit.state.value.picked}, your own account` }
          : { name: "Credit card to start", value: "Not needed" },
        { name: "Moving your billing", value: "We do it, free" },
      ],
    },
);
// Frozen while open, so the words never change under the reader.
const shown = ref({ title: props.title, lead: props.intro });
const shownCard = ref<KitResult>(card.value);

watch(
  () => kit.state.value.dialog,
  (d) => {
    const el = dlg.value;
    if (!el) return;
    if (d === "exit" && !el.open) {
      shown.value = words.value;
      shownCard.value = card.value;
      el.showModal();
      kit.event("exit_offer_view", "exit");
    } else if (d !== "exit" && el.open) {
      el.close();
    }
  },
);

function dismiss(how: string) {
  if (kit.state.value.dialog !== "exit") return;
  kitSession.set(KIT_KEYS.exitDone);
  kit.event("exit_offer_dismiss", "exit", { how });
  kit.close();
}
function onLeave(e: MouseEvent) {
  if (e.relatedTarget || e.clientY > 0) return;
  if (kitSession.get(KIT_KEYS.exitDone) || kitSession.get(KIT_KEYS.booked)) return;
  if (kit.state.value.dialog || window.scrollY < window.innerHeight) return;
  if (Date.now() - t0 < 20000 && !kit.state.value.picked) return;
  kitSession.set(KIT_KEYS.exitDone);
  kit.open("exit", "exit");
}
const pageUrl = () => location.href;
/** An email the reader sends to whoever decides: the card's figures and the page, as set. */
function emailIt() {
  const c = shownCard.value;
  const lines = [c.label, ...c.rows.map((r) => `${r.name}: ${r.value}`), c.note ?? ""].filter(
    Boolean,
  );
  const body = `${lines.join("\n")}\n\n${location.href}`;
  kit.event("exit_offer_email", "exit");
  location.href = `mailto:?subject=${encodeURIComponent(shown.value.title)}&body=${encodeURIComponent(body)}`;
}
function copyEvent() {
  kit.event("exit_offer_copy", "exit");
}
function onSignUp() {
  kitSession.set(KIT_KEYS.booked);
  kit.event("exit_offer_click", "exit");
}

onMounted(() => {
  if (!matchMedia("(pointer: fine) and (min-width: 1024px)").matches) return;
  for (const s of document.querySelectorAll<HTMLElement>("main section[data-fold]")) {
    const io = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) current = s.dataset.fold ?? "";
      },
      { threshold: 0.5 },
    );
    io.observe(s);
    ios.push(io);
  }
  tick = setInterval(() => {
    if (current && !document.hidden) dwell[current] = (dwell[current] ?? 0) + 1;
  }, 1000);
  document.addEventListener("mouseout", onLeave);
});
onBeforeUnmount(() => {
  ios.forEach((io) => io.disconnect());
  clearInterval(tick);
  document.removeEventListener("mouseout", onLeave);
});
</script>

<template>
  <dialog
    ref="dlg"
    class="mk-dlg exit-offer"
    aria-labelledby="mk-exit-title"
    @cancel.prevent="dismiss('escape')"
    @click="(e) => e.target === dlg && dismiss('backdrop')"
  >
    <div class="mk-dlg-in exit-in">
      <button type="button" class="mk-dlg-x" aria-label="Close" @click="dismiss('x')">
        <UIcon name="i-lucide-x" class="size-5" />
      </button>
      <div class="exit-main">
        <p class="exit-kicker">Before you go</p>
        <h2 id="mk-exit-title" class="mk-dlg-title">{{ shown.title }}</h2>
        <p class="mk-dlg-note">{{ shown.lead }}</p>
        <ul v-if="points.length" class="mk-ticks exit-ticks">
          <li v-for="p in points" :key="p">{{ p }}</li>
        </ul>
        <div class="mk-dlg-cta">
          <MkCtaButton place="exit" :label="label" :reason="reason" size="lg" @click="onSignUp" />
        </div>
      </div>
      <aside class="exit-card" aria-labelledby="mk-exit-card">
        <p id="mk-exit-card" class="mk-label">{{ shownCard.label }}</p>
        <dl class="exit-rows">
          <div v-for="r in shownCard.rows" :key="r.name" class="exit-row" :class="{ us: r.us }">
            <dt>{{ r.name }}</dt>
            <dd>{{ r.value }}</dd>
          </div>
        </dl>
        <p v-if="shownCard.note" class="exit-card-note">{{ shownCard.note }}</p>
        <div class="exit-share">
          <p class="exit-share-label">Send this to the person who decides</p>
          <div class="exit-share-row">
            <MkCopy :source="pageUrl" @copy="copyEvent">
              <template #default="{ copied, copy }">
                <button type="button" class="mk-dlg-copy" @click="copy">
                  <UIcon :name="copied ? 'i-lucide-check' : 'i-lucide-link'" class="size-4" />
                  {{ copied ? "Link copied." : "Copy the link" }}
                </button>
              </template>
            </MkCopy>
            <button type="button" class="mk-dlg-copy" @click="emailIt">
              <UIcon name="i-lucide-mail" class="size-4" />
              Email it
            </button>
          </div>
        </div>
      </aside>
    </div>
  </dialog>
</template>
