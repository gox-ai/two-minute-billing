<script setup lang="ts">
/**
 * Sub-processors: the companies that process customer data for Two Minute Billing Cloud. Every
 * row is checked against production configuration (2026-11-09): hosting, network, email, logs,
 * the assistant's model provider and the gateways that collect payment for our own plans.
 * Linked from /security, not from the menus. Update this page before a new one starts.
 */
import MkLink from "~/components/marketing/MkLink.vue";
import MkBreadcrumbs from "~/components/marketing/MkBreadcrumbs.vue";
import MkByline from "~/components/marketing/MkByline.vue";
import MkCta from "~/components/marketing/MkCta.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkKit from "~/components/marketing/MkKit.vue";

// The day this legal text last changed. Move it only when the text changes.
const UPDATED = "2026-12-12";

definePageMeta({ layout: "marketing", header: false, footer: false });

const freeBand = await useFreeBand();
const offers = await useCatalogOffers();
const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);
const points = [
  "Card numbers stay with your own payment gateway",
  "Every change in the audit log, with a name next to it",
  "Every feature is available in live mode, even when you pay nothing.",
];

interface Processor {
  company: string;
  service?: string;
  purpose: string;
  data: string;
  location: string;
}

const processors: Processor[] = [
  {
    company: "Hetzner Online GmbH",
    purpose: "Servers and the database that hold your account",
    data: "All account and billing data: customers, subscriptions, invoices, payments and team members",
    location: "Germany",
  },
  {
    company: "Cloudflare, Inc.",
    purpose: "Network protection and delivery, file storage, and bot checks at sign-up and sign-in",
    data: "All traffic passes through it, encrypted in transit. It stores the brand images you upload and archived usage events, and sees browser signals for the bot check",
    location: "Global network",
  },
  {
    company: "Amazon Web Services, Inc.",
    service: "Amazon SES",
    purpose: "Sending the emails your customers and your team receive",
    data: "Recipient addresses and the email content: invoices, receipts, payment reminders and sign-in links",
    location: "United States",
  },
  {
    company: "Google LLC",
    service: "Google Cloud Logging",
    purpose: "Application logs, to find and correct errors",
    data: "Technical request details, record IDs and error messages",
    location: "Google Cloud",
  },
  {
    company: "OpenAI, L.L.C.",
    purpose: "Billy, the in-app assistant, and the meaning-based part of help search",
    data: "Questions asked to Billy and the records it reads to answer them, and help-search text, including searches from AI apps you connect. Sent with storage turned off. Not used when you add your own AI key",
    location: "United States",
  },
  {
    company: "Stripe, Inc.",
    purpose: "Collecting payment for your Two Minute Billing plan",
    data: "Billing contact and the payment details you give at checkout",
    location: "United States",
  },
  {
    company: "Razorpay Software Private Limited",
    purpose: "Collecting payment for your Two Minute Billing plan",
    data: "Billing contact and the payment details you give at checkout",
    location: "India",
  },
  {
    company: "PayPal, Inc.",
    purpose: "Collecting payment for your Two Minute Billing plan",
    data: "Billing contact and the payment details you give at checkout",
    location: "United States",
  },
];

const yours = [
  "Your payment gateways, which charge your customers.",
  "Integrations you connect, such as HubSpot.",
  "Your own email server, if you send through SMTP.",
  "Your own AI provider, when you add your own key for Billy.",
  "Google sign-in, when a team member chooses to sign in with Google.",
];

useMarketingSeo({
  dateModified: UPDATED,
  title: "Sub-processors",
  offers,
  crumb: "Sub-processors",
  description:
    "The companies that process your data to run Two Minute Billing Cloud: what each one receives and where. Hosting, network, email, logs, AI and payments.",
  og: {
    headline: "Sub-processors",
    title: "Two Minute Billing sub-processors",
    description:
      "Who processes your data to run Two Minute Billing Cloud, what each receives, and where.",
  },
});
</script>

<template>
  <div>
    <MkFold
      name="hero"
      surface="plain"
      job="hook"
      still
      class="mk-hero cmp-hero border-b border-muted"
    >
      <UContainer>
        <MkBreadcrumbs />
        <MkByline class="mt-1" :date="UPDATED" />
        <div class="mx-auto mt-8 max-w-3xl text-center">
          <p class="mk-kicker mb-5">Trust</p>
          <h1 class="mk-h1 text-highlighted">Sub-processors</h1>
          <p class="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-pretty text-muted">
            The sub-processors page lists the companies that process your data on our behalf to run
            Two Minute Billing Cloud: hosting, network, email, logs, AI and payments. For each one,
            it shows what data it receives and where it is located. Self-hosted installations use
            none of them unless you set them up.
          </p>
          <div class="mt-8 flex flex-wrap items-center justify-center gap-3">
            <UButton to="/security" size="xl">Billing security</UButton>
          </div>
        </div>
      </UContainer>
    </MkFold>

    <MkFold name="list" surface="tint" job="show">
      <UContainer>
        <h2 class="mk-h2 text-highlighted">Companies that process your data</h2>
        <div class="mt-6 border-t border-default">
          <div
            class="hidden gap-6 border-b border-default px-6 py-3 lg:grid lg:grid-cols-[14rem_1fr_1.3fr_9rem]"
            aria-hidden="true"
          >
            <span class="mk-label">Company</span>
            <span class="mk-label">What we use it for</span>
            <span class="mk-label">Data it receives</span>
            <span class="mk-label">Location</span>
          </div>
          <ul class="divide-y divide-default">
            <li
              v-for="p in processors"
              :key="p.company"
              class="grid gap-2 px-5 py-5 text-sm sm:px-6 lg:grid-cols-[14rem_1fr_1.3fr_9rem] lg:gap-6"
            >
              <div>
                <p class="font-semibold text-highlighted">{{ p.company }}</p>
                <p v-if="p.service" class="text-muted">{{ p.service }}</p>
              </div>
              <p class="text-toned">
                <span class="mk-label block lg:sr-only">What we use it for</span>{{ p.purpose }}
              </p>
              <p class="text-toned">
                <span class="mk-label block lg:sr-only">Data it receives</span>{{ p.data }}
              </p>
              <p class="text-toned">
                <span class="mk-label block lg:sr-only">Location</span>{{ p.location }}
              </p>
            </li>
          </ul>
        </div>
      </UContainer>
    </MkFold>

    <MkFold name="notes" surface="geo-grid" job="reassure">
      <UContainer>
        <div class="grid max-w-[68ch] gap-10">
          <section>
            <h2 class="mk-h3 text-highlighted">Services you choose and connect</h2>
            <p class="mt-3 text-muted">
              The services listed here process data because you connect them, under your own
              agreement with each provider. They are not our sub-processors.
            </p>
            <ul class="mt-3 list-disc space-y-1.5 pl-5 text-toned">
              <li v-for="y in yours" :key="y">{{ y }}</li>
            </ul>
          </section>
          <section>
            <h2 class="mk-h3 text-highlighted">On our website</h2>
            <p class="mt-3 text-muted">
              twominutebilling.com uses Google Analytics to count visits, only with your consent
              where the law requires it. Cloudflare runs a bot check on the contact form, at sign-up
              and at sign-in, reading browser signals to stop automated abuse. Neither receives data
              from your account.
            </p>
          </section>
          <section>
            <h2 class="mk-h3 text-highlighted">Changes to this list</h2>
            <p class="mt-3 text-muted">
              We update this page before a new sub-processor starts processing your data. To get an
              email when it changes,
              <MkLink to="/contact">contact us</MkLink>.
            </p>
          </section>
        </div>
      </UContainer>
    </MkFold>

    <MkCta
      place="close"
      title="Questions about who handles your data?"
      accent="your data"
      description="Tell us what your team needs to check, and we walk you through each sub-processor, the data it receives and where it is stored."
      :secondary="{ label: 'Contact us', to: '/contact' }"
      shot="/product/invoice-detail-2026-11-11"
      data-fold="close"
      data-surface="plain"
      data-job="act"
    />
    <MkKit title="Start billing on your own gateway" :reason="reason" :points="points" />
  </div>
</template>
