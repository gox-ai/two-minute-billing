<script setup lang="ts">
/** Contact: Enterprise, self-hosted support and anything else. Posts to /api/contact. */
import MkLink from "~/components/marketing/MkLink.vue";
import MkLinkCard from "~/components/marketing/MkLinkCard.vue";
import MkBreadcrumbs from "~/components/marketing/MkBreadcrumbs.vue";
import MkByline from "~/components/marketing/MkByline.vue";
import MkCta from "~/components/marketing/MkCta.vue";
import MkCopy from "~/components/marketing/MkCopy.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkExitOffer from "~/components/marketing/MkExitOffer.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

const route = useRoute();
const siteKey = useRuntimeConfig().public.turnstileSiteKey;
if (siteKey) {
  useHead({
    script: [
      { src: "https://challenges.cloudflare.com/turnstile/v0/api.js", async: true, defer: true },
    ],
  });
}

const freeBand = await useFreeBand("plans-visitor");
const offers = await useCatalogOffers();
const steps = await useStepPrices("plans-visitor");

const topics = ["Cloud plans", "Enterprise", "Self-hosted support", DEMO_TOPIC, "Something else"];
const isDemo = computed(() => state.topic === DEMO_TOPIC);
const state = reactive({
  name: "",
  email: "",
  company: "",
  topic: topics.includes(String(route.query.topic)) ? String(route.query.topic) : "Enterprise",
  message: "",
});
const status = ref<"idle" | "sending" | "sent">("idle");
const error = ref("");

async function submit(e: Event) {
  error.value = "";
  status.value = "sending";
  const token = new FormData(e.target as HTMLFormElement).get("cf-turnstile-response");
  try {
    await $fetch("/api/contact", {
      method: "POST",
      body: { ...state, turnstile_token: token ?? undefined },
      timeout: 30_000,
    });
    status.value = "sent";
    track("generate_lead", { form: "contact", topic: state.topic });
  } catch (err) {
    error.value =
      (err as { statusMessage?: string; data?: { statusMessage?: string } }).data?.statusMessage ??
      "We could not send your message. Try again.";
    status.value = "idle";
    // A Turnstile token works once: get a fresh one for the retry.
    (window as { turnstile?: { reset: () => void } }).turnstile?.reset();
  }
}

const reasons = computed(() => [
  {
    icon: "i-lucide-building-2",
    title: "Enterprise volume",
    body: `Over ${steps.value.topBand} a month? Still ${steps.value.top} a month. Ask about an agreement and terms.`,
    to: "/pricing",
  },
  {
    icon: "i-lucide-server",
    title: "Self-hosted support",
    body: "Help with installation and upgrades of the open-source engine.",
    to: "/open-source",
  },
  {
    icon: "i-lucide-shield-check",
    title: "A security review",
    body: "The card flow, PCI DSS scope, roles and the audit log.",
    to: "/security",
  },
]);

const next = [
  {
    title: "1. You send the form",
    body: "Your message goes to our team. A person reads it.",
  },
  {
    title: "2. We reply by email",
    body: "A person on our team replies within 1 working day, to the address you gave in the form.",
  },
  {
    title: "3. We plan the next step",
    body: "For Enterprise volume, an agreement or a demo, we agree a time to talk. For a support question, we answer in the same thread.",
  },
];

const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);
const kitTopics = {
  next: "what happens after you send",
  ways: "other ways to reach us",
  faq: "the questions before you write",
};

const faq = computed(() => [
  {
    label: "Can I try it before I talk to sales?",
    content: `Yes. Sign up with every feature. Free while you bill less than ${freeBand.value} a month. Then a fixed monthly fee.`,
  },
  {
    label: "What should I put in my message?",
    content: "How much you bill each month, in which currencies, and on which payment gateway.",
  },
  {
    label: "Do you support self-hosted installs?",
    content: "Yes. Select Self-hosted support in the form and tell us about your setup.",
  },
]);

useMarketingSeo({
  title: "Contact sales and support",
  crumb: "Contact",
  description:
    "Talk to the Two Minute Billing team about Enterprise volume, an agreement, self-hosted support or a security review. A person on our team reads every message.",
  og: STATIC_OG["/contact"]!,
  faq: faq.value,
  offers,
});
</script>

<template>
  <div>
    <!-- 1. The answer and the form -->
    <MkFold name="hero" surface="geo-grid" job="hook" still class="mk-hero py-6! lg:py-10!">
      <UContainer class="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-14">
        <div>
          <MkBreadcrumbs />
          <MkByline class="mt-3" />
          <h1 class="mk-h1 mt-4 text-highlighted">
            {{ isDemo ? "Book a demo" : "Talk to the Two Minute Billing team" }}
          </h1>
          <p v-if="isDemo" class="mt-5 max-w-xl text-lg text-muted">
            Book a demo of Two Minute Billing and tell us how you bill today. A person on our team
            replies by email within 1 working day to set a time for your demo. Share your monthly
            billing volume, your currencies and your payment gateway, so the demo uses your own
            case.
          </p>
          <p v-else class="mt-5 max-w-xl text-lg text-muted">
            Two Minute Billing is billing software for subscription businesses. Contact us about
            Enterprise volume, an agreement, support for a self-hosted install or a security review.
            A person on our team reads every message. Tell us how much you bill each month, in which
            currencies and on which payment gateway.
          </p>
          <div class="mt-8 space-y-3">
            <NuxtLink
              v-for="r in reasons"
              :key="r.to"
              :to="r.to"
              class="mk-card flex-row! gap-3 p-4"
            >
              <UIcon :name="r.icon" class="mt-0.5 size-5 shrink-0 text-(--mk-plain)" />
              <span>
                <span class="block font-semibold text-highlighted">{{ r.title }}</span>
                <span class="block text-muted">{{ r.body }}</span>
              </span>
            </NuxtLink>
          </div>
        </div>

        <div id="contact-form" class="scroll-mt-24">
          <UCard v-if="status === 'sent'">
            <div class="flex items-start gap-3">
              <UIcon name="i-lucide-check-circle" class="mt-0.5 size-5 text-success" />
              <div>
                <h2 class="font-medium text-highlighted">Message sent</h2>
                <p class="mt-1 text-sm text-muted">We reply to {{ state.email }}.</p>
              </div>
            </div>
          </UCard>

          <form
            v-else
            class="mk-surface grid gap-5 p-6 sm:p-8"
            data-skald="contact"
            @submit.prevent="submit"
          >
            <div class="grid gap-5 sm:grid-cols-2">
              <UFormField label="Your name" required>
                <UInput
                  v-model="state.name"
                  autocomplete="name"
                  maxlength="200"
                  required
                  class="w-full"
                />
              </UFormField>
              <UFormField label="Work email" required>
                <UInput
                  v-model="state.email"
                  type="email"
                  autocomplete="email"
                  maxlength="254"
                  required
                  class="w-full"
                />
              </UFormField>
              <UFormField label="Company">
                <UInput
                  v-model="state.company"
                  autocomplete="organization"
                  maxlength="200"
                  class="w-full"
                />
              </UFormField>
              <UFormField label="What is it about?" required>
                <USelect v-model="state.topic" :items="topics" class="w-full" />
              </UFormField>
            </div>
            <UFormField
              label="Message"
              required
              help="Tell us how much you bill each month and what you need."
            >
              <UTextarea
                v-model="state.message"
                :rows="6"
                maxlength="5000"
                required
                class="w-full"
              />
            </UFormField>
            <div v-if="siteKey" class="cf-turnstile" :data-sitekey="siteKey" />
            <UAlert
              v-if="error"
              color="error"
              variant="subtle"
              :title="error"
              icon="i-lucide-circle-alert"
            />
            <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
              <UButton type="submit" size="lg" :loading="status === 'sending'"
                >Send message</UButton
              >
              <p class="text-sm text-muted">
                A person on our team replies by email within 1 working day.
              </p>
            </div>
          </form>
        </div>
      </UContainer>
    </MkFold>

    <!-- 2. What happens after you send -->
    <MkFold name="next" surface="tint" job="show">
      <UContainer>
        <h2 class="text-2xl font-semibold text-highlighted">What happens after you send</h2>
        <p class="mt-3 max-w-2xl text-muted">
          Every message from this form reaches the Two Minute Billing team. We reply by email, so
          check that the address in the form is one you read. Include enough detail in the first
          message, and we can answer it without a second round of questions.
        </p>
        <ol class="mt-8 grid gap-4 md:grid-cols-3">
          <li v-for="n in next" :key="n.title" class="mk-card p-5">
            <h3 class="font-semibold text-highlighted">{{ n.title }}</h3>
            <p class="mt-2 text-muted">{{ n.body }}</p>
          </li>
        </ol>
        <div class="mt-8 grid gap-6 text-muted md:grid-cols-2">
          <div>
            <h3 class="font-semibold text-highlighted">For a sales or support question</h3>
            <p class="mt-2">
              Share your monthly billing volume, your currencies and your payment gateway. For a
              <MkLink to="/open-source">self-hosted install</MkLink>, add your setup and the version
              you run.
            </p>
          </div>
          <div>
            <h3 class="font-semibold text-highlighted">For a security report</h3>
            <p class="mt-2">
              Email {{ SECURITY_EMAIL }} privately, and never open a public issue. Describe what you
              saw and the steps that show it, so we can repeat it.
            </p>
          </div>
        </div>
      </UContainer>
    </MkFold>

    <!-- 3. Other ways to reach us -->
    <MkFold name="ways" surface="plain" job="reassure">
      <UContainer class="grid gap-8 text-sm md:grid-cols-3">
        <div>
          <h2 class="font-medium text-highlighted">Prefer email?</h2>
          <p class="mt-1">
            <MkCopy kind="email" :value="SUPPORT_EMAIL" />
          </p>
        </div>
        <div>
          <h2 class="font-medium text-highlighted">Want to try it first?</h2>
          <p class="mt-1 text-muted">
            Every feature. Free while you bill less than {{ freeBand }} a month. Then a fixed
            monthly fee.
          </p>
          <UButton
            :to="useAppLinks().signUp"
            variant="link"
            data-skald-cta="contact_signup"
            class="px-0"
            trailing-icon="i-lucide-arrow-right"
          >
            Start for free
          </UButton>
        </div>
        <div>
          <h2 class="font-medium text-highlighted">Looking for answers?</h2>
          <p class="mt-1 text-muted">Guides for running billing, and the full API reference.</p>
          <UButton to="/help" variant="link" class="px-0" trailing-icon="i-lucide-arrow-right"
            >Read the docs</UButton
          >
        </div>
      </UContainer>
    </MkFold>

    <!-- 4. FAQ -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="Before you write"
      ask-to="#contact-form"
      data-fold="faq"
      data-surface="tint"
      data-job="answer"
    />

    <MkCta
      place="close"
      title="Try it before you write"
      accent="Try it"
      :description="`Every feature is available in live mode, even when you pay nothing.. Free while you bill less than ${freeBand} a month, then a fixed monthly fee.`"
      :secondary="{ label: 'Read the docs', to: '/help' }"
      shot="/product/invoice-detail-2026-11-11"
      data-fold="close"
      data-surface="plain"
      data-job="act"
    />

    <MkLinkCard />
    <MkExitOffer
      title="Every feature, free to start"
      topic-title="Bill on your own gateway"
      :reason="reason"
      :topics="kitTopics"
      label="Start for free"
    />
  </div>
</template>
