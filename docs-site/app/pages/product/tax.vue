<script setup lang="ts">
/**
 * Product: US sales tax by state, VAT with reverse charge, GST by place of supply, inclusive
 * prices and withholding. Brief: tmbilling-growth deliverables/product-tax (approved J0360):
 * US first, and the first screen says what we do not do (look up rates, track nexus, file).
 */
import MkCta from "~/components/marketing/MkCta.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkIllustration from "~/components/marketing/MkIllustration.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkProductHero from "~/components/marketing/MkProductHero.vue";
import MkProductPoints from "~/components/marketing/MkProductPoints.vue";
import MkProductRow from "~/components/marketing/MkProductRow.vue";
import MkProductShelf from "~/components/marketing/MkProductShelf.vue";
import MkProductSteps from "~/components/marketing/MkProductSteps.vue";
import MkProductTaxLine from "~/components/marketing/MkProductTaxLine.vue";
import MkProductWhy from "~/components/marketing/MkProductWhy.vue";
import MkProse from "~/components/marketing/MkProse.vue";
import MkShot from "~/components/marketing/MkShot.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

const freeBand = await useFreeBand();
const offers = await useCatalogOffers();
const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);

const us = [
  {
    title: "A rate per state",
    body: "Add a rate for each state where you collect, such as California. The customer's state decides.",
  },
  {
    title: "A default for the rest",
    body: "Your US default covers every other state. Set it to zero where you do not collect.",
  },
  {
    title: "Exempt customers",
    body: "Mark a customer exempt and their invoices carry no tax, with the reason on record.",
  },
  {
    title: "Taxable or not, per product",
    body: "Mark a product as not taxable, and its invoice lines carry no tax.",
  },
];

const vat = [
  {
    icon: "i-lucide-globe",
    title: "VAT by country",
    body: "A tax region for each country you sell to, with your rates. The customer's country decides.",
  },
  {
    icon: "i-lucide-arrow-left-right",
    title: "VAT reverse charge",
    body: "You select reverse charge on a business customer. The obligation moves to them and the invoice says so.",
  },
  {
    icon: "i-lucide-badge-check",
    title: "VAT numbers checked",
    body: "EU VAT numbers are checked against the VIES register. A VIES outage never blocks an invoice.",
  },
  {
    icon: "i-lucide-file-text",
    title: "The note on the invoice",
    body: "The reverse-charge note prints on the invoice, in the words you set for the region.",
  },
];

const india = [
  {
    icon: "i-lucide-map-pin",
    title: "Place of supply",
    body: "CGST and SGST (or UTGST) inside a state, IGST across states, with cess where it applies.",
  },
  {
    icon: "i-lucide-id-card",
    title: "A GSTIN per state",
    body: "The right registration prints on each invoice.",
  },
  {
    icon: "i-lucide-barcode",
    title: "HSN and SAC codes",
    body: "On every line, with your GSTIN and your customer's.",
  },
  {
    icon: "i-lucide-plane",
    title: "SEZ and export",
    body: "Zero-rated with your note, or with IGST, per customer.",
  },
];

const audit = [
  {
    title: "Inclusive or exclusive prices",
    body: "Quote a price before tax, or with tax inside it. The engine backs the tax out of an inclusive price.",
  },
  {
    title: "Withholding, recorded",
    body: "When a customer withholds tax, the invoice shows the full amount and the withheld part.",
  },
  {
    title: "A snapshot on each invoice",
    body: "Rates, registration and place of supply are recorded at issue.",
  },
  {
    title: "Lines that add up",
    body: "Rounding is allocated so the lines always add up to the total, to the minor unit.",
  },
];

const why = [
  {
    term: "Lines always add up to the total",
    body: "Tax is allocated so the lines always add up to the invoice total, to the minor unit.",
  },
  {
    term: "Each tax on each line, with its reason",
    body: "Each line carries each tax that applies to it, with its rate and the reason it applies.",
  },
  {
    term: "Rules recorded at issue",
    body: "A later change of rate or registration never re-taxes an invoice already sent.",
  },
];

const steps = [
  {
    icon: "i-lucide-map",
    title: "Add your registrations",
    body: "Each country and state where you collect, with its rates, once.",
  },
  {
    icon: "i-lucide-user",
    title: "Know the customer",
    body: "Their country and state decide the place of supply. For a business customer, you select the tax treatment, such as reverse charge.",
  },
  {
    icon: "i-lucide-calculator",
    title: "Tax every line",
    body: "Each taxable line gets the taxes of the customer's region, split by component.",
  },
  {
    icon: "i-lucide-lock",
    title: "Keep the record",
    body: "The invoice stores the rates and the reasons, as they were on the day of issue.",
  },
];

const faq = [
  {
    label: "Do you look up tax rates for me?",
    content:
      "No. You enter the rates for the places where you collect, once. The engine then decides, for every line of every invoice, which of them apply and why.",
  },
  {
    label: "Does it work out which US states I owe sales tax in?",
    content:
      "No. Where you must collect depends on your sales in each state and on the state's rules, and you or your accountant decide that. Add a rate for each state where you collect.",
  },
  {
    label: "Does it validate VAT numbers?",
    content:
      "Yes. EU VAT numbers are checked against the VIES register. When VIES is down, the invoice still goes out and the check is recorded as undetermined.",
  },
  {
    label: "Can my prices include tax?",
    content:
      "Yes. Set a price as tax-inclusive, and the engine backs the tax out of it on each line. The customer pays the price you show.",
  },
  {
    label: "Do you file my returns?",
    content:
      "No. Two Minute Billing raises the invoices and keeps the records. Filing and paying the tax stays with you or your accountant, and you can export every invoice line as CSV for them.",
    link: { text: "export every invoice line", to: "/help/guides/export-your-data" },
  },
];

useMarketingSeo({
  title: "Subscription sales tax, VAT and GST",
  crumb: "Tax",
  parents: [{ name: "Product", path: "/product" }],
  description:
    "US sales tax by state, VAT with reverse charge and GST by place of supply on every subscription invoice line, from rates you enter once. You file.",
  og: {
    headline: "Sales tax, VAT and GST",
    title: "Sales tax, VAT and GST, worked out on every invoice line",
    description: "Sales tax by state, reverse charge and place of supply.",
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
  why: "tax you can trust",
  us: "US sales tax by state",
  line: "which tax goes on each line",
  vat: "VAT and reverse charge",
  stays: "what stays with you",
  india: "India GST",
  audit: "audit-ready invoices",
  how: "how each line is taxed",
  faq: "the tax questions",
};
</script>

<template>
  <div>
    <!-- 1. Hero -->
    <MkProductHero
      h1="Sales tax, VAT and GST, worked out on every invoice line"
      lede="Two Minute Billing works out US sales tax by state, VAT with reverse charge and GST by place of supply on every subscription invoice line, from rates and registrations you enter once. It does not look up rates, decide where you owe tax or file returns: that stays with you, as the [tax setup guide](/help/guides/set-up-tax) explains."
      :reason="reason"
    >
      <template #proof>
        <div class="tax-split">
          <div>
            <p class="mk-label">We do</p>
            <ul class="mk-ticks">
              <li>Tax each line by the customer's place</li>
              <li>Record each rate and its reason</li>
            </ul>
          </div>
          <div>
            <p class="mk-label">You do</p>
            <ul class="tax-you">
              <li>Enter rates and registrations</li>
              <li>File and pay the tax</li>
            </ul>
          </div>
        </div>
      </template>
      <MkIllustration
        name="IllPageVatTax"
        :width="600"
        :height="460"
        alt="Example: the same plan with VAT added for a consumer at home, and with reverse charge for a business in another EU country."
        eager
      />
    </MkProductHero>

    <!-- 2. Why it matters -->
    <MkProductWhy
      title="Each tax on each line, with lines that add up to the invoice total"
      text="An invoice your customer cannot reconcile is an invoice they dispute. Tax that is right on every line keeps payments on time and your filings clean, and the same rules feed [each recurring invoice](/product/invoicing)."
      :items="why"
    />

    <!-- 3. US sales tax by state -->
    <MkProductRow
      name="us"
      surface="plain"
      job="show"
      kicker="US sales tax"
      title="US sales tax by state, at the rates you set"
      text="Add the states where you collect and their rates. The customer's state decides which rate applies, and the invoice names the tax and its rate on each line. Our guide to [SaaS sales tax by state](/blog/saas-sales-tax-by-state) explains where software is taxed."
    >
      <template #visual>
        <MkShot
          src="/product/fragments/invoice-lines-2026-11-11"
          alt="An invoice for a US customer: plan and per-seat lines, then state sales tax on the subtotal"
          :width="1339"
          :height="778"
        />
      </template>
      <template #below>
        <MkProductPoints :items="us" as="terms" wide class="mt-0!" />
      </template>
    </MkProductRow>

    <!-- 4. Which tax goes on the line: the page's own tool -->
    <MkFold id="line" name="line" surface="tint" job="answer">
      <UContainer class="tax-tool">
        <div>
          <p class="mk-kicker mb-3">For each customer</p>
          <h2 class="mk-h2 text-highlighted">Which tax goes on the line, and why</h2>
          <p class="tax-p">
            <MkProse
              text="Select a customer to see what the engine puts on their invoice line. When the answer is no tax, the line still records the reason. For EU sales, [VAT for SaaS in Europe](/help/guides/vat-for-saas-in-europe) explains each case."
            />
          </p>
        </div>
        <MkProductTaxLine />
      </UContainer>
    </MkFold>

    <!-- 5. VAT and reverse charge -->
    <MkProductRow
      :shot="{
        src: '/product/tax-2026-11-11',
        alt: 'The tax regions of a business, with the country, the rate and the registration of each',
        scale: 1.45,
      }"
      name="vat"
      surface="plain"
      job="show"
      flip
      kicker="VAT"
      title="VAT by country, with reverse charge for EU business customers"
      text="Add each country you sell to. The customer's address decides the place of supply: your VAT at home, or the rate for their country. For a business customer abroad, you select reverse charge on the customer, and a VIES check does not set it. More for European sellers on [billing in Europe](/solutions/europe)."
    >
      <MkProductPoints :items="vat" />
    </MkProductRow>

    <!-- 6. What stays with you -->
    <MkFold id="stays" name="stays" surface="geo-grid" job="reassure">
      <UContainer>
        <div class="tax-head">
          <p class="mk-kicker">What stays with you</p>
          <h2 class="mk-h2 text-highlighted">
            We put the tax on the invoice. You decide what you owe.
          </h2>
          <p>
            <MkProse
              text="Tax software for filing and billing software for invoices do different jobs. Two Minute Billing does the invoice side and keeps the records an accountant asks for; it is not a merchant of record, so the sale and its tax stay yours, as on [billing in the US](/solutions/us)."
            />
          </p>
        </div>
        <div class="tax-stays">
          <div>
            <h3>Two Minute Billing</h3>
            <ul class="mk-ticks">
              <li>
                Taxes each line by the customer's state and country, and by the treatment you select
                for a business customer
              </li>
              <li>Checks EU VAT numbers against VIES</li>
              <li>Records each rate, registration and reason at issue</li>
              <li>Exports invoice lines with their tax for your accountant</li>
            </ul>
          </div>
          <div>
            <h3>You or your accountant</h3>
            <ul class="tax-you">
              <li>Decide where you must collect, and which products are taxable</li>
              <li>Enter the rates and registrations, and keep them current</li>
              <li>File the returns</li>
              <li>Pay the tax to each authority</li>
            </ul>
          </div>
        </div>
      </UContainer>
    </MkFold>

    <!-- 7. India GST -->
    <MkProductRow
      name="india"
      surface="tint"
      job="show"
      kicker="India GST"
      title="India GST by place of supply, with HSN or SAC codes on each line"
      text="A sale inside your state and a sale across states carry different taxes, and the invoice shows each one. The full story for Indian sellers is on [billing in India](/solutions/india)."
    >
      <MkProductPoints :items="india" />
      <template #visual>
        <MkIllustration
          name="IllGstSupply"
          :width="600"
          :height="420"
          alt="Example: GST on a plan sold from one state: CGST and SGST in that state, IGST to another, the same total either way."
        />
      </template>
    </MkProductRow>

    <!-- 8. Audit-ready -->
    <MkProductRow
      :shot="{
        src: '/product/invoice-detail-2026-11-11',
        alt: 'An invoice in the dashboard, with its lines, tax, totals and addresses',
        scale: 1.45,
      }"
      name="audit"
      surface="plain"
      job="prove"
      flip
      kicker="Audit-ready"
      title="Tax-inclusive prices, and each invoice keeps its issue-date rates"
      text="An invoice holds up because it records the rules it was raised under. Later changes never re-tax an old document, and physical goods follow the same rules in [ecommerce billing](/solutions/ecommerce)."
    >
      <MkProductPoints :items="audit" as="terms" />
    </MkProductRow>

    <!-- 9. How it works -->
    <MkProductSteps
      surface="tint"
      title="How each invoice line is taxed"
      text="Four steps, the first one yours. The [tax concepts page](/help/developers/concepts/tax) has the same steps for the API."
      :steps="steps"
    />

    <!-- 10. FAQ -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="Sales tax, VAT and GST questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 11. Close -->
    <MkCta
      place="close"
      title="Put the right tax on every invoice"
      accent="every invoice"
      description="Add your registrations and rates once. Each invoice after that carries the right tax for its customer, with the rate and the reason on every line."
      shot="/product/invoice-detail-2026-11-11"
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
.tax-split {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
  max-width: 34rem;
  margin-top: 1.5rem;
  font-size: 0.9375rem;
  color: var(--ui-text-toned);
}
.tax-split .mk-label {
  margin-bottom: 0.5rem;
}
.tax-you {
  display: grid;
  gap: 0.625rem;
}
.tax-you li {
  display: grid;
  grid-template-columns: 1.125rem minmax(0, 1fr);
  gap: 0.625rem;
}
.tax-you li::before {
  content: "";
  width: 0.5rem;
  height: 0.5rem;
  margin: 0.5rem 0 0 0.3125rem;
  border-radius: 999px;
  background: var(--mk-plain);
}
.tax-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.65;
  color: var(--ui-text-muted);
}
.tax-tool {
  display: grid;
  gap: 2.5rem;
}
@media (min-width: 1024px) {
  .tax-tool {
    grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr);
    gap: 4rem;
    align-items: center;
  }
}
.tax-head {
  display: grid;
  gap: 0.75rem;
  max-width: 48rem;
}
.tax-head > p:not(.mk-kicker) {
  font-size: 1.0625rem;
  line-height: 1.65;
  color: var(--ui-text-muted);
}
.tax-stays {
  display: grid;
  gap: 1.5rem;
  margin-top: 2.5rem;
}
@media (min-width: 768px) {
  .tax-stays {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.tax-stays > div {
  padding: 1.5rem;
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
  color: var(--ui-text-toned);
}
.tax-stays h3 {
  margin-bottom: 1rem;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
</style>
