<script setup lang="ts">
/**
 * Product: recurring payments on your own gateway accounts, routing, ACH, reconciliation.
 * Brief: tmbilling-growth deliverables/product-payments (approved J0360). Backup cards and
 * charge-on-card-add are told in full on /product/recovery; this page links there.
 */
import gatewayData from "../../../data/gateways.json";
import MkCta from "~/components/marketing/MkCta.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkIllustration from "~/components/marketing/MkIllustration.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkProductGateways from "~/components/marketing/MkProductGateways.vue";
import MkProductHero from "~/components/marketing/MkProductHero.vue";
import MkProductMove from "~/components/marketing/MkProductMove.vue";
import MkProductPoints from "~/components/marketing/MkProductPoints.vue";
import MkProductRow from "~/components/marketing/MkProductRow.vue";
import MkProductShelf from "~/components/marketing/MkProductShelf.vue";
import MkProductTrust from "~/components/marketing/MkProductTrust.vue";
import MkProductWhy from "~/components/marketing/MkProductWhy.vue";
import MkProse from "~/components/marketing/MkProse.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

const freeBand = await useFreeBand();
const offers = await useCatalogOffers();
const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);
const count = gatewayData.gateways.length;

const records = [
  {
    title: "Late settlements",
    body: "A payment the gateway confirms hours later is marked paid when the confirmation arrives.",
  },
  {
    title: "Reversals",
    body: "A payment that reverses reopens its invoice and puts it back in the retry queue.",
  },
  {
    title: "Refunds",
    body: "Refund to the original payment method from a credit note, with the reason recorded.",
  },
  {
    title: "Disputes",
    body: "Each chargeback shows the payment, the amount, the bank's reason and its stage.",
  },
];

const yours = [
  {
    title: "Your gateway's rates",
    body: "You keep your gateway pricing and your relationship with the card networks.",
  },
  {
    title: "Your payouts",
    body: "Money pays out to your bank on your gateway's schedule, never through us.",
  },
];

const routing = [
  {
    icon: "i-lucide-route",
    title: "Routed by currency and method",
    body: "Each account lists the currencies and payment methods it handles. There is no silent fallback.",
  },
  {
    icon: "i-lucide-key-square",
    title: "Live keys for live businesses",
    body: "A test business takes test credentials and a live one live credentials. A mismatch is refused.",
  },
  {
    icon: "i-lucide-lock",
    title: "Keys kept encrypted",
    body: "Gateway credentials are encrypted at rest and never returned through the API.",
  },
  {
    icon: "i-lucide-credit-card",
    title: "Cards, wallets and mandates",
    body: "Saved cards, PayPal billing agreements, bank debit mandates, and e-mandates for recurring INR.",
  },
];

const log = [
  {
    icon: "i-lucide-clock-check",
    text: "Payment confirmed 3 hours later",
    result: "Invoice paid",
    tone: "ok",
  },
  {
    icon: "i-lucide-undo-2",
    text: "Payment reversed by the bank",
    result: "Invoice reopened",
    tone: "bad",
  },
  {
    icon: "i-lucide-hand-coins",
    text: "Refund from a credit note",
    result: "Refunded",
    tone: "ok",
  },
  {
    icon: "i-lucide-gavel",
    text: "Dispute opened · fraudulent",
    result: "Needs response",
    tone: "bad",
  },
];

const why = [
  {
    term: "Your rates and your payouts",
    body: "We take no share of what you collect. Your gateway charges its own fees, as it does today.",
  },
  {
    term: `${count} gateways to select from`,
    body: "Several gateways side by side, each charging the currencies you route to it.",
  },
  {
    term: "Up to three cards in one attempt",
    body: "The default card, then up to two backup cards, before a failed charge waits for a retry.",
  },
];

const faq = [
  {
    label: "Are you a payment gateway?",
    content:
      "No. Two Minute Billing is billing software. It tells your own gateway account when to charge, how much and which saved payment method to use. The gateway moves the money.",
  },
  {
    label: "Do you hold my money?",
    content:
      "No. Payments go straight from your customer to your own gateway account and pay out to your bank on your gateway's schedule.",
  },
  {
    label: "Do you charge a fee per transaction?",
    content:
      "No. You pay a fixed monthly fee for Cloud. Your gateway charges its own fees, as it does today.",
  },
  {
    label: "Which gateways support ACH bank debit?",
    content:
      "Stripe, Authorize.net (eCheck) and GoCardless take ACH debits for renewals. Square takes ACH only to pay an invoice now. The table of payment methods on this page has each gateway.",
  },
  {
    label: "Can I use two payment gateways in the same business?",
    content:
      "Yes. Connect both, for example Stripe and PayPal, and list the currencies and payment methods each one handles. Each charge goes to the account that handles it, with no setting for the customer to select.",
  },
  {
    label: "What if a customer pays in a currency no gateway handles?",
    content:
      "The charge is refused at the point of attempt. It is never sent through whichever account happens to be set up, so you never find a surprise in a reconciliation weeks later.",
  },
  {
    label: "Where are my gateway keys kept?",
    content:
      "Encrypted at rest. The API accepts them but never returns them, and they are used only to charge, refund and save payment methods for you.",
    link: { text: "save payment methods", to: "/help/guides/payment-methods" },
  },
];

useMarketingSeo({
  title: "Recurring payment gateway routing",
  crumb: "Payments",
  parents: [{ name: "Product", path: "/product" }],
  description:
    "Recurring payment processing through your own payment gateway accounts: routed by currency, with ACH bank debit, matching records and no revenue share.",
  og: {
    headline: "Recurring payments",
    title: "Recurring payments through the gateways you already own",
    description: "Your own gateway accounts, routed by currency.",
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
  why: "your rates and payouts",
  own: "your own gateway",
  gateways: "the supported gateways",
  routing: "payment routing",
  ach: "ACH bank debit",
  records: "refunds, disputes and reversals",
  moving: "keeping your gateway when you move",
  faq: "the payments questions",
};
</script>

<template>
  <div>
    <!-- 1. Hero -->
    <MkProductHero
      h1="Recurring payments through the gateway accounts you already own"
      lede="Two Minute Billing processes recurring payments through your own payment gateway accounts, several of them in one business. Money goes straight to your account at your rates, with no share of your revenue to us. We decide when to charge and which card to use, and [what happens when a charge fails](/product/recovery)."
      :reason="reason"
    >
      <template #proof>
        <p class="pay-honest">
          <UIcon name="i-lucide-info" class="mt-0.5 size-4.5 shrink-0" />
          <span>We are not a payment gateway, and we never hold your funds.</span>
        </p>
      </template>
      <MkIllustration
        name="IllPaymentsHero"
        :width="600"
        :height="460"
        alt="Example: a renewal charge lands in the business's own gateway account, each currency routed to its gateway."
        eager
      />
    </MkProductHero>

    <!-- 2. Why it matters -->
    <MkProductWhy
      title="Keep your gateway rates and your payouts"
      text="Billing that takes a percentage grows its fee every time you grow. Here the money moves between your customer, your gateway and your bank, and nowhere else. We charge a [fixed monthly fee](/pricing) instead."
      :items="why"
    />

    <!-- 3. Bring your own gateway -->
    <MkProductRow
      name="own"
      surface="plain"
      job="reassure"
      kicker="Bring your own gateway"
      title="Recurring payments go straight to your own payment gateway account"
      text="We send your gateway the instructions, and the money never passes through us. Each gateway has [a setup guide](/help/guides/connect-a-payment-gateway) for its keys and webhooks."
    >
      <MkProductPoints :items="yours" as="terms" one />
      <template #visual>
        <MkIllustration
          name="IllMoneyFlow"
          :width="600"
          :height="420"
          alt="Example: a card payment goes from your customer through your own gateway to your bank, never through us."
        />
      </template>
    </MkProductRow>

    <!-- 4. Supported gateways: the page's own tool -->
    <MkFold id="gateways" name="gateways" surface="tint" job="compare">
      <UContainer>
        <div class="pay-head">
          <p class="mk-kicker">Supported gateways</p>
          <h2 class="mk-h2 text-highlighted">{{ count }} payment gateways, on your own accounts</h2>
          <p>
            <MkProse
              text="The payment methods each gateway gives your customers, and the wallets they can use to pay an invoice now. Filter by what your customers pay with; the [gateway integrations](/integrations) page has each one's setup."
            />
          </p>
        </div>
        <MkProductGateways />
      </UContainer>
    </MkFold>

    <!-- 5. Routing -->
    <MkProductRow
      :shot="{
        src: '/product/gateways-2026-10-27',
        alt: 'The payment gateways list: each connected account with its mode, its currencies and its status',
        scale: 1.45,
      }"
      name="routing"
      surface="plain"
      job="show"
      flip
      kicker="Payment routing"
      title="Route each payment to a gateway account by currency and payment method"
      text="Run Stripe for cards and PayPal for PayPal buyers, or a local gateway for one currency. The account is selected from the currency and the payment method, so customers never need to know. Recurring rupees run on [e-mandates in India](/solutions/india)."
    >
      <MkProductPoints :items="routing" />
    </MkProductRow>

    <!-- 6. ACH bank debit -->
    <MkFold id="ach" name="ach" surface="geo-grid" job="answer">
      <UContainer>
        <div class="pay-head">
          <p class="mk-kicker">ACH and bank debit</p>
          <h2 class="mk-h2 text-highlighted">ACH bank debit for US customers</h2>
          <p>
            <MkProse
              text="A customer who pays by bank account gives an ACH debit authorization once, when they save the account, and each renewal debits it. The [payment methods guide](/help/guides/payment-methods) shows who shows the authorization on each gateway."
            />
          </p>
        </div>
        <ol class="pay-ach">
          <li>
            <b>The customer authorizes once</b>
            <span
              >On Authorize.net we show the authorization; on Stripe, Square and GoCardless the
              gateway's own form shows it.</span
            >
          </li>
          <li>
            <b>Each renewal debits the account</b>
            <span
              >On or after the invoice date. A debit that differs from the last one is announced at
              least 10 days before.</span
            >
          </li>
          <li>
            <b>The debit stays pending for some days</b>
            <span
              >The invoice shows the payment as processing until the bank collects, and we check
              with the gateway on a schedule.</span
            >
          </li>
        </ol>
      </UContainer>
    </MkFold>

    <!-- 7. Reconciliation -->
    <MkProductRow
      name="records"
      surface="tint"
      job="prove"
      kicker="Reconciliation"
      title="Refunds, disputes and reversals, recorded from your gateway"
      text="Gateways confirm and reverse payments after the fact. Two Minute Billing listens, so you do not reconcile by hand. Backup cards, which keep charges from failing at all, are on [failed payment recovery](/product/recovery)."
    >
      <template #visual>
        <figure class="mk-surface overflow-hidden">
          <figcaption class="pay-log-head">
            <span>Example: from your gateway</span>
            <span class="text-xs text-muted">Kept in step</span>
          </figcaption>
          <ul class="divide-y divide-default">
            <li v-for="l in log" :key="l.text" class="flex items-center gap-3 px-5 py-3">
              <UIcon :name="l.icon" class="size-4 shrink-0 text-primary" />
              <span class="min-w-0 flex-1 truncate text-sm text-highlighted">{{ l.text }}</span>
              <UBadge :color="l.tone === 'ok' ? 'success' : 'warning'" variant="subtle">{{
                l.result
              }}</UBadge>
            </li>
          </ul>
        </figure>
      </template>
      <template #below>
        <MkProductPoints :items="records" as="terms" wide class="mt-0!" />
      </template>
    </MkProductRow>

    <!-- 8. Moving over -->
    <MkProductMove
      what="your customers, subscriptions and the references to their saved cards"
      lead="Keep the gateway account you use today. Your customers' saved cards stay where they are, so the first renewal after the move charges them as before, with no new card form."
    />

    <!-- 9. Trust -->
    <MkProductTrust
      lead="Card numbers never touch our servers or yours, and every payment, refund and reversal is a ledger entry. [Security and compliance](/security) has the detail."
    />

    <!-- 10. FAQ -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="Recurring payments questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 11. Close -->
    <MkCta
      place="close"
      title="Collect your first payment on your own gateway"
      accent="your own gateway"
      description="Connect the gateway account you already use, add a plan and a customer, and the first renewal is charged there at your rates."
      shot="/product/home-dashboard-2026-11-11"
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
.pay-honest {
  display: flex;
  gap: 0.5rem;
  max-width: 36rem;
  margin-top: 1.25rem;
  padding: 0.75rem 1rem;
  border-radius: 0.625rem;
  background: var(--mk-plain-soft);
  box-shadow: inset 0 0 0 1px var(--mk-plain-line);
  font-size: 0.9375rem;
  line-height: 1.5;
  color: var(--mk-plain-text);
}
.pay-head {
  display: grid;
  gap: 0.75rem;
  max-width: 48rem;
  margin-bottom: 2.25rem;
}
.pay-head > p:not(.mk-kicker) {
  font-size: 1.0625rem;
  line-height: 1.65;
  color: var(--ui-text-muted);
}
.pay-ach {
  display: grid;
  gap: 1.5rem;
  counter-reset: ach;
}
@media (min-width: 1024px) {
  .pay-ach {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
.pay-ach li {
  display: grid;
  gap: 0.375rem;
  padding-top: 1rem;
  border-top: 2px solid var(--mk-plain-line);
  counter-increment: ach;
}
.pay-ach li::before {
  content: counter(ach, decimal-leading-zero);
  font-family: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.75rem;
  color: var(--ui-text-dimmed);
}
.pay-ach b {
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.pay-ach span {
  font-size: 0.9375rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.pay-log-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.875rem 1.25rem;
  border-bottom: 1px solid var(--ui-border);
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
</style>
