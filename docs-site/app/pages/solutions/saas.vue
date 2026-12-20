<script setup lang="ts">
/**
 * Solution: SaaS billing software. Seats, add-ons, free trials, self-serve changes,
 * entitlements, invoices with terms, MRR, cost and the move from another tool. Every claim is in
 * the product: the model list from the price API, change rules from the subscriptions module.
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
import MkProse from "~/components/marketing/MkProse.vue";
import MkShot from "~/components/marketing/MkShot.vue";
import MkSolutionPicker, { type SolutionOption } from "~/components/marketing/MkSolutionPicker.vue";
import MkSolutionPlans from "~/components/marketing/MkSolutionPlans.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

const freeBand = await useFreeBand();
const offers = await useCatalogOffers();
const checked = useState("sol-checked", () => new Date().toISOString().slice(0, 10));

/** The nine models of the price API (`model` on create a price). Amounts are placeholders. */
const models = [
  { name: "Flat", example: "[price] a month for the plan", line: "One line at the plan price" },
  { name: "Per unit", example: "[price] per seat", line: "Seats × the unit price" },
  {
    name: "Tiered",
    example: "The first [n] seats at [price], the rest at [lower price]",
    line: "One line, each tier rated in turn",
  },
  {
    name: "Volume",
    example: "All seats at the rate of the tier the total lands in",
    line: "Seats × that one rate",
  },
  {
    name: "Stairstep",
    example: "[price] for up to [n] seats, a higher [price] for more",
    line: "The step's flat price",
  },
  {
    name: "Package",
    example: "[price] per block of [n] API calls",
    line: "Blocks used, rounded up",
  },
  {
    name: "Usage",
    example: "[rate] per unit a meter counts",
    line: "Billed in arrears, beside the plan",
  },
  {
    name: "Percentage",
    example: "[percent] of an amount you report",
    line: "The percent of that amount",
  },
  {
    name: "Graduated percentage",
    example: "[percent] up to a bound, a lower one above it",
    line: "Each band at its own percent",
  },
];

const changes: SolutionOption[] = [
  {
    key: "upgrade",
    label: "Upgrade",
    title: "Applies at once, with the difference prorated",
    body: "Unused time on the old plan is credited, the new plan is charged for the rest of the period, and the renewal date stays where it was.",
    rows: [
      { k: "When", v: "Now, or at the term end if you set it" },
      { k: "Money", v: "Prorated, or not prorated, as you set" },
      { k: "Where", v: "Upgrade link, portal, dashboard or API" },
    ],
  },
  {
    key: "downgrade",
    label: "Downgrade",
    title: "Now or at the end of the term, by your rule",
    body: "You set the default timing for downgrades. Scheduled downgrades wait for the term end, so the customer keeps what they paid for.",
    rows: [
      { k: "When", v: "Now or at the term end" },
      { k: "Money", v: "Credit for unused time, or none" },
      { k: "Where", v: "Portal, dashboard or API" },
    ],
  },
  {
    key: "seats",
    label: "Add seats",
    title: "A new quantity on the same renewal",
    body: "The customer sees the prorated charge before they pay. Their entitlements follow the new seat count at once.",
    rows: [
      { k: "When", v: "Now" },
      { k: "Money", v: "The prorated difference for the rest of the period" },
      { k: "Where", v: "Upgrade link, portal, dashboard or API" },
    ],
  },
  {
    key: "remove",
    label: "Remove seats",
    title: "A smaller quantity, credited by your rule",
    body: "A lower seat count counts as a downgrade, so it follows the same timing and credit rule you set for downgrades.",
    rows: [
      { k: "When", v: "Now or at the term end" },
      { k: "Money", v: "Credit for unused time, or none" },
      { k: "Where", v: "Dashboard or API" },
    ],
  },
  {
    key: "cancel",
    label: "Cancel",
    title: "Now, or at the end of the period",
    body: "A cancellation can stop the subscription at once or let it run to the period end. Customers cancel in the portal only when you allow it.",
    rows: [
      { k: "When", v: "Now or at the period end" },
      { k: "Money", v: "Credit for unused time, by your rule" },
      { k: "Where", v: "Portal (if allowed), dashboard or API" },
    ],
  },
];

const matrix: { key: string; starter: boolean; growth: boolean; scale: boolean }[] = [
  { key: "sso", starter: false, growth: true, scale: true },
  { key: "api_access", starter: false, growth: true, scale: true },
  { key: "audit_log", starter: false, growth: false, scale: true },
];

const plans = [
  { k: "starter", name: "Starter" },
  { k: "growth", name: "Growth" },
  { k: "scale", name: "Scale" },
] as const;

const faq = [
  {
    label: "What is SaaS billing software?",
    content:
      "SaaS billing software charges your customers for their subscriptions: it keeps plans and prices, renews each subscription, prorates changes, issues invoices and collects payment. Two Minute Billing does that through your own payment gateway and tells your app what each customer paid for.",
  },
  {
    label: "Can I bill per seat?",
    content:
      "Yes. A per-unit price charges a fixed amount per seat, and tiered or volume prices get cheaper as a team grows. A change in seat count is prorated.",
  },
  {
    label: "Do you take a percentage of my revenue?",
    content:
      "No. Two Minute Billing Cloud is free up to a monthly billing limit, then a fixed monthly fee. Your gateway charges its own processing fees, as it does today.",
    link: { text: "a fixed monthly fee", to: "/pricing" },
  },
  {
    label: "Do downgrades apply at once?",
    content:
      "Downgrades apply at once or at the end of the term, as you set for your business. You also set whether unused time is credited; upgrades apply at once by default.",
  },
  {
    label: "Can a sales-led deal and a self-serve sign-up live in the same account?",
    content:
      "Yes. Both are ordinary subscriptions in the same business. One pays by card through checkout; the other gets invoices with terms.",
  },
  {
    label: "Is my plan matrix stored in billing or in my code?",
    content:
      "Your plan matrix lives in billing, not in your code. You define features once, attach them to each plan, and your app asks whether a subscription has a feature. A new plan is then a catalog change, not a deploy.",
  },
];

useMarketingSeo({
  title: "B2B SaaS billing software for seats",
  crumb: "SaaS",
  parents: [{ name: "Solutions", path: "/solutions" }],
  description:
    "SaaS billing software for per-seat plans, add-ons, free trials and usage, with proration, entitlements and net-terms invoices on your own gateway.",
  og: {
    headline: "SaaS billing software",
    title: "SaaS billing software for seats, add-ons and free trials",
    description: "Plans, seats, add-ons and entitlements on your own payment gateway.",
  },
  faq,
  offers,
});

const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);
const points = [
  "Per-seat plans, add-ons and usage on one renewal",
  "Your own payment gateway account, so the money goes straight to you",
  "Every feature is available in live mode, even when you pay nothing.",
];
const topics = {
  models: "the nine pricing models",
  renewal: "seats and add-ons on one renewal",
  changes: "upgrades and downgrades",
  access: "entitlements",
  sales: "invoices with net terms",
  metrics: "MRR and cohorts",
  cost: "what it costs",
  move: "moving from your current tool",
  faq: "the questions",
};
</script>

<template>
  <div class="sa">
    <!-- 1. Hero: the answer, the reason to start, the page's own picture -->
    <MkFold name="hero" surface="plain" job="hook" still class="mk-hero sa-top">
      <UContainer class="sa-hero">
        <div class="sa-hero-text">
          <MkBreadcrumbs />
          <MkByline class="mt-3" />
          <h1 class="mk-h1 mt-4 text-highlighted">
            SaaS billing software for seats, add-ons and free trials
          </h1>
          <p class="sa-lede">
            Two Minute Billing is SaaS billing software for B2B and self-serve SaaS teams. It bills
            <MkLink to="/product/subscriptions">per-seat plans</MkLink>, add-ons, free trials, usage
            and invoices with net terms through your own payment gateway, so payments settle in your
            account and your app reads what each customer paid for.
          </p>
          <ul class="sa-renews" aria-label="On one renewal">
            <li><UIcon name="i-lucide-layers" class="size-4" />Plan</li>
            <li><UIcon name="i-lucide-users" class="size-4" />Seats</li>
            <li><UIcon name="i-lucide-puzzle" class="size-4" />Add-ons</li>
            <li><UIcon name="i-lucide-gauge" class="size-4" />Usage</li>
          </ul>
          <div class="mt-7 flex flex-wrap items-start gap-x-3 gap-y-3">
            <MkCtaButton place="hero" :reason="reason" class="items-start" />
            <UButton
              to="/help/guides/customers-and-subscriptions"
              size="xl"
              color="neutral"
              variant="ghost"
            >
              Customers and subscriptions guide
            </UButton>
          </div>
        </div>
        <figure class="sa-hero-pic">
          <MkIllustration
            name="IllSaasHero"
            :width="600"
            :height="460"
            alt="A Growth plan with 25 seats. Your app asks whether the customer can have 20 seats, and the entitlement check answers allowed."
            eager
          />
          <figcaption>Example figures.</figcaption>
        </figure>
      </UContainer>
    </MkFold>

    <!-- 2. The pricing models, as a table an answer engine can lift -->
    <MkFold id="models" name="models" surface="tint" job="compare">
      <UContainer>
        <div class="sa-head">
          <h2 class="mk-h2 text-highlighted">
            Nine pricing models, and new plans without a deploy
          </h2>
          <p>
            Each price uses one model, in any interval and in each currency you sell in. Editing a
            price never reprices the customers already on it. The full field list is in
            <MkLink to="/help/developers/api-reference/catalog/create-a-price"
              >the create-a-price reference</MkLink
            >.
          </p>
        </div>
        <div
          class="mk-table-box sa-box"
          role="region"
          aria-label="Pricing models"
          tabindex="0"
          :data-checked="checked"
          data-source="/help/developers/api-reference/catalog/create-a-price"
        >
          <table class="sa-table">
            <caption>
              The nine pricing models, with an example and the invoice line each one makes
            </caption>
            <thead>
              <tr>
                <th scope="col">Model</th>
                <th scope="col">Example</th>
                <th scope="col">On the invoice</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="m in models" :key="m.name">
                <th scope="row">{{ m.name }}</th>
                <td>{{ m.example }}</td>
                <td>{{ m.line }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="sa-src">
          From the <code>model</code> field of our price API, checked
          <time v-if="checked" :datetime="checked">{{
            new Date(`${checked}T00:00:00Z`).toLocaleDateString("en-US", {
              dateStyle: "long",
              timeZone: "UTC",
            })
          }}</time
          >. Amounts in brackets are yours to set.
        </p>
      </UContainer>
    </MkFold>

    <!-- 3. Seats, add-ons, yearly plans and usage on one renewal -->
    <MkFold id="renewal" name="renewal" surface="plain" job="show">
      <UContainer class="sa-duo">
        <div class="sa-copy">
          <span class="mk-kicker">Seat-based billing</span>
          <h2 class="mk-h2 mt-3 text-highlighted">
            Seats, add-ons, yearly plans and usage on one renewal
          </h2>
          <p class="sa-p">
            A subscription holds the plan, its seat count, add-ons such as premium support, and a
            metered line for what the customer used. All of them renew on one date, on one invoice,
            with the tax worked out per line. Read how
            <MkLink to="/help/guides/customers-and-subscriptions"
              >subscription changes and proration</MkLink
            >
            work.
          </p>
          <ul class="mk-ticks sa-list">
            <li>Several prices on one product: monthly and yearly, in each currency</li>
            <li>Add-ons on the plan's renewal date, never a second invoice</li>
            <li>
              <span
                >Usage billed in arrears beside the fee, with
                <MkLink to="/solutions/usage">meters and rate cards</MkLink></span
              >
            </li>
          </ul>
        </div>
        <MkShot
          src="/product/fragments/subscription-items-2026-11-11"
          alt="A subscription with a Growth plan and two extra seats as an add-on, and the tax on the next renewal"
          :width="1339"
          :height="1134"
        />
      </UContainer>
    </MkFold>

    <!-- 4. Self-serve changes: the page's own tool -->
    <MkFold id="changes" name="changes" surface="geo-grid" job="show">
      <UContainer class="sa-duo sa-duo-tool">
        <div class="sa-copy">
          <span class="mk-kicker">Self-serve</span>
          <h2 class="mk-h2 mt-3 text-highlighted">
            From free trial to upgrade, without writing to you
          </h2>
          <p class="sa-p">
            Customers start a trial on your branded
            <MkLink to="/product/checkout-portal">hosted checkout and customer portal</MkLink>, then
            update their card, download invoices and change plans there. An upgrade link changes an
            existing subscription and shows the proration before they pay.
          </p>
          <p class="sa-p">
            Trials can start with or without a card; the
            <MkLink to="/help/developers/recipes/trials">free trial recipe</MkLink> shows both.
          </p>
        </div>
        <MkSolutionPicker
          param="change"
          legend="A customer wants to"
          hint="Select a change"
          look="rail"
          :options="changes"
          note="Timing and credit follow the plan-change rules you set for your business."
        />
      </UContainer>
    </MkFold>

    <!-- 5. Entitlements: the short answer; the code lives on the developers page -->
    <MkFold id="access" name="access" surface="tint" job="answer">
      <UContainer class="sa-duo">
        <div class="sa-copy">
          <span class="mk-kicker">Entitlements</span>
          <h2 class="mk-h2 mt-3 text-highlighted">How your app knows what a customer paid for</h2>
          <p class="sa-p">
            Each plan carries its features: a switch such as SSO, or a limit such as seats. Your app
            asks whether a subscription has a feature and gets a yes or no with the reason. Gate on
            the feature key, not the plan id, so a new plan never needs a deploy.
          </p>
          <p class="sa-p">
            One customer can get an exception, such as more seats, without a new plan. The request
            and response are on the
            <MkLink to="/solutions/developers">billing API page for developers</MkLink>.
          </p>
        </div>
        <figure class="sa-mxl">
          <figcaption>An example plan matrix. You set your own plans and features.</figcaption>
          <ul>
            <li v-for="m in matrix" :key="m.key">
              <code>{{ m.key }}</code>
              <span class="sa-mxl-plans">
                <span v-for="pl in plans" :key="pl.k" :class="m[pl.k] ? 'sa-on' : 'sa-off'">{{
                  pl.name
                }}</span>
              </span>
            </li>
          </ul>
        </figure>
      </UContainer>
    </MkFold>

    <!-- 6. Sales-led deals: the dark band -->
    <MkFold id="sales" name="sales" surface="dark" job="reassure" class="mk-band">
      <UContainer class="al-top sa-sales">
        <div>
          <span class="mk-kicker">Sales-led</span>
          <h2 class="mk-h2 mt-3">Invoices with net terms for sales-led deals</h2>
          <p class="sa-band-p">
            Larger accounts want invoices, terms and exceptions. They get them in the same business
            as your self-serve customers, without a second billing system. See
            <MkLink to="/product/invoicing">invoices with payment terms</MkLink>.
          </p>
        </div>
        <dl class="sa-sales-list">
          <div>
            <dt><UIcon name="i-lucide-file-clock" class="size-5" />Net terms</dt>
            <dd>
              Send the invoice with the terms you agreed, then record the transfer when it arrives.
            </dd>
          </div>
          <div>
            <dt><UIcon name="i-lucide-sliders-horizontal" class="size-5" />Exceptions</dt>
            <dd>
              Override one subscription's entitlements instead of inventing a plan for one deal.
            </dd>
          </div>
          <div>
            <dt><UIcon name="i-lucide-contact" class="size-5" />CRM</dt>
            <dd>
              Customers, subscriptions and prices flow to HubSpot contacts, companies, deals and
              products.
            </dd>
          </div>
        </dl>
      </UContainer>
    </MkFold>

    <!-- 7. MRR you can read -->
    <MkFold id="metrics" name="metrics" surface="plain" job="prove">
      <UContainer class="sa-duo sa-duo-flip">
        <MkShot
          src="/product/fragments/mrr-chart-2026-11-11"
          alt="The MRR trend over 30 days, with the change against the previous period"
          :width="1344"
          :height="1247"
        />
        <div class="sa-copy">
          <span class="mk-kicker">SaaS metrics</span>
          <h2 class="mk-h2 mt-3 text-highlighted">
            New, expansion, reactivation, contraction and churn MRR
          </h2>
          <p class="sa-p">
            Every month splits into new, expansion, reactivation, contraction and churned MRR, so a
            seat upgrade and a lost account never cancel out in one number. Cohorts group customers
            by sign-up month, and the cancellation reasons your team records sit beside them. See
            <MkLink to="/product/reporting">MRR and cohort reports</MkLink>.
          </p>
        </div>
      </UContainer>
    </MkFold>

    <!-- 8. What it costs -->
    <MkFold id="cost" name="cost" surface="tint" job="relief">
      <UContainer class="sa-cstack">
        <div class="sa-copy">
          <span class="mk-kicker">Pricing</span>
          <h2 class="mk-h2 mt-3 text-highlighted">A fixed monthly fee, never a share of revenue</h2>
          <p class="sa-p">
            Your fee rises only when you move into a higher billing range. Your gateway charges its
            own fees.
          </p>
        </div>
        <MkSolutionPlans currency="USD" caption="Two Minute Billing Cloud plans, billed monthly" />
      </UContainer>
    </MkFold>

    <!-- 9. Moving from another tool, and who it is not for -->
    <MkFold id="move" name="move" surface="geo-grid" job="reassure">
      <UContainer>
        <div class="sa-head">
          <span class="mk-kicker">Migration</span>
          <h2 class="mk-h2 mt-3 text-highlighted">
            Move from your current billing tool without billing anyone twice
          </h2>
        </div>
        <ol class="sa-steps">
          <li>
            <b>We move you</b>
            <p>On Cloud, our team moves your customers, plans and subscriptions for free.</p>
          </li>
          <li>
            <b>Or import it yourself</b>
            <p>
              <MkProse
                text="Upload CSV files in the dashboard, or run the open-source importer when you self-host. See [import your data](/help/guides/import-your-data)."
              />
            </p>
          </li>
          <li>
            <b>Renewals continue</b>
            <p>
              Each subscription renews from the end of its current term, not from the import date.
            </p>
          </li>
          <li>
            <b>Counts are checked</b>
            <p>A reconcile report compares customers, subscriptions and amounts on both sides.</p>
          </li>
        </ol>
        <p class="sa-notfor">
          <UIcon name="i-lucide-info" class="mt-0.5 size-5 shrink-0" />
          <span>
            Not for you if you want a vendor that sells as the merchant of record and files your tax
            returns. Two Minute Billing works on your own gateway: you stay the seller, and tax
            filing stays with you. Card data goes from the buyer to your gateway, as
            <MkLink to="/security">our security page</MkLink> explains.
          </span>
        </p>
      </UContainer>
    </MkFold>

    <!-- 10. FAQ: the numbered box, then the ask card -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="SaaS billing questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 11. Close -->
    <MkCta
      place="close"
      title="Bill your first seat-based plan"
      accent="seat-based plan"
      description="Create your plans and add-ons, subscribe a test customer, and upgrade them mid-period to see the proration. No real card is charged until you go live."
      shot="/product/subscriptions-2026-11-11"
      data-fold="close"
      data-surface="tint"
      data-job="act"
    />

    <MkKit
      title="Start billing seats and add-ons"
      :reason="reason"
      :points="points"
      :topics="topics"
    />
  </div>
</template>

<style scoped>
.sa-hero {
  display: grid;
  gap: 2.5rem;
  align-items: center;
}
@media (min-width: 1024px) {
  .sa-hero {
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
    gap: 3.5rem;
  }
}
.sa-hero-text {
  min-width: 0;
}
.sa-lede {
  margin-top: 1.25rem;
  max-width: 38rem;
  font-size: 1.125rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.sa-renews {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 1.25rem;
}
.sa-renews li {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.75rem;
  border-radius: 999px;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--ui-text-highlighted);
  box-shadow: 0 0 0 1px var(--mk-ring);
  background: var(--mk-card);
}
.sa-renews li + li::before {
  content: "+";
  margin-right: 0.25rem;
  color: var(--ui-text-dimmed);
}
.sa-hero-pic figcaption {
  margin-top: 0.5rem;
  text-align: right;
  font-size: 0.8125rem;
  color: var(--ui-text-dimmed);
}
.sa-hero-pic {
  min-width: 0;
  animation: sa-rise 0.7s cubic-bezier(0.2, 0.7, 0.2, 1) both;
}
@keyframes sa-rise {
  from {
    opacity: 0;
    transform: translateY(14px) scale(0.985);
  }
}
@media (prefers-reduced-motion: reduce) {
  .sa-hero-pic {
    animation: none;
  }
}
.sa-head {
  max-width: 46rem;
}
.sa-head p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.sa-box {
  margin-top: 2rem;
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}
.sa-table {
  width: 100%;
  min-width: 40rem;
  border-collapse: collapse;
  font-size: 0.9375rem;
}
.sa-table caption {
  padding: 0.875rem 1rem 0.25rem;
  text-align: left;
  font-size: 0.875rem;
  color: var(--ui-text-muted);
}
.sa-table th,
.sa-table td {
  padding: 0.625rem 1rem;
  text-align: left;
  vertical-align: top;
  border-bottom: 1px solid var(--ui-border-muted);
  color: var(--ui-text-muted);
}
.sa-table thead th {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--ui-text-dimmed);
}
.sa-table tbody th {
  position: sticky;
  left: 0;
  background: var(--mk-card);
  font-weight: 600;
  color: var(--ui-text-highlighted);
  white-space: nowrap;
}
.sa-table tbody tr:last-child > * {
  border-bottom: 0;
}
.sa-on {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.sa-off {
  color: var(--ui-text-dimmed);
}
.sa-mxl {
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}
.sa-mxl figcaption {
  padding: 0.875rem 1.25rem;
  border-bottom: 1px solid var(--ui-border);
  font-size: 0.875rem;
  color: var(--ui-text-muted);
}
.sa-mxl li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  padding: 0.75rem 1.25rem;
  border-bottom: 1px solid var(--ui-border-muted);
}
.sa-mxl li:last-child {
  border-bottom: 0;
}
.sa-mxl code {
  font-size: 0.875rem;
  color: var(--ui-text-highlighted);
}
.sa-mxl-plans {
  display: flex;
  gap: 0.375rem;
}
.sa-mxl-plans span {
  padding: 0.125rem 0.5rem;
  border-radius: 999px;
  font-size: 0.8125rem;
}
.sa-mxl-plans .sa-on {
  background: color-mix(in oklab, var(--mk-ok) 14%, transparent);
}
.sa-mxl-plans .sa-off {
  text-decoration: line-through;
}
.sa-src {
  margin-top: 0.75rem;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
.sa-duo {
  display: grid;
  gap: 2.5rem;
  align-items: center;
}
@media (min-width: 1024px) {
  .sa-duo {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 4rem;
  }
  .sa-duo-tool {
    grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr);
  }
}
.sa-duo > * {
  min-width: 0;
}
.sa-duo .sa-box {
  margin-top: 0;
}
.sa-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.sa-list {
  margin-top: 1.25rem;
  color: var(--ui-text);
}
.sa-sales {
  display: grid;
  gap: 2.5rem;
}
@media (min-width: 1024px) {
  .sa-sales {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
    gap: 4rem;
    align-items: center;
  }
}
.sa-band-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--mk-band-muted);
}
.sa-sales-list {
  display: grid;
  gap: 0;
  border-top: 1px solid var(--mk-band-line);
}
.sa-sales-list > div {
  display: grid;
  gap: 0.375rem;
  padding-block: 1.125rem;
  border-bottom: 1px solid var(--mk-band-line);
}
@media (min-width: 640px) {
  .sa-sales-list > div {
    grid-template-columns: 9rem minmax(0, 1fr);
    gap: 1.5rem;
  }
}
.sa-sales-list dt {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 600;
  color: var(--mk-band-text);
}
.sa-sales-list dd {
  color: var(--mk-band-muted);
  line-height: 1.6;
}
.sa-steps {
  display: grid;
  gap: 1.5rem;
  margin-top: 2.25rem;
  counter-reset: sa;
}
@media (min-width: 768px) {
  .sa-steps {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.sa-steps li {
  counter-increment: sa;
  padding-top: 1rem;
  border-top: 2px solid var(--ui-border);
}
.sa-steps li::before {
  content: counter(sa, decimal-leading-zero);
  display: block;
  margin-bottom: 0.5rem;
  font-family: "Geist Mono", ui-monospace, monospace;
  font-size: 0.8125rem;
  color: var(--ui-primary);
}
.sa-steps b {
  color: var(--ui-text-highlighted);
}
.sa-steps p {
  margin-top: 0.375rem;
  font-size: 0.9375rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.sa-notfor {
  display: flex;
  gap: 0.75rem;
  max-width: 52rem;
  margin-top: 2.5rem;
  padding: 1rem 1.25rem;
  border-radius: 0.75rem;
  font-size: 0.9375rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}

.sa-top {
  padding-block: 1.25rem 1rem;
}
@media (max-width: 639px) {
  .sa-renews {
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
.sa-cstack {
  display: grid;
  gap: 2rem;
}
.sa-cstack > * {
  min-width: 0;
  max-width: 44rem;
}
</style>
