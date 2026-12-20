<script setup lang="ts">
/**
 * Solution: the US sales tax and ACH page. We apply the rate you set per state to each invoice
 * line; we do not look up rates, track nexus or file returns, and the page says so first. Whether
 * SaaS is taxable in a state is the blog post's question, linked, never answered here. Bank-debit
 * gateways come from data/gateways.json. Figures in pictures are examples.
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

definePageMeta({ layout: "marketing", header: false, footer: false });

const freeBand = await useFreeBand();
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

/** What the tax engine does for US sales tax, and what it leaves to you. */
const scope = [
  { job: "Apply a rate per state", us: "Yes: the rate you set, on each invoice line" },
  { job: "Exempt a customer", us: "Yes, with the reason on record" },
  { job: "Mark a product not taxable", us: "Yes: its lines carry no tax" },
  { job: "Prices with tax inside", us: "Yes: tax is backed out of the price" },
  { job: "Look up county, city or ZIP rates", us: "No: you set one rate per state" },
  { job: "Track where you have nexus", us: "No: you decide where you collect" },
  { job: "File or pay returns", us: "No: your adviser or a sales tax service does" },
];

const buyers: SolutionOption[] = [
  {
    key: "taxable",
    label: "In a state where you collect",
    title: "The invoice line carries your rate for that state",
    body: "The customer's billing address decides the state. Each renewal uses the rate set at the time it is issued.",
    rows: [
      { k: "Line", v: "[price]" },
      { k: "Sales tax", v: "[price] × [state rate]" },
      { k: "Kept on the invoice", v: "The rate and the registration" },
    ],
  },
  {
    key: "elsewhere",
    label: "In a state where you do not collect",
    title: "No sales tax on the invoice",
    body: "A state with no rate in your tax settings adds nothing. Add the state when you start collecting there.",
    rows: [
      { k: "Line", v: "[price]" },
      { k: "Sales tax", v: "None" },
    ],
  },
  {
    key: "exempt",
    label: "Exempt",
    title: "No sales tax, and the reason on record",
    body: "Mark the customer exempt once, with the reason. Every invoice after that carries no sales tax.",
    rows: [
      { k: "Line", v: "[price]" },
      { k: "Sales tax", v: "Exempt" },
      { k: "On record", v: "The exemption reason" },
    ],
  },
  {
    key: "inclusive",
    label: "Paying a tax-inclusive price",
    title: "The price stays the same; the tax is inside it",
    body: "Quote one price with tax included, and the invoice backs the tax out of it, so the customer pays what the pricing page said.",
    rows: [
      { k: "Customer pays", v: "[price]" },
      { k: "Sales tax inside", v: "[price] − [price] ÷ (1 + [rate])" },
    ],
  },
];

/** Gateways with a US bank debit (ACH), from the same data as /integrations. */
const bankRows = gatewayData.gateways
  .map((g) => ({
    name: g.name,
    methods: g.methods.filter((m) => /\(ACH\)/.test(m) && !/pay now/.test(m)),
  }))
  .filter((g) => g.methods.length);

const faq = [
  {
    label: "Do SaaS companies have to charge sales tax?",
    content:
      "SaaS sales tax depends on the state. States treat SaaS differently and change their rules, so check with your tax adviser. Our guide to SaaS sales tax by state covers each state's rule.",
    link: { text: "guide to SaaS sales tax by state", to: "/blog/saas-sales-tax-by-state" },
  },
  {
    label: "Do you look up sales tax rates automatically?",
    content:
      "No. You set one rate per state. Two Minute Billing does not look up county, city or ZIP code rates, does not track nexus, and does not file or pay returns.",
  },
  {
    label: "How do I bill a tax-exempt customer?",
    content:
      "Mark the customer exempt and record the reason. Their invoices carry no sales tax, and the reason stays on record.",
    link: { text: "Mark the customer exempt", to: "/help/guides/set-up-tax" },
  },
  {
    label: "What happens to old invoices when I change a state rate?",
    content:
      "Old invoices do not change. Each invoice records its rate and registration when it is issued, so past invoices do not change. New invoices use the new rate.",
  },
  {
    label: "Can customers pay by ACH?",
    content:
      "Yes. Connect a gateway that takes ACH bank debits in USD, and customers pay renewals from their bank account. Cards work on the same subscription.",
    link: { text: "a gateway that takes ACH bank debits", to: "/integrations" },
  },
  {
    label: "Do you take a percentage of my revenue?",
    content:
      "No. Your monthly fee is fixed for your billing range. We never take a share of your revenue. The Free plan needs no credit card.",
  },
];

useMarketingSeo({
  title: "SaaS sales tax billing in the US",
  crumb: "United States",
  parents: [{ name: "Solutions", path: "/solutions" }],
  description:
    "SaaS sales tax billing: the rate you set for each state on every invoice line, exempt customers on record, and USD renewals by card or ACH on your gateway.",
  og: {
    headline: "SaaS sales tax billing",
    title: "Sales tax billing for US SaaS: your rate for each state, on every renewal",
    description: "Sales tax by state, exemptions and ACH, on your own gateway.",
  },
  faq,
  offers,
});

const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);
const points = [
  "Your rate for each state on every invoice line",
  "Exempt customers with the reason on record",
  "USD renewals by card or ACH on your own gateway",
];
const topics = {
  scope: "what we do and do not do for sales tax",
  buyer: "what each customer's invoice carries",
  rates: "rates kept on each invoice",
  ach: "ACH payments",
  recover: "failed renewals",
  cost: "what it costs",
  faq: "the questions",
};
</script>

<template>
  <div class="us">
    <!-- 1. Hero -->
    <MkFold name="hero" surface="plain" job="hook" still class="mk-hero us-top">
      <UContainer class="us-hero">
        <div class="us-hero-text">
          <MkBreadcrumbs />
          <MkByline class="mt-3" />
          <h1 class="mk-h1 mt-4 text-highlighted">
            Sales tax billing for US SaaS: the rate you set for each state, on every renewal
          </h1>
          <p class="us-lede">
            Two Minute Billing is subscription billing for US SaaS companies that
            <MkLink to="/product/tax">charge sales tax by state</MkLink>. You set a rate for each
            state where you collect; each invoice line gets the rate for the customer's state,
            exempt customers pay none, and renewals collect by card or ACH. It does not look up
            rates or file returns.
          </p>
          <ul class="us-pay" aria-label="How US customers pay">
            <li><UIcon name="i-lucide-credit-card" class="size-4" />Card</li>
            <li><UIcon name="i-lucide-landmark" class="size-4" />ACH</li>
            <li><UIcon name="i-lucide-dollar-sign" class="size-4" />USD</li>
          </ul>
          <div class="mt-7 flex flex-wrap items-start gap-x-3 gap-y-3">
            <MkCtaButton place="hero" :reason="reason" class="items-start" />
            <UButton to="/help/guides/set-up-tax" size="xl" color="neutral" variant="ghost"
              >Set up tax guide</UButton
            >
          </div>
        </div>
        <figure class="us-hero-pic">
          <MkIllustration
            name="IllUsHero"
            :width="600"
            :height="460"
            alt="An example: a customer in Pennsylvania pays the Team plan plus sales tax at the rate set for that state."
            eager
          />
          <figcaption>An example with a made-up company and customer.</figcaption>
        </figure>
      </UContainer>
    </MkFold>

    <!-- 2. What we do and do not do: the plain answer, then a table to lift -->
    <MkFold id="scope" name="scope" surface="tint" job="answer">
      <UContainer class="us-scope">
        <div class="us-copy">
          <span class="mk-kicker">Sales tax</span>
          <h2 class="mk-h2 mt-3 text-highlighted">What we calculate, and what stays with you</h2>
          <p class="us-p">
            Whether you must charge sales tax depends on each state, and states change their rules.
            Our
            <MkLink to="/blog/saas-sales-tax-by-state"
              >state-by-state guide to SaaS sales tax</MkLink
            >
            covers whether SaaS is taxable where your customers are; confirm with your tax adviser.
            Once you know where you collect, the engine applies your rates.
          </p>
        </div>
        <div>
          <div
            class="mk-table-box us-box"
            role="region"
            aria-label="US sales tax: what Two Minute Billing does"
            tabindex="0"
            :data-checked="checked"
            data-source="/product/tax"
          >
            <table class="us-table">
              <caption>
                US sales tax in Two Minute Billing
              </caption>
              <thead>
                <tr>
                  <th scope="col">Job</th>
                  <th scope="col">Two Minute Billing</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in scope" :key="r.job">
                  <th scope="row">{{ r.job }}</th>
                  <td :class="{ 'us-no': r.us.startsWith('No') }">{{ r.us }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="us-src">
            From our tax engine, checked <time :datetime="checked">{{ checkedText }}</time
            >. See <MkLink to="/product/tax">tax on invoices</MkLink>.
          </p>
        </div>
      </UContainer>
    </MkFold>

    <!-- 3. What each customer's invoice carries: the page's own tool -->
    <MkFold id="buyer" name="buyer" surface="geo-grid" job="show">
      <UContainer class="us-duo">
        <div class="us-copy">
          <span class="mk-kicker">By customer</span>
          <h2 class="mk-h2 mt-3 text-highlighted">
            Rates by state, exempt customers, inclusive prices
          </h2>
          <p class="us-p">
            Add each state where you collect, with its rate, and mark any product that is not
            taxable. Select a customer to see what their invoice line carries. The
            <MkLink to="/help/guides/set-up-tax">tax setup guide</MkLink> walks through the
            settings.
          </p>
        </div>
        <MkSolutionPicker
          param="buyer"
          legend="Your customer is"
          hint="Select a customer"
          :options="buyers"
          note="Amounts in brackets stand for your own prices and rates."
        />
      </UContainer>
    </MkFold>

    <!-- 4. Rates kept on each invoice -->
    <MkFold id="rates" name="rates" surface="plain" job="reassure">
      <UContainer class="us-duo us-duo-flip">
        <figure class="us-inv">
          <figcaption>Example invoice · exempt customer</figcaption>
          <ul>
            <li><span>Team plan · monthly</span><span>[price]</span></li>
            <li><span>Sales tax · exempt</span><span>None</span></li>
            <li class="us-inv-total"><span>Total</span><span>[price]</span></li>
          </ul>
          <p>Exemption reason on record · rate and registration kept at issue</p>
        </figure>
        <div class="us-copy">
          <span class="mk-kicker">On the record</span>
          <h2 class="mk-h2 mt-3 text-highlighted">A rate change never re-taxes an old invoice</h2>
          <p class="us-p">
            Each invoice records the rate and the registration when it is issued. Change a state's
            rate and only new invoices use it, so a past invoice always matches what the customer
            paid. Credit notes and refunds follow the
            <MkLink to="/product/invoicing">invoice and credit note records</MkLink>.
          </p>
        </div>
      </UContainer>
    </MkFold>

    <!-- 5. USD by card and ACH: the dark band -->
    <MkFold id="ach" name="ach" surface="dark" job="show" class="mk-band">
      <UContainer class="al-top us-duo">
        <div class="us-copy">
          <span class="mk-kicker">ACH recurring billing</span>
          <h2 class="mk-h2 mt-3">Renewals by card or ACH, on your own gateway</h2>
          <p class="us-band-p">
            Customers pay renewals by card or straight from their bank account by ACH debit, and the
            money settles in your own gateway account. Connect one of these gateways; the
            <MkLink to="/help/guides/payment-methods">payment methods guide</MkLink> covers each
            method.
          </p>
        </div>
        <div>
          <div
            class="mk-table-box us-dbox"
            role="region"
            aria-label="Gateways for US bank debits"
            tabindex="0"
            :data-checked="checked"
            data-source="/integrations"
          >
            <table class="us-dtable">
              <caption>
                Gateways that take US bank debits
              </caption>
              <thead>
                <tr>
                  <th scope="col">Gateway</th>
                  <th scope="col">Method</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="g in bankRows" :key="g.name">
                  <th scope="row">{{ g.name }}</th>
                  <td>{{ g.methods.join(", ") }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="us-dsrc">
            From our gateway list, checked <time :datetime="checked">{{ checkedText }}</time
            >.
          </p>
        </div>
      </UContainer>
    </MkFold>

    <!-- 6. Failed renewals -->
    <MkFold id="recover" name="recover" surface="plain" job="relief">
      <UContainer>
        <div class="us-recover">
          <div>
            <span class="mk-kicker">Recovery</span>
            <h2 class="mk-h2 mt-3 text-highlighted">Failed card and ACH renewals, recovered</h2>
          </div>
          <ul class="us-rec">
            <li><b>Retries</b><span>on the days you set</span></li>
            <li><b>Backup cards</b><span>pay when the main card fails</span></li>
            <li><b>Pay links</b><span>settle the open invoice in one click</span></li>
          </ul>
          <p class="us-p">
            How retries and reminders work is on the
            <MkLink to="/product/recovery">dunning and recovery page</MkLink>.
          </p>
        </div>
      </UContainer>
    </MkFold>

    <!-- 7. What it costs -->
    <MkFold id="cost" name="cost" surface="tint" job="relief">
      <UContainer class="us-cstack">
        <div class="us-copy">
          <span class="mk-kicker">Pricing</span>
          <h2 class="mk-h2 mt-3 text-highlighted">A billing cost you know in advance</h2>
          <p class="us-p">
            A fee taken as a share of revenue grows with every sale. You pay a fixed monthly fee in
            USD, set by how much you bill.
          </p>
        </div>
        <MkSolutionPlans
          currency="USD"
          caption="Two Minute Billing Cloud plans in USD, billed monthly"
        />
      </UContainer>
    </MkFold>

    <!-- 8. FAQ -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="SaaS sales tax questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 9. Close -->
    <MkCta
      place="close"
      title="Raise your first sales tax invoice"
      accent="sales tax invoice"
      description="Add a state rate, sign up a test customer in that state, and see the tax on the first invoice. No real card is charged until you go live."
      shot="/product/invoice-detail-2026-11-11"
      data-fold="close"
      data-surface="tint"
      data-job="act"
    />

    <MkKit
      title="Bill US customers with sales tax"
      :reason="reason"
      :points="points"
      :topics="topics"
    />
  </div>
</template>

<style scoped>
.us-hero {
  display: grid;
  gap: 2.5rem;
  align-items: center;
}
@media (min-width: 1024px) {
  .us-hero {
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
    gap: 3.5rem;
  }
}
.us-hero-text,
.us-hero-pic {
  min-width: 0;
}
.us-hero-pic {
  animation: us-tilt 0.8s cubic-bezier(0.2, 0.7, 0.2, 1) both;
}
.us-hero-pic figcaption {
  margin-top: 0.5rem;
  text-align: right;
  font-size: 0.8125rem;
  color: var(--ui-text-dimmed);
}
@keyframes us-tilt {
  from {
    opacity: 0;
    transform: perspective(900px) rotateY(-6deg) translateX(10px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .us-hero-pic {
    animation: none;
  }
}
.us-lede {
  margin-top: 1.25rem;
  max-width: 38rem;
  font-size: 1.125rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.us-pay {
  display: flex;
  flex-wrap: wrap;
  gap: 1.25rem;
  margin-top: 1.25rem;
  font-size: 0.9375rem;
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.us-pay li {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
}
.us-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.us-band-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--mk-band-muted);
}
.us-scope,
.us-duo {
  display: grid;
  gap: 2.5rem;
  align-items: center;
}
@media (min-width: 1024px) {
  .us-scope {
    grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr);
    gap: 4rem;
  }
  .us-duo {
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    gap: 4rem;
  }
}
.us-scope > *,
.us-duo > * {
  min-width: 0;
}
.us-box {
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}
.us-table,
.us-dtable {
  width: 100%;
  min-width: 26rem;
  border-collapse: collapse;
  font-size: 0.9375rem;
}
.us-table caption,
.us-dtable caption {
  padding: 0.875rem 1rem 0.25rem;
  text-align: left;
  font-weight: 600;
}
.us-table caption {
  color: var(--ui-text-highlighted);
}
.us-table th,
.us-table td {
  padding: 0.5625rem 1rem;
  text-align: left;
  border-bottom: 1px solid var(--ui-border-muted);
  color: var(--ui-text-muted);
}
.us-table thead th {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--ui-text-dimmed);
}
.us-table tbody th {
  position: sticky;
  left: 0;
  background: var(--mk-card);
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.us-table td {
  color: var(--ui-text-highlighted);
}
.us-table td.us-no {
  color: var(--ui-text-muted);
}
.us-table tbody tr:last-child > * {
  border-bottom: 0;
}
.us-src {
  margin-top: 0.75rem;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
.us-inv {
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}
.us-inv figcaption {
  padding: 0.875rem 1.25rem;
  border-bottom: 1px solid var(--ui-border);
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
.us-inv li {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.75rem 1.25rem;
  border-bottom: 1px solid var(--ui-border-muted);
  font-size: 0.9375rem;
  color: var(--ui-text);
}
.us-inv li > :last-child {
  font-family: "Geist Mono", ui-monospace, monospace;
  font-size: 0.875rem;
}
.us-inv-total {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.us-inv p {
  padding: 0.75rem 1.25rem;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
.us-dbox {
  border-radius: 0.75rem;
  border: 1px solid var(--mk-band-line);
}
.us-dtable caption {
  color: var(--mk-band-text);
}
.us-dtable th,
.us-dtable td {
  padding: 0.625rem 1rem;
  text-align: left;
  border-bottom: 1px solid var(--mk-band-line);
  color: var(--mk-band-muted);
}
.us-dtable tbody th {
  position: sticky;
  left: 0;
  background: var(--mk-band);
  font-weight: 600;
  color: var(--mk-band-text);
}
.us-dtable tbody tr:last-child > * {
  border-bottom: 0;
}
.us-dsrc {
  margin-top: 0.75rem;
  font-size: 0.8125rem;
  color: var(--mk-band-muted);
}
.us-recover {
  display: grid;
  gap: 1.5rem;
}
@media (min-width: 1024px) {
  .us-recover {
    grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
    column-gap: 4rem;
    align-items: start;
  }
  .us-recover > p {
    grid-column: 2;
  }
}
.us-rec {
  display: grid;
  gap: 0.5rem;
}
@media (min-width: 640px) {
  .us-rec {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
.us-rec li {
  display: grid;
  gap: 0.25rem;
  padding: 1rem;
  border-top: 2px solid var(--ui-primary);
  background: var(--mk-wash);
}
.us-rec b {
  color: var(--ui-text-highlighted);
}
.us-rec span {
  font-size: 0.9375rem;
  color: var(--ui-text-muted);
}

.us-top {
  padding-block: 1.25rem 1rem;
}
@media (max-width: 639px) {
  .us-top {
    padding-block: 0.75rem 0.5rem;
  }
}
@media (max-width: 639px) {
  .us-pay {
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
.us-cstack {
  display: grid;
  gap: 2rem;
}
.us-cstack > * {
  min-width: 0;
  max-width: 44rem;
}
</style>
