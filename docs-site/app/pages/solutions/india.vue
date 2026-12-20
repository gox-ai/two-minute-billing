<script setup lang="ts">
/**
 * Solution: subscription billing software for India. GST by place of supply (tax README:
 * configureIndiaGst, CGST + SGST or IGST, optional Cess), both GSTINs, HSN or SAC, one series,
 * TDS on the invoice (invoicing README), renewals on Razorpay, Cashfree and PayU mandates
 * (adapter headers; methods from data/gateways.json). Prices in INR from the catalogue, written
 * with Western digit grouping like the rest of the site. A regional page: no hreflang.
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

definePageMeta({ layout: "marketing", header: false, footer: false, bandCurrency: "INR" });

const offers = await useCatalogOffers();
const { data: plans } = await useFetch("/api/plans", { key: "plans" });
const checked = useState("sol-checked", () => new Date().toISOString().slice(0, 10));
const checkedText = computed(() =>
  checked.value
    ? new Date(`${checked.value}T00:00:00Z`).toLocaleDateString("en-US", {
        dateStyle: "long",
        timeZone: "UTC",
      })
    : "",
);

/** The Free band in rupees, from the catalogue. */
const inrBand = computed(() => {
  const f = plans.value?.free?.find((p) => p.currency === "INR");
  if (f?.bandMinor == null) {
    throw createError({
      statusCode: 503,
      statusMessage: "The plan catalogue has no INR Free band.",
      fatal: true,
    });
  }
  return new Intl.NumberFormat(moneyLocale("INR"), {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(f.bandMinor / 100);
});

const supply: SolutionOption[] = [
  {
    key: "same-state",
    label: "Same state as you",
    title: "CGST and SGST, each on its own line",
    body: "When the place of supply is your own state, each invoice line splits into CGST and SGST (or UTGST), with Cess where you set it.",
    rows: [
      { k: "Tax lines", v: "CGST + SGST" },
      { k: "Your GSTIN", v: "The registration for your state" },
      { k: "Codes", v: "HSN or SAC per line" },
    ],
  },
  {
    key: "other-state",
    label: "Another state",
    title: "IGST on each line",
    body: "When the place of supply is another state, the line carries IGST instead. The place of supply comes from the customer's state code, not free text.",
    rows: [
      { k: "Tax lines", v: "IGST" },
      { k: "Place of supply", v: "Printed on the invoice" },
      { k: "Both GSTINs", v: "Yours and the customer's" },
    ],
  },
  {
    key: "sez",
    label: "SEZ or export",
    title: "Zero-rated with your note, or with IGST",
    body: "Set the treatment per customer: zero-rated supply with your note on the invoice, or IGST charged.",
    rows: [
      { k: "Tax lines", v: "0% with your note, or IGST" },
      { k: "Set on", v: "The customer" },
    ],
  },
  {
    key: "tds",
    label: "A customer who deducts TDS",
    title: "The full amount, and the withheld part",
    body: "Set the customer's withholding rate. The invoice shows the full amount and the TDS withheld, so the shortfall is explained instead of looking like an underpayment.",
    rows: [
      { k: "Invoice total", v: "The full amount, with GST" },
      { k: "Below the total", v: "TDS withheld" },
      { k: "Receivables", v: "Still match" },
    ],
  },
];

/** Gateways with a recurring Indian rail, from the same data as /integrations. */
const mandateRows = gatewayData.gateways
  .map((g) => ({
    name: g.name,
    methods: g.methods.filter((m) => /UPI Autopay|eMandate|eNACH/.test(m)),
  }))
  .filter((g) => g.methods.length);

const faq = [
  {
    label: "What does a GST invoice from Two Minute Billing carry?",
    content:
      "Your GSTIN and your customer's, tax by place of supply with CGST, SGST and IGST shown separately, HSN or SAC codes, and a number from one continuous invoice series.",
  },
  {
    label: "Which gateways support e-mandates?",
    content:
      "Razorpay, Cashfree and PayU. Each runs on your own account, and the money settles straight to your bank.",
    link: { text: "Razorpay, Cashfree and PayU", to: "/integrations" },
  },
  {
    label: "My customers deduct TDS. Will that break my receivables?",
    content:
      "No. Set the customer's withholding rate. The invoice shows the full amount and the withheld part, so receivables still match.",
  },
  {
    label: "Can I keep Razorpay as my payment gateway?",
    content:
      "Yes. Connect your own Razorpay account, and Razorpay keeps charging the UPI Autopay, eMandate and card mandates. Two Minute Billing decides what to charge and when, raises the GST invoice by place of supply, retries failed renewals and reports MRR. You can add Cashfree or PayU to the same business.",
  },
  {
    label: "Do you generate GST e-invoices with an IRN?",
    content:
      "Not today. Two Minute Billing raises the GST invoice with both GSTINs, the place of supply and HSN or SAC codes, but it does not register invoices on the e-invoice portal. If your turnover requires e-invoicing, generate the IRN in your GST or accounting software.",
  },
  {
    label: "Do you file my GST returns?",
    content:
      "No. Two Minute Billing raises the invoices and keeps the records. Filing stays with you or your accountant.",
  },
  {
    label: "Can I also sell outside India?",
    content:
      "Yes. Add USD or EUR prices, connect another gateway for those currencies, and the same business routes each charge to the right account.",
  },
];

useMarketingSeo({
  title: "SaaS billing India: GST and UPI Autopay",
  crumb: "India",
  parents: [{ name: "Solutions", path: "/solutions" }],
  description:
    "Subscription billing software for India: GST invoices by place of supply, TDS on the invoice, and renewals on Razorpay, Cashfree or PayU mandates.",
  og: {
    headline: "Subscription billing for India",
    title: "Subscription billing software for India: GST invoices and e-mandate renewals",
    description: "GST by place of supply, TDS, UPI Autopay and eNACH on your own gateway.",
  },
  faq,
  offers,
});

const reason = computed(
  () => `Free while you bill less than ${inrBand.value} a month. No credit card.`,
);
const points = [
  "GST invoices by place of supply, with both GSTINs",
  "Renewals on UPI Autopay and eNACH mandates",
  "Your own Razorpay, Cashfree or PayU account",
];
const topics = {
  gst: "GST invoices",
  supply: "place of supply",
  mandates: "e-mandate renewals",
  abroad: "selling abroad",
  renewal: "a renewal on a mandate",
  cost: "what it costs in rupees",
  faq: "the questions",
};
</script>

<template>
  <div class="in">
    <!-- 1. Hero -->
    <MkFold name="hero" surface="plain" job="hook" still class="mk-hero in-top">
      <UContainer class="in-hero">
        <div class="in-hero-text">
          <MkBreadcrumbs />
          <MkByline class="mt-3" />
          <h1 class="mk-h1 mt-4 text-highlighted">
            Subscription billing software for India: GST invoices and e-mandate renewals
          </h1>
          <p class="in-lede">
            Two Minute Billing is subscription billing software for Indian SaaS and subscription
            businesses. It raises GST invoices by place of supply, with both GSTINs, HSN or SAC
            codes and TDS recorded, and charges renewals in rupees on
            <MkLink to="/help/developers/recipes/india-mandates"
              >Razorpay, Cashfree or PayU mandates</MkLink
            >, including UPI Autopay and eNACH, on your own gateway account.
          </p>
          <div class="in-rails" aria-label="Recurring rails">
            <span>UPI Autopay</span><span>eNACH</span><span>Card mandates</span>
          </div>
          <div class="mt-7 flex flex-wrap items-start gap-x-3 gap-y-3">
            <MkCtaButton place="hero" :reason="reason" class="items-start" />
            <UButton to="/help/guides/set-up-tax" size="xl" color="neutral" variant="ghost"
              >Set up tax</UButton
            >
          </div>
        </div>
        <figure class="in-hero-pic">
          <MkIllustration
            name="IllIndiaHero"
            :width="600"
            :height="460"
            alt="An example GST invoice with CGST and SGST; the customer withheld TDS, and the TDS is recorded."
            eager
          />
          <figcaption>An example invoice for a made-up customer.</figcaption>
        </figure>
      </UContainer>
    </MkFold>

    <!-- 2. A correct GST invoice -->
    <MkFold id="gst" name="gst" surface="tint" job="show">
      <UContainer class="al-top in-duo">
        <div class="in-copy">
          <span class="mk-kicker">GST invoices</span>
          <h2 class="mk-h2 mt-3 text-highlighted">
            GST invoices by place of supply, with both GSTINs
          </h2>
          <p class="in-p">
            A B2B buyer claims input tax credit from your invoice, so a wrong GSTIN, a wrong split
            or a gap in the series turns into a dispute. Each invoice records the rates, your
            registration and the place of supply as they were that day, in one unbroken number
            series. The
            <MkLink to="/help/developers/recipes/india-gst-invoices"
              >India GST invoices recipe</MkLink
            >
            sets it up by API.
          </p>
          <ul class="mk-ticks in-list">
            <li>One GSTIN per state you are registered in</li>
            <li>Invoice numbers that can carry the financial year, April to March</li>
            <li>Prices with GST added for businesses, or with GST inside for consumers</li>
            <li>
              <span
                >Credit notes in the same records; see
                <MkLink to="/product/invoicing">invoice series and credit notes</MkLink></span
              >
            </li>
          </ul>
        </div>
        <figure>
          <MkIllustration
            name="IllGstSupply"
            :width="600"
            :height="420"
            alt="An example sold from Karnataka: CGST and SGST within the state, IGST to Maharashtra, one total."
          />
          <figcaption class="in-cap">An example with made-up figures.</figcaption>
        </figure>
      </UContainer>
    </MkFold>

    <!-- 3. Place of supply: the page's own tool -->
    <MkFold id="supply" name="supply" surface="geo-grid" job="answer">
      <UContainer class="al-top in-duo in-duo-tool">
        <div class="in-copy">
          <span class="mk-kicker">Place of supply</span>
          <h2 class="mk-h2 mt-3 text-highlighted">CGST and SGST, or IGST, worked out per line</h2>
          <p class="in-p">
            The engine compares your state with the customer's place of supply on every line. Select
            a customer to see what their invoice carries. How tax works across countries is on the
            <MkLink to="/product/tax">GST, VAT and sales tax page</MkLink>.
          </p>
        </div>
        <MkSolutionPicker
          param="supply"
          legend="Your customer is in"
          hint="Select a customer"
          look="rail"
          :options="supply"
        />
      </UContainer>
    </MkFold>

    <!-- 4. Renewals on mandates: the dark band -->
    <MkFold id="mandates" name="mandates" surface="dark" job="show" class="mk-band">
      <UContainer class="al-top in-duo">
        <div class="in-copy">
          <span class="mk-kicker">Recurring rupees</span>
          <h2 class="mk-h2 mt-3">Renewals on UPI Autopay and eNACH mandates</h2>
          <p class="in-band-p">
            Connect your own Razorpay, Cashfree or PayU account. The customer approves a mandate
            once at checkout, a pre-debit notice goes out before each renewal, and the renewal is
            charged within the limit they agreed. With smart decline handling on, a mandate the
            customer revoked pauses the invoice instead of being retried. The
            <MkLink to="/help/developers/recipes/india-mandates">mandates recipe</MkLink> has the
            details.
          </p>
        </div>
        <div>
          <div
            class="mk-table-box in-dbox"
            role="region"
            aria-label="Gateways for recurring payments in India"
            tabindex="0"
            :data-checked="checked"
            data-source="/integrations"
          >
            <table class="in-dtable">
              <caption>
                Gateways with recurring rails in India
              </caption>
              <thead>
                <tr>
                  <th scope="col">Gateway</th>
                  <th scope="col">Recurring rails</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="g in mandateRows" :key="g.name">
                  <th scope="row">{{ g.name }}</th>
                  <td>{{ g.methods.join(", ") }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="in-dsrc">
            From our gateway list, checked <time :datetime="checked">{{ checkedText }}</time
            >. Cards work on each as well.
          </p>
        </div>
      </UContainer>
    </MkFold>

    <!-- 5. Sell abroad, and goods -->
    <MkFold id="abroad" name="abroad" surface="plain" job="relief">
      <UContainer class="in-abroad">
        <div>
          <h2 class="mk-h3 in-abroad-h text-highlighted">
            <UIcon name="i-lucide-globe" class="in-abroad-ico" />Sell abroad from the same business
          </h2>
          <p class="in-p">
            Add USD and EUR prices and
            <MkLink to="/help/guides/connect-a-payment-gateway">connect another gateway</MkLink> for
            them; each charge goes to the account that takes its currency. MRR, churn and
            receivables stay per currency, never mixed with rupees. Export invoices can be
            zero-rated under your LUT, with your note on them.
          </p>
        </div>
        <div>
          <h2 class="mk-h3 in-abroad-h text-highlighted">
            <UIcon name="i-lucide-package" class="in-abroad-ico" />GST on physical goods too
          </h2>
          <p class="in-p">
            Selling boxes or refills? Give each price its HSN code and every line prints it. Skip
            and pause for repeat orders are on the
            <MkLink to="/solutions/ecommerce">subscription billing for ecommerce page</MkLink>.
          </p>
        </div>
      </UContainer>
    </MkFold>

    <!-- 6. A renewal on a mandate -->
    <MkFold id="renewal" name="renewal" surface="geo-grid" job="show">
      <UContainer>
        <div class="in-head">
          <span class="mk-kicker">How it works</span>
          <h2 class="mk-h2 mt-3 text-highlighted">A renewal on an e-mandate, step by step</h2>
        </div>
        <ol class="in-steps">
          <li>
            <b>The customer signs up</b>
            <p>The customer pays on the hosted checkout and approves a mandate.</p>
          </li>
          <li>
            <b>A pre-debit notice goes out</b>
            <p>Before the renewal, with the amount to be charged.</p>
          </li>
          <li>
            <b>The GST invoice is raised</b>
            <p>With the right GSTIN, place of supply and HSN or SAC codes.</p>
          </li>
          <li>
            <b>The mandate is charged</b>
            <p>
              Within the agreed limit; a failure goes to
              <MkLink to="/product/recovery">mandate-aware recovery</MkLink>.
            </p>
          </li>
        </ol>
      </UContainer>
    </MkFold>

    <!-- 7. What it costs, in rupees -->
    <MkFold id="cost" name="cost" surface="tint" job="relief">
      <UContainer class="in-cstack">
        <div class="in-copy">
          <span class="mk-kicker">Pricing</span>
          <h2 class="mk-h2 mt-3 text-highlighted">A fixed monthly fee in rupees</h2>
          <p class="in-p">
            Your monthly price adjusts automatically to how much you bill. Every feature is included
            in every billing range. We never take a share of your revenue.
          </p>
        </div>
        <MkSolutionPlans
          currency="INR"
          caption="Two Minute Billing Cloud plans in INR, billed monthly"
        />
      </UContainer>
    </MkFold>

    <!-- 8. FAQ -->
    <MkFaq
      id="faq"
      box
      wide
      :items="faq"
      title="GST and mandate questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 9. Close -->
    <MkCta
      place="close"
      title="Raise your first GST invoice"
      accent="GST invoice"
      description="Add your GSTIN and rates, bill a test customer in another state, and read the IGST lines on the invoice before any real customer does."
      shot="/product/invoice-detail-2026-11-11"
      data-fold="close"
      data-surface="tint"
      data-job="act"
    />

    <MkKit
      currency="INR"
      title="Bill Indian customers with GST and mandates"
      :reason="reason"
      :points="points"
      :topics="topics"
    />
  </div>
</template>

<style scoped>
.in-hero {
  display: grid;
  gap: 1.5rem;
  align-items: center;
}
@media (min-width: 1024px) {
  .in-hero {
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
    gap: 3.5rem;
  }
}
.in-hero-text,
.in-hero-pic {
  min-width: 0;
}
.in-hero-pic {
  animation: in-lift 0.8s cubic-bezier(0.2, 0.7, 0.2, 1) both;
}
.in-hero-pic figcaption,
.in-cap {
  margin-top: 0.5rem;
  text-align: right;
  font-size: 0.8125rem;
  color: var(--ui-text-dimmed);
}
@keyframes in-lift {
  from {
    opacity: 0;
    transform: translateY(24px) rotate(-1deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .in-hero-pic {
    animation: none;
  }
}
.in-lede {
  margin-top: 1.25rem;
  max-width: 38rem;
  font-size: 1.125rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.in-rails {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
  margin-top: 1.25rem;
}
.in-rails span {
  padding: 0.25rem 0.75rem;
  border-radius: 0.375rem;
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--ui-text-highlighted);
  background: var(--mk-wash);
  border-left: 3px solid var(--mk-cyan);
}
.in-head {
  max-width: 46rem;
}
.in-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.in-band-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--mk-band-muted);
}
.in-list {
  margin-top: 1.25rem;
  color: var(--ui-text);
}
.in-duo,
.in-abroad {
  display: grid;
  gap: 2.5rem;
  align-items: center;
}
@media (min-width: 1024px) {
  .in-duo {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 4rem;
  }
  .in-duo-tool {
    grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr);
  }
}
@media (min-width: 768px) {
  .in-abroad {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 4rem;
    align-items: center;
  }
}
.in-duo > *,
.in-abroad > * {
  min-width: 0;
}
.in-abroad > div {
  padding-left: 1.25rem;
  border-left: 2px solid var(--ui-border);
}
.in-abroad-h {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.in-abroad-ico {
  flex: none;
  width: 1.5rem;
  height: 1.5rem;
  color: var(--ui-primary);
}
.in-dbox {
  border-radius: 0.75rem;
  border: 1px solid var(--mk-band-line);
}
.in-dtable {
  width: 100%;
  min-width: 22rem;
  border-collapse: collapse;
  font-size: 0.9375rem;
}
.in-dtable caption {
  padding: 0.875rem 1rem 0.25rem;
  text-align: left;
  font-weight: 600;
  color: var(--mk-band-text);
}
.in-dtable th,
.in-dtable td {
  padding: 0.625rem 1rem;
  text-align: left;
  border-bottom: 1px solid var(--mk-band-line);
  color: var(--mk-band-muted);
}
.in-dtable tbody th {
  position: sticky;
  left: 0;
  background: var(--mk-band);
  font-weight: 600;
  color: var(--mk-band-text);
}
.in-dtable tbody tr:last-child > * {
  border-bottom: 0;
}
.in-dsrc {
  margin-top: 0.75rem;
  font-size: 0.8125rem;
  color: var(--mk-band-muted);
}
.in-steps {
  display: grid;
  gap: 1rem;
  margin-top: 2.25rem;
  counter-reset: in;
}
@media (min-width: 768px) {
  .in-steps {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.in-steps li {
  counter-increment: in;
  display: grid;
  gap: 0.375rem;
  padding: 1.25rem;
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow:
    inset 0 3px 0 var(--mk-cyan),
    0 0 0 1px var(--mk-ring);
}
.in-steps li::before {
  content: counter(in, decimal-leading-zero);
  font-family: "Geist Mono", ui-monospace, monospace;
  font-size: 0.8125rem;
  color: var(--ui-text-dimmed);
}
.in-steps b {
  color: var(--ui-text-highlighted);
}
.in-steps p {
  font-size: 0.9375rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}

.in-top {
  padding-block: 1.25rem 1rem;
}
@media (max-width: 639px) {
  .in-top {
    padding-block: 0.75rem 0.5rem;
  }
}
@media (max-width: 639px) {
  .in-rails {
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
.in-cstack {
  display: grid;
  gap: 2rem;
}
.in-cstack > * {
  min-width: 0;
  max-width: 44rem;
}
</style>
