<script setup lang="ts">
/**
 * Product: dunning and failed-payment recovery: prevention, decline handling, retries, the
 * queue, your rules and the dunning emails. Brief: tmbilling-growth deliverables/product-recovery
 * (approved J0360). No outcome promise: the page says what the product does.
 */
import MkCta from "~/components/marketing/MkCta.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkIllustration from "~/components/marketing/MkIllustration.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkProductDeclines from "~/components/marketing/MkProductDeclines.vue";
import MkProductHero from "~/components/marketing/MkProductHero.vue";
import MkProductMove from "~/components/marketing/MkProductMove.vue";
import MkProductPoints from "~/components/marketing/MkProductPoints.vue";
import MkProductRow from "~/components/marketing/MkProductRow.vue";
import MkProductShelf from "~/components/marketing/MkProductShelf.vue";
import MkProductWhy from "~/components/marketing/MkProductWhy.vue";
import MkProse from "~/components/marketing/MkProse.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

const freeBand = await useFreeBand();
const offers = await useCatalogOffers();
const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);

const before = [
  {
    icon: "i-lucide-layers",
    title: "Backup cards",
    body: "Every saved card that is not the default is a backup, unless you or the customer take it out of collection.",
  },
  {
    icon: "i-lucide-calendar-x",
    title: "Card-expiry emails",
    body: "Customers hear before a card lapses. Only cards that pay a live subscription get the email.",
  },
  {
    icon: "i-lucide-zap",
    title: "Charge when a card is added",
    body: "Saving a working card pays what is owed at once, not at the next retry.",
  },
];

const why = [
  {
    term: "Backup cards in the same attempt",
    body: "The default card, then up to two backup cards, before any retry has to wait.",
  },
  {
    term: "Pay from the email",
    body: "Each dunning email has a button to pay the invoice or change the payment details.",
  },
  {
    term: "A stolen card is never retried",
    body: "A decline that must never be retried, such as a card reported lost or stolen, stops at once.",
  },
];

const queue = [
  {
    icon: "i-lucide-refresh-cw",
    title: "Retry now",
    body: "When the customer says the card works again, without waiting for the schedule.",
  },
  {
    icon: "i-lucide-pause",
    title: "Pause",
    body: "While they sort it out with their bank. The invoice stays owed.",
  },
  { icon: "i-lucide-square", title: "Stop", body: "End the chase for this invoice." },
  {
    icon: "i-lucide-ban",
    title: "Write off",
    body: "Record it as bad debt when you have given up.",
  },
];

const rules = [
  {
    title: "The retry schedule",
    body: "The retry days and the dunning period, per business. The default is 1, 3, 5 and 7 days.",
  },
  {
    title: "Decline handling",
    body: "Fixed, the default, or Smart, which acts on the reason the bank gave.",
  },
  {
    title: "The invoice at the end",
    body: "Leave it owed, void it, or write it off as bad debt with the reason kept.",
  },
  {
    title: "The subscription at the end",
    body: "Cancel it, or keep it running while you sort it out with the customer.",
  },
  { title: "The email wording", body: "Edit each reminder, and send it from your own domain." },
  {
    title: "Customer policies",
    body: "A dunning policy gives some customers their own rules, such as a longer schedule.",
  },
];

const faq = [
  {
    label: "What is dunning?",
    content:
      "Dunning is the process of collecting a payment that failed: retrying the charge, reminding the customer, and deciding what happens when the retries run out. Our guide to dunning explains it from the start.",
    link: { text: "guide to dunning", to: "/blog/what-is-dunning" },
  },
  {
    label: "Does it work with Stripe?",
    content:
      "Yes. Connect your own Stripe account, or another of the supported gateways. Every retry is a real charge on that account, and the money lands there.",
  },
  {
    label: "Does a failed payment cut off access?",
    content:
      "Only if you set it to. The invoice and the subscription are decided separately: you can write off the invoice and keep the customer, or keep chasing the invoice while access continues.",
  },
  {
    label: "Will payment retries annoy my customers' banks?",
    content:
      "Card-network retry rules are always followed. A card the network says not to retry is never charged again until it is replaced, and a card declined many times recently waits before its next attempt.",
  },
  {
    label: "Can I change the retry schedule?",
    content:
      "Yes. Set the retry days, the decline handling, the emails and the final outcome per business, under Settings → Dunning, and give some customers their own policy.",
  },
];

useMarketingSeo({
  title: "Dunning software for failed payments",
  crumb: "Recovery",
  parents: [{ name: "Product", path: "/product" }],
  description:
    "Dunning software for failed subscription payments: backup cards in one attempt, retries by decline reason, card-expiry emails and a pay button by email.",
  og: {
    headline: "Dunning and recovery",
    title: "Dunning software that retries failed payments by decline reason",
    description: "Backup cards, retries by decline reason and dunning emails.",
  },
  faq,
  offers,
});

const points = [
  "Every feature is available in live mode, even when you pay nothing.",
  "Your own payment gateway account, so the money goes straight to you",
  "Your monthly price varies by billing range. We never take a share of revenue.",
];
const topics = {
  why: "what happens when a payment fails",
  prevention: "preventing failed payments",
  retries: "retries by decline reason",
  timeline: "one failed renewal",
  queue: "the retry queue",
  rules: "your dunning rules",
  emails: "the dunning emails",
  faq: "the dunning questions",
};
</script>

<template>
  <div>
    <!-- 1. Hero -->
    <MkProductHero
      h1="Dunning software that retries failed subscription payments by decline reason"
      lede="Two Minute Billing is dunning software for subscription payments. When a renewal fails, it tries the customer's backup cards in the same attempt, retries by the reason the bank gave, and emails the customer a button to pay or change their card. You set every schedule, email and final outcome in [the dunning settings](/help/guides/recover-failed-payments)."
      :reason="reason"
    >
      <template #proof>
        <ol class="rec-path" aria-label="When a renewal fails">
          <li><span>1</span>Backup cards</li>
          <li><span>2</span>Retry by reason</li>
          <li><span>3</span>Pay from the email</li>
        </ol>
      </template>
      <MkIllustration
        name="IllRecoveryHero"
        :width="600"
        :height="460"
        alt="Example: a renewal charge and a backup card fail, the customer pays from the emailed link, and the invoice is recovered."
        eager
      />
    </MkProductHero>

    <!-- 2. Why it matters -->
    <MkProductWhy
      title="Recover failed payments with backup cards, retries and a pay button"
      text="A customer whose card fails did not decide to leave. Each recovered invoice keeps that subscriber and every renewal after it. The full story of [what dunning is](/blog/what-is-dunning) is on our blog."
      :items="why"
    />

    <!-- 3. Prevention -->
    <MkProductRow
      :shot="{
        src: '/product/fragments/customer-portal-2026-10-27',
        alt: 'The customer portal: the primary payment method, the next payment, and the invoices to pay or download',
        width: 2400,
        height: 1140,
        scale: 1.5,
      }"
      name="prevention"
      surface="plain"
      job="show"
      kicker="Prevention"
      title="Prevent failed payments with backup cards and card-expiry emails"
      text="A retry is the second-best outcome. These keep the first charge from failing at all, and customers can add a backup card themselves in [the customer portal](/product/checkout-portal)."
    >
      <MkProductPoints :items="before" one />
    </MkProductRow>

    <!-- 4. Smart retries: the page's own tool -->
    <MkFold id="retries" name="retries" surface="tint" job="answer">
      <UContainer class="rec-split">
        <div>
          <p class="mk-kicker mb-3">Smart retries</p>
          <h2 class="mk-h2 text-highlighted">Decline handling by the reason the bank gave</h2>
          <p class="rec-p">
            <MkProse
              text="Not every decline deserves a retry. Turn on Smart decline handling and each failure is read for its reason: temporary problems are retried, problems only the customer can fix pause the invoice, and declines that must never be retried stop at once. Select a reason to see what happens. Each step is in the [recovery guide](/help/guides/recover-failed-payments#set-the-retry-schedule)."
            />
          </p>
          <p class="rec-p">
            Adaptive timing is part of Smart mode and off until you turn it on. It follows common
            practice rather than a guarantee, so compare your recovery rate before and after.
          </p>
        </div>
        <MkProductDeclines />
      </UContainer>
    </MkFold>

    <!-- 5. The timeline -->
    <MkFold id="timeline" name="timeline" surface="plain" job="show">
      <UContainer>
        <div class="rec-head">
          <p class="mk-kicker">How it works</p>
          <h2 class="mk-h2 text-highlighted">One failed renewal on a retry schedule</h2>
          <p>
            <MkProse
              text="An example on a default schedule. Every day, email and final outcome is yours to change, and a customer who saves a working card pays at once. The [failed payments recipe](/help/developers/recipes/failed-payments) runs the same schedule through the API."
            />
          </p>
        </div>
        <MkIllustration
          name="IllRecoveryTimeline"
          :phone="{ width: 390, height: 535 }"
          :width="1040"
          :height="420"
          alt="Example: a retry schedule from the due date to day 7, with the payment recovered on day 3."
        />
      </UContainer>
    </MkFold>

    <!-- 6. The retry queue -->
    <MkProductRow
      :shot="{
        src: '/product/fragments/retries-2026-10-27',
        alt: 'The Retries list: each unpaid invoice with its amount, attempts, soft or hard failure, decline reason and card',
        width: 3386,
        height: 1242,
        crop: [0, 0, 2300, 1242],
        scale: 1.35,
      }"
      name="queue"
      surface="tint"
      job="show"
      flip
      kicker="The retry queue"
      title="Retry, pause, stop or write off each invoice in the retry queue"
      text="Retries lists every invoice being chased, with the attempts, the decline reason and the card. The count next to it is your backlog, and repeat orders work the same way in [ecommerce billing](/solutions/ecommerce)."
    >
      <MkProductPoints :items="queue" />
    </MkProductRow>

    <!-- 7. Your rules -->
    <MkProductRow
      :shot="{
        src: '/product/dunning-settings-2026-11-11',
        alt: 'Dunning settings: smart or fixed decline handling, the retry schedule and the outcome for invoice and subscription',
        scale: 1.45,
      }"
      name="rules"
      surface="plain"
      job="show"
      kicker="Your rules"
      title="Set the retry schedule, the emails and what happens when dunning ends"
      text="When the retries run out, the invoice and the subscription each get the outcome you set. Some customers can follow their own dunning policy, such as enterprise accounts that pay by bank transfer on [invoices with net terms](/product/invoicing)."
    >
      <MkProductPoints :items="rules" as="terms" />
    </MkProductRow>

    <!-- 8. Dunning emails -->
    <MkFold id="emails" name="emails" surface="geo-grid" job="answer">
      <UContainer class="rec-split">
        <div>
          <p class="mk-kicker mb-3">Dunning emails</p>
          <h2 class="mk-h2 text-highlighted">What your customer reads when a payment fails</h2>
          <p class="rec-p">
            <MkProse
              text="The failed-payment email names the amount and the reason in plain words, and its button opens a page to pay now or change the payment details. Edit the wording and send from your own domain under [emails and branding](/help/guides/emails-and-branding)."
            />
          </p>
        </div>
        <figure class="rec-mail">
          <figcaption class="mk-label">The built-in failed-payment email</figcaption>
          <p class="rec-mail-subject">
            Your [amount] payment to [business name] was not successful
          </p>
          <div class="rec-mail-body">
            <p>Hi [customer name],</p>
            <p>
              We tried to collect [amount], but the payment was not successful. Reason: [decline
              reason]
            </p>
            <p>To keep your subscription active, pay this amount as soon as possible.</p>
            <p>Use the button below to pay now or to change your payment details.</p>
            <span class="rec-mail-btn" aria-hidden="true">Pay now</span>
          </div>
          <p class="rec-mail-note">
            When a retry is planned, the email shows its date. When the same card would fail again,
            a second email says so: no retry follows, and it gives the date to add a new payment
            method by.
          </p>
        </figure>
      </UContainer>
    </MkFold>

    <!-- 9. Moving over -->
    <MkProductMove
      what="your customers, their saved cards and their open invoices"
      lead="Bring the invoices that are still owed with their customers, so dunning picks them up on your schedule from the first day."
    />

    <!-- 10. FAQ -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="Dunning and payment recovery questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 11. Close -->
    <MkCta
      place="close"
      title="Put your failed payments on a schedule"
      accent="schedule"
      description="Connect your gateway and set your retry days, emails and final outcome once. Every failed renewal after that follows them."
      shot="/product/retries-2026-11-11"
      data-fold="close"
      data-surface="tint"
      data-job="act"
    />

    <MkProductShelf />

    <MkKit
      title="Start billing on your own gateway"
      :reason="reason"
      :points="points"
      :topics="topics"
    />
  </div>
</template>

<style scoped>
.rec-path {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.25rem;
  margin-top: 1.5rem;
}
.rec-path li {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9375rem;
  font-weight: 500;
  color: var(--ui-text-toned);
}
.rec-path span {
  display: grid;
  place-items: center;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 999px;
  background: var(--mk-plain-soft);
  box-shadow: inset 0 0 0 1px var(--mk-plain-line);
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--mk-plain);
}
.rec-head {
  display: grid;
  gap: 0.75rem;
  max-width: 48rem;
  margin-bottom: 2.5rem;
}
.rec-head > p:not(.mk-kicker),
.rec-p {
  font-size: 1.0625rem;
  line-height: 1.65;
  color: var(--ui-text-muted);
}
.rec-p {
  margin-top: 1rem;
}
.rec-split {
  display: grid;
  gap: 2.5rem;
}
@media (min-width: 1024px) {
  .rec-split {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 4rem;
    align-items: center;
  }
}
.rec-mail {
  display: grid;
  gap: 0.75rem;
  padding: 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: var(--mk-shadow);
}
.rec-mail-subject {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.rec-mail-body {
  display: grid;
  gap: 0.625rem;
  padding-top: 0.875rem;
  border-top: 1px solid var(--ui-border);
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-toned);
}
.rec-mail-note {
  padding-top: 0.75rem;
  border-top: 1px solid var(--ui-border-muted);
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--ui-text-muted);
}
.rec-mail-btn {
  width: fit-content;
  margin-top: 0.25rem;
  padding: 0.5rem 1rem;
  border-radius: 0.5rem;
  background: var(--mk-plain-soft);
  box-shadow: inset 0 0 0 1px var(--mk-plain-line);
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--mk-plain-text);
}
</style>
