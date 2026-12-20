<script setup lang="ts">
/**
 * Product: recurring invoices, statuses, credit notes, collection and the document itself.
 * Brief: tmbilling-growth deliverables/product-invoicing (approved J0360).
 */
import MkCta from "~/components/marketing/MkCta.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkIllustration from "~/components/marketing/MkIllustration.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkProductCorrection from "~/components/marketing/MkProductCorrection.vue";
import MkProductHero from "~/components/marketing/MkProductHero.vue";
import MkProductMove from "~/components/marketing/MkProductMove.vue";
import MkProductPoints from "~/components/marketing/MkProductPoints.vue";
import MkProductRow from "~/components/marketing/MkProductRow.vue";
import MkProductShelf from "~/components/marketing/MkProductShelf.vue";
import MkProductSteps from "~/components/marketing/MkProductSteps.vue";
import MkProductTrust from "~/components/marketing/MkProductTrust.vue";
import MkProductWhy from "~/components/marketing/MkProductWhy.vue";
import MkProse from "~/components/marketing/MkProse.vue";
import MkShot from "~/components/marketing/MkShot.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

const freeBand = await useFreeBand();
const offers = await useCatalogOffers();
const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);

const statuses = [
  {
    label: "Pending",
    color: "neutral" as const,
    body: "Open and still collecting usage and charges.",
  },
  { label: "Posted", color: "info" as const, body: "Finalized. Lines, tax and total are fixed." },
  {
    label: "Payment due",
    color: "warning" as const,
    body: "Owed: past its due date, or collection failed.",
  },
  { label: "Not paid", color: "error" as const, body: "Retries ran out without a payment." },
  { label: "Paid", color: "success" as const, body: "Settled." },
  { label: "Voided", color: "neutral" as const, body: "Cancelled, with its accounting reversed." },
];

const collect = [
  {
    icon: "i-lucide-credit-card",
    title: "Charged automatically",
    body: "The saved card or bank debit mandate is charged when the invoice posts, through your own gateway.",
  },
  {
    icon: "i-lucide-send",
    title: "Sent with payment terms",
    body: "For customers who pay by transfer, send the invoice with net terms instead of charging a card.",
  },
  {
    icon: "i-lucide-landmark",
    title: "Paid outside the system",
    body: "Record a bank transfer or a check. The invoice is marked paid without touching a card.",
  },
  {
    icon: "i-lucide-piggy-bank",
    title: "Credit applied first",
    body: "Promotional credit, refundable credit and earlier overpayments come off before anything is charged.",
  },
];

const doc = [
  {
    title: "Your brand on every PDF",
    body: "Your logo, icon and brand color on every invoice PDF.",
  },
  { title: "One number series", body: "One continuous invoice number series per business." },
  {
    title: "A snapshot at issue",
    body: "The address, tax and rates as they were on the day of issue.",
  },
  {
    title: "Copies to billing contacts",
    body: "The customer's billing contacts get a copy, with the PDF attached when you select it.",
  },
];

const why = [
  {
    term: "One continuous number series",
    body: "Invoices are numbered in one continuous series, so an auditor reads them in order.",
  },
  {
    term: "One status everyone reads the same",
    body: "Your team, your customer and your webhooks see the same state of each invoice.",
  },
  {
    term: "An issued amount never changes",
    body: "A correction is a credit note with its own reason. The original stays as it was sent.",
  },
];

const steps = [
  {
    icon: "i-lucide-calendar",
    title: "The renewal date arrives",
    body: "The invoice is raised with the plan, add-ons, last period's usage, discounts and credit.",
  },
  {
    icon: "i-lucide-receipt",
    title: "Tax is worked out",
    body: "Per line and per component, then the lines, tax and total are fixed.",
  },
  {
    icon: "i-lucide-credit-card",
    title: "It is collected",
    body: "The saved card or mandate is charged, or the invoice is sent with payment terms.",
  },
  {
    icon: "i-lucide-file-minus",
    title: "Corrections follow",
    body: "A credit note reduces or refunds it, with its own number and reason.",
  },
];

const faq = [
  {
    label: "Can I edit an invoice after it is issued?",
    content:
      "Not its amounts. A correction is a credit note, a second document with its own reason, so you and your customer can both see what happened. The PO number, expected payment date, notes and shown address stay editable.",
  },
  {
    label: "Do invoices include sales tax?",
    content:
      "Yes. Each line carries its sales tax, VAT or GST, worked out from the rates and registrations you set, and the PDF shows the tax per line and in total. Filing and paying the tax stays with you.",
    link: { text: "sales tax, VAT or GST", to: "/product/tax" },
  },
  {
    label: "Can usage and the subscription fee be on one invoice?",
    content:
      "Yes. Usage collects on the open invoice through the period and bills in arrears, next to the fee for the coming period.",
  },
  {
    label: "Can my customers pay by bank transfer?",
    content:
      "Yes. Send the invoice with net terms and record the payment when it arrives. Recovery emails remind the customer while it is due.",
  },
  {
    label: "Can I send invoices from my own email domain?",
    content:
      "Yes. Connect your own SMTP server or Amazon SES account in the email settings, and invoices and receipts go out from your address.",
  },
  {
    label: "Can I put a PO number on an invoice?",
    content:
      "Yes. Add it on the invoice or the subscription, or ask buyers for one at checkout. It prints on the PDF.",
  },
  {
    label: "What is the difference between a credit note and a refund?",
    content:
      "A credit note is the document that reduces or reverses what an invoice charged. A refund is money sent back to the card. A refundable credit note becomes credit first, and you refund from it.",
  },
];

useMarketingSeo({
  title: "Recurring invoicing software",
  crumb: "Invoicing",
  parents: [{ name: "Product", path: "/product" }],
  description:
    "Recurring invoicing software: invoices raised on each renewal date with tax, discounts and credit, in one number series, as your branded PDF.",
  og: {
    headline: "Recurring invoicing",
    title: "Recurring invoices raised on each renewal date, with tax and credit applied",
    description: "Tax, discounts and credit applied. Branded PDFs.",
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
  why: "invoice rules",
  status: "invoice status",
  corrections: "correcting an invoice",
  collection: "how invoices are paid",
  document: "the invoice PDF",
  tax: "tax on the invoice",
  how: "from renewal to paid",
  moving: "moving your invoice history",
  faq: "the invoicing questions",
};
</script>

<template>
  <div>
    <!-- 1. Hero -->
    <MkProductHero
      h1="Recurring invoicing software: invoices raised on each renewal date, with tax and credit applied"
      lede="Two Minute Billing is recurring invoicing software. It raises each subscription's invoice on its renewal date, with tax, discounts and credit applied, numbers it in one continuous series per business and sends it as your branded PDF. A correction is a [credit note](/help/guides/invoices-and-credit-notes), never an edit."
      :reason="reason"
    >
      <template #proof>
        <dl class="inv-facts">
          <div>
            <dt>Raised</dt>
            <dd>On each renewal date</dd>
          </div>
          <div>
            <dt>Numbered</dt>
            <dd>One series per business</dd>
          </div>
          <div>
            <dt>Corrected</dt>
            <dd>By credit note</dd>
          </div>
        </dl>
      </template>
      <MkIllustration
        name="IllInvoicingHero"
        :width="600"
        :height="460"
        alt="Example: a plan renews and its invoice is raised with extra seats, a coupon and credit, then goes to the billing contacts."
        eager
      />
    </MkProductHero>

    <!-- 2. Why it matters -->
    <MkProductWhy
      title="Invoices in one number series, with amounts that do not change after issue"
      text="An invoice that changes after it is sent breaks your revenue figures and your customer's books at once. These rules keep both in step, and [the MRR reports](/product/reporting) read from the same invoices."
      :items="why"
    />

    <!-- 3. Invoice status -->
    <MkProductRow
      :shot="{
        src: '/product/invoices-2026-11-11',
        alt: 'The invoice list, with the status, amount, due date and customer of each invoice',
        scale: 1.45,
      }"
      name="status"
      surface="plain"
      job="show"
      kicker="Invoice status"
      title="Every invoice has one clear status"
      text="Six states, read the same way by your team, your customer and your webhooks. Usage billed in arrears sits on the open invoice until it posts, as in [usage-based billing](/solutions/usage)."
    >
      <template #below>
        <dl class="inv-status">
          <div v-for="st in statuses" :key="st.label">
            <dt>
              <UBadge :color="st.color" variant="subtle">{{ st.label }}</UBadge>
            </dt>
            <dd>{{ st.body }}</dd>
          </div>
        </dl>
      </template>
    </MkProductRow>

    <!-- 4. Credit notes: the page's own tool -->
    <MkFold id="corrections" name="corrections" surface="tint" job="answer">
      <UContainer class="inv-split">
        <div>
          <p class="mk-kicker mb-3">Credit notes</p>
          <h2 class="mk-h2 text-highlighted">
            Correct an issued invoice with a credit note, a void or a write-off
          </h2>
          <p class="inv-p">
            <MkProse
              text="Issued amounts never change. Each correction is its own document with its own reason, so the record still explains itself a year later. Select what went wrong to see which document fixes it; the [invoices and credit notes guide](/help/guides/invoices-and-credit-notes) has each step."
            />
          </p>
          <p class="inv-p">
            A credit note is not a refund. The credit note corrects the invoice; a refund sends
            money back to the card, from a refundable credit note.
          </p>
        </div>
        <MkProductCorrection />
      </UContainer>
    </MkFold>

    <!-- 5. Collection -->
    <MkProductRow
      name="collection"
      surface="plain"
      job="show"
      kicker="Collection"
      title="Collect by saved card, by invoice with net terms, or by bank transfer"
      text="Card on file for self-serve customers. An invoice with net terms for the ones whose accounts team pays by bank transfer. Charges go through [your own payment gateway](/product/payments)."
    >
      <p class="inv-ach">
        <MkProse
          text="US customers can pay by ACH bank debit where your gateway offers it: Stripe, Authorize.net (eCheck) and GoCardless, as listed under [gateway payment methods](/integrations)."
        />
      </p>
      <template #visual>
        <MkShot
          src="/product/fragments/invoice-lines-2026-11-11"
          alt="Invoice line items with a prorated charge, sales tax, the total and the amount paid"
          :width="1339"
          :height="778"
        />
      </template>
      <template #below>
        <MkProductPoints :items="collect" wide class="mt-0!" />
      </template>
    </MkProductRow>

    <!-- 6. The document -->
    <MkProductRow
      :shot="{
        src: '/product/invoice-detail-2026-11-11',
        alt: 'An invoice in the dashboard, with its lines, tax, totals, billing and shipping addresses, and payments',
        scale: 1.45,
      }"
      name="document"
      surface="tint"
      job="show"
      flip
      kicker="The document"
      title="A branded invoice PDF, fixed as of its issue date"
      text="Each invoice records its tax, rates and addresses as they were that day. Changing a customer's address later does not rewrite a document they already have. Put your logo and color on it under [emails and branding](/help/guides/emails-and-branding)."
    >
      <MkProductPoints :items="doc" as="terms" />
    </MkProductRow>

    <!-- 7. Tax on the invoice -->
    <MkFold id="tax" name="tax" surface="geo-grid" job="reassure">
      <UContainer class="inv-tax">
        <p class="mk-kicker mb-3">Tax on the invoice</p>
        <h2 class="mk-h2 text-highlighted">Sales tax, VAT and GST on every line</h2>
        <p class="inv-p">
          <MkProse
            text="Each line carries its tax and each tax its component, from the rates and registrations you set: sales tax by state, VAT with reverse charge, and GST. The detail is on the [tax page](/product/tax)."
          />
        </p>
        <ul class="mk-ticks inv-tax-list">
          <li>US sales tax at the rate you set for each state</li>
          <li>VAT by country, with reverse charge for EU businesses</li>
          <li>GST with place of supply for India</li>
          <li>You or your accountant file and pay the tax</li>
        </ul>
      </UContainer>
    </MkFold>

    <!-- 8. How it works -->
    <MkProductSteps
      surface="plain"
      title="From renewal date to paid invoice"
      text="The billing clock raises each invoice on time. When a charge fails, [the retry schedule](/product/recovery) takes over and reminds the customer."
      :steps="steps"
    />

    <!-- 9. Moving over -->
    <MkProductMove
      what="your invoices, credit notes and payments"
      lead="Bring your invoice history over, so a customer's statement, your MRR and your receivables start from the real past, not from the day you switched."
    />

    <!-- 10. Trust -->
    <MkProductTrust
      lead="Every invoice, credit note and refund is a ledger entry, so a balance always adds up from its rows. [Our security page](/security) has the detail."
    />

    <!-- 11. FAQ -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="Recurring invoicing questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 12. Close -->
    <MkCta
      place="close"
      title="Raise your first invoice today"
      accent="today"
      description="Add your plans and a customer. The first invoice goes out on its renewal date with its tax, coupons and credit applied, and your logo on the PDF."
      shot="/product/invoices-2026-11-11"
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
.inv-facts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.75rem;
  max-width: 34rem;
  margin-top: 1.5rem;
}
.inv-facts > div {
  padding-left: 0.75rem;
  border-left: 2px solid var(--mk-plain-line);
}
.inv-facts dt {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--ui-text-dimmed);
}
.inv-facts dd {
  margin-top: 0.125rem;
  font-size: 0.9375rem;
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.inv-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.65;
  color: var(--ui-text-muted);
}
.inv-status {
  display: grid;
  gap: 0.75rem;
  padding-top: 1.75rem;
  border-top: 1px solid var(--ui-border-muted);
}
@media (min-width: 640px) {
  .inv-status {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (min-width: 1024px) {
  .inv-status {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
.inv-status > div {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
}
.inv-status dd {
  font-size: 0.875rem;
  line-height: 1.55;
  color: var(--ui-text-muted);
}
.inv-split {
  display: grid;
  gap: 2.5rem;
}
@media (min-width: 1024px) {
  .inv-split {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 4rem;
    align-items: center;
  }
}
.inv-ach {
  margin-top: 1.25rem;
  font-size: 0.9375rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.inv-tax > p.inv-p {
  max-width: 48rem;
}
.inv-tax-list {
  margin-top: 1.5rem;
  color: var(--ui-text-toned);
}
@media (min-width: 768px) {
  .inv-tax-list {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 2rem;
  }
}
</style>
