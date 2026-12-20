<script setup lang="ts">
/**
 * Solution: subscription billing with EU and UK VAT. Your rate per country, reverse charge
 * selected per business customer, EU VAT numbers checked in VIES (UK numbers are outside VIES),
 * EUR and GBP with SEPA and Bacs from data/gateways.json, filing left with you. A regional page,
 * not a translation: no hreflang between /solutions/us, /europe and /india.
 */
import MkBreadcrumbs from "~/components/marketing/MkBreadcrumbs.vue";
import MkByline from "~/components/marketing/MkByline.vue";
import MkCta from "~/components/marketing/MkCta.vue";
import MkCtaButton from "~/components/marketing/MkCtaButton.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkIllustration from "~/components/marketing/MkIllustration.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkLink from "~/components/marketing/MkLink.vue";
import MkSolutionPicker, { type SolutionOption } from "~/components/marketing/MkSolutionPicker.vue";
import MkSolutionPlans from "~/components/marketing/MkSolutionPlans.vue";
import gatewayData from "../../../data/gateways.json";

definePageMeta({ layout: "marketing", header: false, footer: false, bandCurrency: "EUR" });

// The page prices in euros, so the Free band is in euros too (the footer reads bandCurrency).
const { data: plans } = await useFetch("/api/plans", { key: "plans" });
const freeBand = computed(() => {
  const f = plans.value?.free?.find((p) => p.currency === "EUR");
  if (f?.bandMinor == null) {
    throw createError({
      statusCode: 503,
      statusMessage: "The plan catalogue has no EUR Free band.",
      fatal: true,
    });
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(f.bandMinor / 100);
});
const offers = await useCatalogOffers();
const checked = useState("sol-checked", () => new Date().toISOString().slice(0, 10));
const checkedText = computed(() =>
  checked.value
    ? new Date(`${checked.value}T00:00:00Z`).toLocaleDateString("en-US", {
        dateStyle: "long",
        timeZone: "UTC",
      })
    : "",
);

const buyers: SolutionOption[] = [
  {
    key: "consumer",
    label: "A consumer in another EU country",
    title: "The VAT rate you set for the customer's country",
    body: "A sale to a private customer usually follows the customer's country, so the invoice takes the rate you entered for that country.",
    rows: [
      { k: "VAT on the invoice", v: "[price] × [that country's rate]" },
      { k: "Note", v: "None" },
      { k: "VAT number", v: "Not needed" },
    ],
  },
  {
    key: "business",
    label: "An EU business with a VAT number",
    title: "0% VAT and your reverse-charge note",
    body: "Select the reverse-charge treatment on the customer. The number is checked in VIES, but a valid number does not change the invoice by itself: the treatment you select does.",
    rows: [
      { k: "VAT on the invoice", v: "0%" },
      { k: "Note", v: "Your reverse-charge text" },
      { k: "VAT number", v: "Checked against VIES" },
    ],
  },
  {
    key: "uk",
    label: "A UK customer",
    title: "The rate you set for the United Kingdom",
    body: "The UK has its own VAT rules: add a tax region for it with your rate. A UK VAT number is stored on the customer but is outside VIES, so it is not checked there.",
    rows: [
      { k: "VAT on the invoice", v: "[price] × [UK rate]" },
      { k: "Currency", v: "GBP or another you price in" },
      { k: "VAT number", v: "Stored, not checked in VIES" },
    ],
  },
  {
    key: "exempt",
    label: "VAT exempt",
    title: "No VAT, with the reason on record",
    body: "Mark the customer exempt. Their invoices carry no tax, and the reason stays on the customer.",
    rows: [
      { k: "VAT on the invoice", v: "None" },
      { k: "On record", v: "The exemption reason" },
    ],
  },
];

/** Gateways with a European bank debit, from the same data as /integrations. */
const debitRows = gatewayData.gateways
  .map((g) => ({ name: g.name, methods: g.methods.filter((m) => /SEPA|Bacs/.test(m)) }))
  .filter((g) => g.methods.length);

const faq = [
  {
    label: "Do I have to charge VAT to customers in the EU and UK?",
    content:
      "Charging VAT depends on your registrations and on the customer, so your accountant tells you the rules. Two Minute Billing applies the rates and the treatment you set on every invoice.",
  },
  {
    label: "When do I charge VAT at the customer's country rate?",
    content:
      "For digital services to consumers, an EU seller can charge its home rate until its cross-border sales to EU consumers pass €10,000 a year, then the customer's country rate, usually filed through OSS. A seller outside the EU has no threshold. When your rates change, edit them once; invoices already sent keep theirs.",
    link: {
      text: "€10,000 a year",
      to: "https://europa.eu/youreurope/business/taxation/vat/cross-border-vat/index_en.htm",
    },
  },
  {
    label: "Do you look up VAT rates for me?",
    content:
      "No. You enter the rate for each country once. The customer's country then decides which rate applies on each invoice.",
  },
  {
    label: "How does reverse charge VAT work on an invoice?",
    content:
      'Select the reverse-charge treatment on a business customer. Their invoices carry 0% VAT and a note such as "Reverse charge: the customer accounts for the VAT."',
    link: {
      text: "Select the reverse-charge treatment",
      to: "/help/guides/vat-for-saas-in-europe",
    },
  },
  {
    label: "Do you support UK VAT as well as EU VAT?",
    content:
      "Yes. Add the UK as a tax region with your rate and bill in GBP. UK VAT numbers are outside VIES, so they are stored but not checked there.",
  },
  {
    label: "Can customers in Europe pay by SEPA Direct Debit?",
    content:
      "Yes. Connect a gateway that takes SEPA Direct Debit, or Bacs Direct Debit in the UK. Renewals are collected from the customer's bank account, and the money settles in your gateway account.",
    link: { text: "a gateway that takes SEPA Direct Debit", to: "/integrations" },
  },
  {
    label: "Do you file my VAT returns?",
    content:
      "No. Two Minute Billing raises the invoices and keeps the records. Filing, OSS returns included, stays with you or your accountant.",
  },
  {
    label: "Are you a merchant of record?",
    content:
      "No. A merchant of record resells your product in its own name and files the VAT, for a share of each sale. With Two Minute Billing you stay the seller: payments go to your own gateway account, you pay a fixed monthly fee, and the VAT filing stays with you. See the comparisons.",
    link: { text: "the comparisons", to: "/compare" },
  },
  {
    label: "Do you handle Strong Customer Authentication (SCA)?",
    content:
      "Yes, through your gateway. At checkout the customer completes their bank's 3-D Secure check. A renewal runs without the customer present, so if the bank asks for authentication then, the payment counts as failed and follows your retry schedule and emails.",
  },
  {
    label: "Do you send e-invoices (Peppol, XRechnung or Factur-X)?",
    content:
      "Not today. Invoices go out as PDF, with the VAT, the rates and your note on them. If a customer or a country requires a structured e-invoice, send it from your accounting software.",
  },
];

useMarketingSeo({
  title: "EU VAT for SaaS subscription billing",
  crumb: "Europe",
  parents: [{ name: "Solutions", path: "/solutions" }],
  description:
    "Subscription billing with EU and UK VAT on every invoice: your rate per country, reverse charge for businesses, VIES checks, EUR and GBP, SEPA and Bacs.",
  og: {
    headline: "EU and UK VAT billing",
    title: "Subscription billing with EU and UK VAT on every invoice",
    description: "VAT by country, reverse charge, VIES checks, SEPA and Bacs.",
  },
  faq,
  offers,
});

const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);
const points = [
  "The VAT of the customer's country on every invoice",
  "Reverse charge with your note for business buyers",
  "EUR and GBP by card, SEPA or Bacs on your own gateway",
];
const topics = {
  rates: "VAT by country",
  buyer: "what each customer's invoice carries",
  vies: "VIES checks",
  sepa: "SEPA and Bacs",
  setup: "setting up a new country",
  cost: "what it costs",
  faq: "the questions",
};
</script>

<template>
  <div class="eu">
    <!-- 1. Hero -->
    <MkFold name="hero" surface="plain" job="hook" still class="mk-hero eu-top">
      <UContainer class="eu-hero">
        <div class="eu-hero-text">
          <MkBreadcrumbs />
          <MkByline class="mt-3" />
          <h1 class="mk-h1 mt-4 text-highlighted">
            Subscription billing with EU and UK VAT on every invoice
          </h1>
          <p class="eu-lede">
            Two Minute Billing is subscription billing software for companies that sell to customers
            in the EU and the UK. You set your VAT rate for each country once; every invoice carries
            the rate of the customer's country, or
            <MkLink to="/help/guides/vat-for-saas-in-europe">reverse charge with your note</MkLink>
            for a business buyer, and renewals collect in EUR or GBP on your own gateway.
          </p>
          <p class="eu-rule">
            <span>Customer's country</span>
            <UIcon name="i-lucide-arrow-right" class="size-4" />
            <span>Your rate for it</span>
            <UIcon name="i-lucide-arrow-right" class="size-4" />
            <span>Kept on the invoice</span>
          </p>
          <div class="mt-7 flex flex-wrap items-start gap-x-3 gap-y-3">
            <MkCtaButton place="hero" :reason="reason" class="items-start" />
            <UButton
              to="/help/guides/vat-for-saas-in-europe"
              size="xl"
              color="neutral"
              variant="ghost"
            >
              EU VAT for SaaS guide
            </UButton>
          </div>
        </div>
        <figure class="eu-hero-pic">
          <MkIllustration
            name="IllEuropeHero"
            :width="600"
            :height="460"
            alt="An example: a consumer in France pays French VAT; a Dutch business buyer pays under reverse charge."
            eager
          />
          <figcaption>An example with a made-up company and customers.</figcaption>
        </figure>
      </UContainer>
    </MkFold>

    <!-- 2. Rate by country, and what stays with you -->
    <MkFold id="rates" name="rates" surface="tint" job="show">
      <UContainer>
        <div class="eu-duo eu-duo-rates al-top">
          <div class="eu-copy">
            <span class="mk-kicker">VAT by country</span>
            <h2 class="mk-h2 mt-3 text-highlighted">
              VAT invoicing by the customer's country, at the rates you set
            </h2>
            <p class="eu-p">
              Add a tax region for each country you sell to, with your VAT rates. Prices can be
              quoted with or without VAT; an inclusive price has the VAT backed out. Each invoice
              records the rates and your registration at issue, so a later change never rewrites it.
              Read
              <MkLink to="/product/tax">VAT and sales tax on invoices</MkLink>.
            </p>
          </div>
          <figure>
            <MkIllustration
              name="IllPageVatTax"
              :width="600"
              :height="420"
              alt="An example: German VAT for a consumer in Germany, reverse charge for a business in France with a valid number."
            />
            <figcaption class="eu-cap">An example with made-up customers.</figcaption>
          </figure>
        </div>
        <p class="eu-file">
          <UIcon name="i-lucide-folder-check" class="mt-0.5 size-5 shrink-0" />
          <span>
            We keep the records; filing stays with you or your accountant, OSS returns included. The
            <MkLink to="/help/guides/vat-for-saas-in-europe"
              >guide to VAT for SaaS in Europe</MkLink
            >
            explains OSS.
          </span>
        </p>
        <p class="eu-file">
          <UIcon name="i-lucide-scale" class="mt-0.5 size-5 shrink-0" />
          <span>
            Selling digital services to consumers in other EU countries: an EU seller can charge its
            home rate until those sales pass
            <MkLink
              to="https://europa.eu/youreurope/business/taxation/vat/cross-border-vat/index_en.htm"
              >€10,000 a year</MkLink
            >, then the customer's country rate. A seller outside the EU has no threshold. When you
            pass it, edit your rates once; invoices already sent keep theirs.
          </span>
        </p>
      </UContainer>
    </MkFold>

    <!-- 3. What each customer's invoice carries: the page's own tool -->
    <MkFold id="buyer" name="buyer" surface="geo-grid" job="answer">
      <UContainer>
        <div class="eu-head">
          <span class="mk-kicker">Reverse charge</span>
          <h2 class="mk-h2 mt-3 text-highlighted">
            What goes on the invoice for each kind of buyer
          </h2>
          <p class="eu-p">
            You select
            <MkLink to="/help/guides/set-up-tax">the reverse-charge treatment</MkLink> per customer,
            and the invoice records it. Select a buyer to see the VAT, the note and the number
            check.
          </p>
        </div>
        <MkSolutionPicker
          class="eu-tool"
          param="buyer"
          legend="Your customer is"
          hint="Select a buyer"
          :options="buyers"
          note="Amounts in brackets stand for your own prices and rates."
        />
      </UContainer>
    </MkFold>

    <!-- 4. VIES checks -->
    <MkFold id="vies" name="vies" surface="plain" job="reassure">
      <UContainer class="eu-vies">
        <div>
          <span class="mk-kicker">VAT numbers</span>
          <h2 class="mk-h2 mt-3 text-highlighted">EU VAT numbers checked in VIES</h2>
          <p class="eu-p">
            Each EU VAT number is checked against VIES, the EU's own register. The result is kept on
            the customer, and the
            <MkLink to="/help/guides/customers-and-subscriptions">customer records guide</MkLink>
            shows where.
          </p>
        </div>
        <dl class="eu-vies-list">
          <div>
            <dt>Valid</dt>
            <dd>The number is on record as checked. You still select reverse charge.</dd>
          </div>
          <div>
            <dt>VIES down</dt>
            <dd>
              The customer and the invoice are still created; the result stays "undetermined".
            </dd>
          </div>
          <div>
            <dt>UK number</dt>
            <dd>Outside VIES: stored on the customer, not checked there.</dd>
          </div>
        </dl>
      </UContainer>
    </MkFold>

    <!-- 5. EUR, GBP and bank debits: the dark band -->
    <MkFold id="sepa" name="sepa" surface="dark" job="show" class="mk-band">
      <UContainer class="al-top eu-duo">
        <div class="eu-copy">
          <span class="mk-kicker">SEPA Direct Debit</span>
          <h2 class="mk-h2 mt-3">EUR and GBP, by card, SEPA or Bacs</h2>
          <p class="eu-band-p">
            Price plans in EUR, GBP and other currencies, and bill each customer in theirs. Reports
            keep each currency apart. Money settles in your own gateway account; the
            <MkLink to="/product/payments">payments page</MkLink> covers cards and wallets too.
          </p>
          <p class="eu-band-p">
            A consumer can reverse a SEPA Direct Debit with their bank for
            <MkLink
              to="https://www.betaalvereniging.nl/en/knowledge-base/account-to-account-payments/sepa-direct-debits/"
              >8 weeks</MkLink
            >
            after it is collected. With GoCardless, a payment that fails late reopens its invoice,
            and a chargeback is recorded as a dispute.
          </p>
        </div>
        <div>
          <div
            class="mk-table-box eu-dbox"
            role="region"
            aria-label="Gateways for European bank debits"
            tabindex="0"
            :data-checked="checked"
            data-source="/integrations"
          >
            <table class="eu-dtable">
              <caption>
                Gateways that take SEPA or Bacs Direct Debit
              </caption>
              <thead>
                <tr>
                  <th scope="col">Gateway</th>
                  <th scope="col">Method</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="g in debitRows" :key="g.name">
                  <th scope="row">{{ g.name }}</th>
                  <td>{{ g.methods.join(", ") }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="eu-dsrc">
            From our gateway list, checked <time :datetime="checked">{{ checkedText }}</time
            >.
          </p>
        </div>
      </UContainer>
    </MkFold>

    <!-- 6. A new country to a correct invoice -->
    <MkFold id="setup" name="setup" surface="geo-grid" job="show">
      <UContainer>
        <div class="eu-head">
          <span class="mk-kicker">How it works</span>
          <h2 class="mk-h2 mt-3 text-highlighted">From a new country to a correct invoice</h2>
        </div>
        <ol class="eu-steps">
          <li>
            <b>Add your countries</b>
            <p>Each country once, with its VAT rate.</p>
          </li>
          <li>
            <b>Add the customer</b>
            <p>Their country, and their VAT number if they are a business.</p>
          </li>
          <li>
            <b>Select the treatment</b>
            <p>Reverse charge or exempt where it applies; otherwise the country's rate.</p>
          </li>
          <li>
            <b>The invoice goes out</b>
            <p>
              With the VAT and note recorded on it. The
              <MkLink to="/help/guides/set-up-tax">tax settings walkthrough</MkLink> has each
              screen.
            </p>
          </li>
        </ol>
      </UContainer>
    </MkFold>

    <!-- 7. What it costs, in EUR -->
    <MkFold id="cost" name="cost" surface="tint" job="relief">
      <UContainer class="eu-cstack">
        <div class="eu-copy">
          <span class="mk-kicker">Pricing</span>
          <h2 class="mk-h2 mt-3 text-highlighted">A fixed monthly fee in euros</h2>
          <p class="eu-p">
            Your monthly price adjusts automatically to how much you bill. Every feature is included
            in every billing range. We never take a share of your revenue.
          </p>
        </div>
        <MkSolutionPlans
          currency="EUR"
          caption="Two Minute Billing Cloud plans in EUR, billed monthly"
        />
      </UContainer>
    </MkFold>

    <!-- 8. FAQ -->
    <MkFaq
      id="faq"
      box
      wide
      :items="faq"
      title="EU and UK VAT billing questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 9. Close -->
    <MkCta
      place="close"
      title="Raise your first VAT invoice"
      accent="VAT invoice"
      description="Add a country's VAT rate, add a business customer with a VAT number, and see 0% VAT and your reverse-charge note on the invoice."
      shot="/product/invoice-detail-2026-11-11"
      data-fold="close"
      data-surface="tint"
      data-job="act"
    />

    <MkKit
      currency="EUR"
      title="Bill Europe with the right VAT"
      :reason="reason"
      :points="points"
      :topics="topics"
    />
  </div>
</template>

<style scoped>
.eu-hero {
  display: grid;
  gap: 2.5rem;
  align-items: center;
}
@media (min-width: 1024px) {
  .eu-hero {
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
    gap: 3.5rem;
  }
}
.eu-hero-text,
.eu-hero-pic {
  min-width: 0;
}
.eu-hero-pic {
  animation: eu-sweep 0.85s cubic-bezier(0.2, 0.7, 0.2, 1) both;
}
.eu-hero-pic figcaption,
.eu-cap {
  margin-top: 0.5rem;
  text-align: right;
  font-size: 0.8125rem;
  color: var(--ui-text-dimmed);
}
@keyframes eu-sweep {
  from {
    opacity: 0;
    clip-path: inset(0 0 0 30% round 12px);
  }
  to {
    clip-path: inset(0 0 0 0 round 0);
  }
}
@media (prefers-reduced-motion: reduce) {
  .eu-hero-pic {
    animation: none;
  }
}
.eu-lede {
  margin-top: 1.25rem;
  max-width: 38rem;
  font-size: 1.125rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.eu-rule {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-top: 1.25rem;
  font-size: 0.875rem;
  color: var(--ui-text-dimmed);
}
.eu-rule span {
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.eu-head {
  max-width: 46rem;
}
.eu-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.eu-band-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--mk-band-muted);
}
.eu-file {
  display: flex;
  gap: 0.75rem;
  max-width: 52rem;
  margin-top: 2rem;
  padding: 0.875rem 1rem;
  border-radius: 0.75rem;
  font-size: 0.9375rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}
.eu-file + .eu-file {
  margin-top: 0.75rem;
}
.eu-duo,
.eu-vies {
  display: grid;
  gap: 2.5rem;
  align-items: center;
}
@media (min-width: 1024px) {
  .eu-duo:not(.eu-duo-rates) {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 4rem;
  }
  .eu-vies {
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    gap: 4rem;
  }
}
@media (min-width: 1200px) {
  .eu-duo-rates {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 4rem;
  }
  .eu-duo-rates figure {
    max-width: 22rem;
    justify-self: end;
  }
}
.eu-duo > *,
.eu-vies > * {
  min-width: 0;
}
.eu-tool {
  max-width: 46rem;
  margin-top: 2rem;
}
.eu-vies-list > div {
  display: grid;
  gap: 0.25rem;
  padding: 1rem 0;
  border-bottom: 1px solid var(--ui-border);
}
@media (min-width: 640px) {
  .eu-vies-list > div {
    grid-template-columns: 8rem minmax(0, 1fr);
    gap: 1.5rem;
  }
}
.eu-vies-list dt {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.eu-vies-list dd {
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.eu-dbox {
  border-radius: 0.75rem;
  border: 1px solid var(--mk-band-line);
}
.eu-dtable {
  width: 100%;
  min-width: 22rem;
  border-collapse: collapse;
  font-size: 0.9375rem;
}
.eu-dtable caption {
  padding: 0.875rem 1rem 0.25rem;
  text-align: left;
  font-weight: 600;
  color: var(--mk-band-text);
}
.eu-dtable th,
.eu-dtable td {
  padding: 0.625rem 1rem;
  text-align: left;
  border-bottom: 1px solid var(--mk-band-line);
  color: var(--mk-band-muted);
}
.eu-dtable tbody th {
  position: sticky;
  left: 0;
  background: var(--mk-band);
  font-weight: 600;
  color: var(--mk-band-text);
}
.eu-dtable tbody tr:last-child > * {
  border-bottom: 0;
}
.eu-dsrc {
  margin-top: 0.75rem;
  font-size: 0.8125rem;
  color: var(--mk-band-muted);
}
.eu-steps {
  display: grid;
  gap: 0;
  margin-top: 2.25rem;
  counter-reset: eu;
  border-left: 2px solid var(--ui-border-accented);
}
@media (min-width: 768px) {
  .eu-steps {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    border-left: 0;
    border-top: 2px solid var(--ui-border-accented);
  }
}
.eu-steps li {
  counter-increment: eu;
  position: relative;
  padding: 1.25rem 1.25rem 1.25rem 1.5rem;
}
.eu-steps li::before {
  content: counter(eu);
  position: absolute;
  top: -0.875rem;
  left: 1.25rem;
  display: none;
  place-items: center;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 50%;
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--ui-primary);
  background: var(--mk-canvas);
  box-shadow: 0 0 0 2px var(--ui-border-accented);
}
@media (min-width: 768px) {
  .eu-steps li {
    padding: 1.75rem 1.25rem 0 0;
  }
  .eu-steps li::before {
    display: grid;
    top: -0.9375rem;
    left: 0;
  }
}
.eu-steps b {
  color: var(--ui-text-highlighted);
}
.eu-steps p {
  margin-top: 0.375rem;
  font-size: 0.9375rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}

.eu-top {
  padding-block: 1.25rem 1rem;
}
@media (max-width: 639px) {
  .eu-rule {
    display: none;
  }
}
.mk-band :deep(.mk-link) {
  color: var(--mk-night-link);
  text-decoration-color: rgb(127 214 225 / 0.4);
}
.mk-band :deep(.mk-link-plus) {
  background: rgb(127 214 225 / 0.16);
  color: var(--mk-night-link);
}

.al-top {
  align-items: start;
}
.eu-cstack {
  display: grid;
  gap: 2rem;
}
.eu-cstack > * {
  min-width: 0;
  max-width: 44rem;
}
</style>
