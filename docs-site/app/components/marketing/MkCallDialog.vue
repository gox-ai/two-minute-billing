<script setup lang="ts">
/**
 * The call dialog every main action opens on a kit page: what the reader gets, then sign-up or a
 * question to our team. Any element with `data-cta` opens it (`data-cta-kind="ask"` opens the
 * question form of it). A click with Ctrl, Cmd or Shift, or a middle click, keeps the plain link.
 * Rendered on the server, so the dialog's words are in the page.
 */
const props = withDefaults(
  defineProps<{
    title: string;
    /** The page's reason line: what signing up costs and gives. */
    reason: string;
    points: string[];
    signUpLabel?: string;
    askTitle?: string;
    askLead?: string;
    askLabel?: string;
    contactPath?: string;
  }>(),
  {
    signUpLabel: "Create your free account",
    askTitle: "Do you have a question?",
    askLead: "Send it to our team. A person on our team reads every message and replies by email.",
    askLabel: "Send a question",
    contactPath: "/contact",
  },
);

const kit = useGrowthKit();
const { signUp } = useAppLinks();
const dlg = ref<HTMLDialogElement>();
const ask = computed(() => kit.state.value.dialog === "ask");
let opener: HTMLElement | null = null;

watch(
  () => kit.state.value.dialog,
  (d) => {
    const el = dlg.value;
    if (!el) return;
    if ((d === "book" || d === "ask") && !el.open) {
      el.showModal();
      kit.event("cta_dialog_open", kit.state.value.place, { kind: d });
    } else if (d !== "book" && d !== "ask" && el.open) {
      el.close();
      opener?.focus();
    }
  },
);

function onDocClick(e: MouseEvent) {
  const a = (e.target as Element).closest<HTMLElement>("[data-cta]");
  if (!a || a.closest("dialog")) return;
  kit.event("cta_click", a.dataset.cta ?? "");
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  opener = a;
  kit.open(a.dataset.ctaKind === "ask" ? "ask" : "book", a.dataset.cta ?? "");
}
function onCancel(e: Event) {
  e.preventDefault();
  kit.close();
}
function onBackdrop(e: MouseEvent) {
  if (e.target === dlg.value) kit.close();
}
function onSignUp() {
  kitSession.set(KIT_KEYS.booked);
  kit.event("cta_dialog_book", kit.state.value.place);
}
function onAsk() {
  kit.event("cta_dialog_message", kit.state.value.place);
}

// Capture phase: an internal link's router handler skips a click whose default is prevented.
onMounted(() => document.addEventListener("click", onDocClick, true));
onBeforeUnmount(() => document.removeEventListener("click", onDocClick, true));
</script>

<template>
  <dialog
    ref="dlg"
    class="mk-dlg call-dialog"
    aria-labelledby="mk-call-title"
    @cancel="onCancel"
    @click="onBackdrop"
  >
    <div class="mk-dlg-in">
      <button type="button" class="mk-dlg-x" aria-label="Close" @click="kit.close()">
        <UIcon name="i-lucide-x" class="size-5" />
      </button>
      <h2 id="mk-call-title" class="mk-dlg-title">{{ ask ? askTitle : title }}</h2>
      <p class="mk-dlg-note">{{ ask ? askLead : reason }}</p>
      <ul class="mk-ticks mk-dlg-ticks">
        <li v-for="p in points" :key="p">{{ p }}</li>
      </ul>
      <div class="mk-dlg-row">
        <template v-if="ask">
          <UButton :to="contactPath" size="lg" @click="onAsk">{{ askLabel }}</UButton>
          <UButton
            :to="signUp"
            size="lg"
            color="neutral"
            variant="outline"
            class="bg-default"
            @click="onSignUp"
            >{{ signUpLabel }}</UButton
          >
        </template>
        <template v-else>
          <UButton :to="signUp" size="lg" @click="onSignUp">{{ signUpLabel }}</UButton>
          <UButton
            :to="contactPath"
            size="lg"
            color="neutral"
            variant="outline"
            class="bg-default"
            @click="onAsk"
            >{{ askLabel }}</UButton
          >
        </template>
      </div>
    </div>
  </dialog>
</template>
