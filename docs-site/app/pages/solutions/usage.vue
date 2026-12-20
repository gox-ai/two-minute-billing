<script setup lang="ts">
/**
 * Solution: usage-based billing on events. Meters and their eight aggregations, rate cards,
 * billing by timestamp with late usage at its own period's price, the usage customers see first,
 * cost and self-hosting. Figures: metering README and ingest.ts (500 a batch, 35 days, 12
 * decimals, group_by 5); the close delay from the meter-usage-events recipe. Credits and AI
 * pricing live on /solutions/ai-billing.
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

/** The eight meter aggregations, each with a small worked example (made-up events). */
const aggregations: SolutionOption[] = [
  {
    key: "sum",
    label: "Sum",
    title: "Sum adds every event's value",
    body: "For API calls, messages or gigabytes transferred: each event reports how many, and the period bills the total.",
    rows: [
      { k: "Events in the period", v: "120, 80 and 200 calls" },
      { k: "Billed quantity", v: "400 calls" },
    ],
  },
  {
    key: "count",
    label: "Count",
    title: "Count bills the number of events",
    body: "For discrete actions, such as a report run or a document signed, where each event is one unit.",
    rows: [
      { k: "Events in the period", v: "3 events" },
      { k: "Billed quantity", v: "3" },
    ],
  },
  {
    key: "max",
    label: "Max",
    title: "Max bills the peak",
    body: "For peak seats or peak storage: the highest value reported in the period.",
    rows: [
      { k: "Readings in the period", v: "40, 75 and 60 GB" },
      { k: "Billed quantity", v: "75 GB" },
    ],
  },
  {
    key: "min",
    label: "Min",
    title: "Min bills the lowest value",
    body: "For a committed floor: the lowest value reported in the period.",
    rows: [
      { k: "Readings in the period", v: "40, 75 and 60 GB" },
      { k: "Billed quantity", v: "40 GB" },
    ],
  },
  {
    key: "average",
    label: "Average",
    title: "Average bills the mean of the readings",
    body: "For average concurrent use, such as open connections sampled through the period.",
    rows: [
      { k: "Readings in the period", v: "40, 75 and 60" },
      { k: "Billed quantity", v: "58.33" },
    ],
  },
  {
    key: "last",
    label: "Last",
    title: "Last bills the closing value",
    body: "For a gauge you report now and then, such as a plan's stored records: the value at the end of the period.",
    rows: [
      { k: "Readings in the period", v: "40, 75 and 60 GB" },
      { k: "Billed quantity", v: "60 GB" },
    ],
  },
  {
    key: "unique",
    label: "Unique",
    title: "Unique bills distinct keys",
    body: "For monthly active users: each user id counts once, however many events it sends.",
    rows: [
      { k: "User ids in the period", v: "ana, ben, ana, chi" },
      { k: "Billed quantity", v: "3 users" },
    ],
  },
  {
    key: "time-weighted",
    label: "Time-weighted",
    title: "Time-weighted bills a level over time",
    body: "For GB-hours or instance-days: the level times how long it held, by the hour or the day.",
    rows: [
      { k: "Level in the period", v: "10 GB for 12 hours, then 20 GB for 12 hours" },
      { k: "Billed quantity", v: "360 GB-hours" },
    ],
  },
];

const rateRows = [
  {
    name: "A rate per combination",
    what: "Group events by up to 5 properties, such as region or plan tier, and price each combination. A default rate bills any combination you did not list.",
  },
  {
    name: "Tiered and volume",
    what: "The rate falls as the quantity grows, by tier or for the whole quantity.",
  },
  { name: "Free units", what: "Units included each period come off before the rate applies." },
  {
    name: "Sub-cent rates",
    what: "Rates to 12 decimal places, rounded once on each invoice line.",
  },
  {
    name: "Your own customer ids",
    what: "Name the customer by a workspace or account id your app already has.",
  },
];

const portalBars = [30, 42, 38, 55, 60, 66, 72, 80, 86];

const faq = [
  {
    label: "What is usage-based billing?",
    content:
      "Usage-based billing charges for what a customer used in the period, such as API calls, gigabytes or tokens, often next to a fixed plan fee. The fee and the usage can share one invoice.",
  },
  {
    label: "Is usage-based billing the same as metered or consumption billing?",
    content:
      "Yes. Metered billing, consumption billing and usage-based billing name the same model: a meter counts what was used, and the period bills it at your rates.",
  },
  {
    label: "What if usage arrives late?",
    content:
      "Late usage still bills. It goes on the next invoice as its own line, dated to its own period and at that period's price. Events can be up to 35 days old.",
  },
  {
    label: "Can I correct usage after I send it?",
    content:
      "Yes, until the invoice for its period is finalized: void the event and send a new one. After that, issue a credit note.",
  },
  {
    label: "Does usage count toward MRR?",
    content:
      "No. MRR is committed recurring revenue, so including usage would make it move with consumption. Invoices and transactions show the full total.",
  },
  {
    label: "How long do you keep usage events?",
    content:
      "Usage events stay online for 25 months. After that they move to an archive, and the billed totals stay on the invoices.",
  },
  {
    label: "Can I self-host usage billing?",
    content:
      "Yes. Two Minute Billing is open source under AGPL-3.0, with every feature, so you can run usage billing on your own servers.",
    link: { text: "open source", to: "/open-source" },
  },
];

useMarketingSeo({
  title: "Usage-based billing software",
  crumb: "Usage-based billing",
  parents: [{ name: "Solutions", path: "/solutions" }],
  description:
    "Usage-based billing software: meters with eight ways to count, a rate card per combination, and late usage billed at its own period's price, with the fee.",
  og: {
    headline: "Usage-based billing software",
    title: "Usage-based billing software for what customers use",
    description: "Meters, rate cards and late usage, on one invoice with the plan fee.",
  },
  faq,
  offers,
});

const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);
const points = [
  "Meters, rate cards and late usage, on one invoice with the fee",
  "Your own payment gateway account, so the money goes straight to you",
  "Every feature is available in live mode, even when you pay nothing.",
];
const topics = {
  meters: "how meters count usage",
  rates: "rate cards and tiers",
  invoice: "late usage",
  visible: "what customers see",
  flow: "from an event to an invoice",
  cost: "what it costs",
  faq: "the questions",
};
</script>

<template>
  <div class="ub">
    <!-- 1. Hero -->
    <MkFold name="hero" surface="plain" job="hook" still class="mk-hero ub-top">
      <UContainer class="ub-hero">
        <div class="ub-hero-text">
          <MkBreadcrumbs />
          <MkByline class="mt-3" />
          <h1 class="mk-h1 mt-4 text-highlighted">
            Usage-based billing software for what customers use
          </h1>
          <p class="ub-lede">
            Two Minute Billing is usage-based billing software for SaaS, API and AI businesses that
            charge for what customers use, such as API calls, storage, messages or tokens. Your app
            sends <MkLink to="/help/developers/recipes/meter-usage-events">usage events</MkLink>,
            meters count them, a rate card prices them, and the usage lands on the same invoice as
            the plan fee, collected through your own payment gateway.
          </p>
          <ol class="ub-path" aria-label="How usage becomes an invoice line">
            <li><span class="ub-path-k">Event</span><code>api_calls +120</code></li>
            <li><span class="ub-path-k">Meter</span><code>sum</code></li>
            <li><span class="ub-path-k">Invoice</span><code>usage line</code></li>
          </ol>
          <div class="mt-7 flex flex-wrap items-start gap-x-3 gap-y-3">
            <MkCtaButton place="hero" :reason="reason" class="items-start" />
            <UButton
              to="/help/developers/recipes/meter-usage-events"
              size="xl"
              color="neutral"
              variant="ghost"
            >
              Meter usage events recipe
            </UButton>
          </div>
        </div>
        <figure class="ub-hero-pic">
          <MkIllustration
            name="IllUsageHero"
            :width="600"
            :height="460"
            alt="An example: API calls in November at a per-call rate, billed in arrears next to the plan fee on one invoice."
            eager
          />
          <figcaption>Example figures.</figcaption>
        </figure>
      </UContainer>
    </MkFold>

    <!-- 2. Meters: the page's own tool -->
    <MkFold id="meters" name="meters" surface="tint" job="show">
      <UContainer class="ub-stack">
        <div class="ub-head">
          <span class="mk-kicker">Meters</span>
          <h2 class="mk-h2 mt-3 text-highlighted">Count usage the way you price it</h2>
          <p class="ub-p">
            A meter says which events to count and how: eight aggregations, from a plain sum to a
            level held over time. Filters keep events out of a meter, and a meter can group events
            by up to 5 properties. The
            <MkLink to="/help/guides/usage-and-ai-billing/meters-and-rate-cards"
              >meters and rate cards guide</MkLink
            >
            sets one up in the dashboard.
          </p>
        </div>
        <MkSolutionPicker
          param="count"
          legend="Count usage by"
          hint="Select a way to count"
          :options="aggregations"
          note="Example events. The billed quantity is what the rate card prices."
        />
      </UContainer>
    </MkFold>

    <!-- 3. Rate cards: the table an answer engine can lift -->
    <MkFold id="rates" name="rates" surface="plain" job="compare">
      <UContainer class="ub-stack">
        <div class="ub-head">
          <span class="mk-kicker">Rate cards</span>
          <h2 class="mk-h2 mt-3 text-highlighted">
            A price per region or model, falling with volume
          </h2>
          <p class="ub-p">
            A rate card prices what the meter counted. The rate can differ by any property you group
            by and fall as the quantity grows. The
            <MkLink to="/help/guides/usage-and-ai-billing/usage-pricing"
              >usage pricing guide</MkLink
            >
            walks through each option.
          </p>
        </div>
        <div>
          <div
            class="mk-table-box ub-box"
            role="region"
            aria-label="Rate card options"
            tabindex="0"
            :data-checked="checked"
            data-source="/help/guides/usage-and-ai-billing/meters-and-rate-cards"
          >
            <table class="ub-table">
              <caption>
                What a rate card can do
              </caption>
              <thead>
                <tr>
                  <th scope="col">Option</th>
                  <th scope="col">What it does</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in rateRows" :key="r.name">
                  <th scope="row">{{ r.name }}</th>
                  <td>{{ r.what }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="ub-src">
            From our metering engine and its guide, checked
            <time :datetime="checked">{{ checkedText }}</time
            >.
          </p>
        </div>
      </UContainer>
    </MkFold>

    <!-- 4. One invoice for the fee, the usage and anything late -->
    <MkFold id="invoice" name="invoice" surface="dark" job="reassure" class="mk-band">
      <UContainer class="al-top ub-duo">
        <div class="ub-copy">
          <span class="mk-kicker">Periods and late data</span>
          <h2 class="mk-h2 mt-3">The timestamp decides the period</h2>
          <p class="ub-band-p">
            Each event bills in the period of its own timestamp. An event that arrives after its
            period closed bills on the next invoice as its own line, at that period's price.
          </p>
          <p class="ub-band-p">
            Events can be up to 35 days old. A wrong event can be voided until its invoice is
            finalized; after that, a credit note corrects it. See
            <MkLink to="/help/developers/recipes/meter-usage-events">when usage bills</MkLink>.
          </p>
        </div>
        <figure class="ub-inv">
          <figcaption class="ub-inv-head">An example renewal invoice</figcaption>
          <ul>
            <li><span>Plan fee, the period that starts</span><span class="ub-amt">[fee]</span></li>
            <li><span>Usage, the period that ended</span><span class="ub-amt">[usage]</span></li>
            <li>
              <span>
                Usage from an earlier period
                <small>Arrived late · billed at that period's price</small>
              </span>
              <span class="ub-amt">[late usage]</span>
            </li>
            <li class="ub-inv-total">
              <span>Total, with tax and credit applied</span><span class="ub-amt">[total]</span>
            </li>
          </ul>
        </figure>
      </UContainer>
    </MkFold>

    <!-- 5. Customers see usage before the bill -->
    <MkFold id="visible" name="visible" surface="tint" job="relief">
      <UContainer class="al-top ub-duo ub-duo-flip">
        <figure
          class="ub-portal"
          role="img"
          aria-label="An example of the customer portal's usage page: usage so far by day, with the projected total for the period"
        >
          <div class="ub-portal-head">
            <span>Customer portal · Usage</span>
            <UBadge color="neutral" variant="subtle">Projected total</UBadge>
          </div>
          <p class="ub-portal-t">Storage this month</p>
          <div class="ub-bars" aria-hidden="true">
            <i
              v-for="(h, i) in portalBars"
              :key="i"
              :class="{ soon: i >= 6 }"
              :style="{ height: `${h}%` }"
            />
          </div>
          <dl class="ub-portal-rows">
            <div>
              <dt>Shown</dt>
              <dd>Usage so far, by day</dd>
            </div>
            <div>
              <dt>Projected</dt>
              <dd>The total at the period end</dd>
            </div>
            <div>
              <dt>Alerts</dt>
              <dd>At the thresholds you set</dd>
            </div>
          </dl>
          <p class="ub-portal-note">
            Example. Solid bars are usage so far; light bars, the projection.
          </p>
        </figure>
        <div class="ub-copy">
          <span class="mk-kicker">No surprises</span>
          <h2 class="mk-h2 mt-3 text-highlighted">Usage your customers see before the bill</h2>
          <p class="ub-p">
            The customer portal shows usage so far, by day, and the projected total for the period.
            Alerts warn at a threshold, a
            <MkLink to="/help/developers/recipes/spend-limits-and-auto-top-up">spend limit</MkLink>
            can stop usage, and a large balance can be invoiced early instead of at month end.
            Credits and spend limits for AI products are on the
            <MkLink to="/solutions/ai-billing">AI billing page</MkLink>.
          </p>
        </div>
      </UContainer>
    </MkFold>

    <!-- 6. From an event to a paid invoice -->
    <MkFold id="flow" name="flow" surface="geo-grid" job="show">
      <UContainer>
        <div class="ub-head">
          <span class="mk-kicker">How it works</span>
          <h2 class="mk-h2 mt-3 text-highlighted">From an event to a paid invoice</h2>
        </div>
        <ol class="ub-steps">
          <li>
            <UIcon name="i-lucide-activity" class="ub-step-ico" />
            <b>You send events</b>
            <p>As they happen, up to 500 in one request, keyed so a retry never counts twice.</p>
          </li>
          <li>
            <UIcon name="i-lucide-gauge" class="ub-step-ico" />
            <b>Meters count them</b>
            <p>Per customer and per combination, through the whole period.</p>
          </li>
          <li>
            <UIcon name="i-lucide-timer" class="ub-step-ico" />
            <b>The period closes</b>
            <p>About 6 minutes after it ends, or after a grace window you set for late senders.</p>
          </li>
          <li>
            <UIcon name="i-lucide-credit-card" class="ub-step-ico" />
            <b>Your gateway collects</b>
            <p>
              With discounts, tax and credit applied, on any of the
              <MkLink to="/integrations">supported payment gateways</MkLink>.
            </p>
          </li>
        </ol>
      </UContainer>
    </MkFold>

    <!-- 7. What it costs, and running it yourself -->
    <MkFold id="cost" name="cost" surface="tint" job="relief">
      <UContainer class="ub-cstack">
        <div class="ub-copy">
          <span class="mk-kicker">Pricing</span>
          <h2 class="mk-h2 mt-3 text-highlighted">A fixed monthly fee for your billing range</h2>
          <p class="ub-p">
            Your fee rises only when you move into a higher billing range. We never take a share of
            your revenue.
          </p>
          <p class="ub-selfhost">
            <UIcon name="i-lucide-server" class="mt-0.5 size-5 shrink-0" />
            <span>
              Or run it on your own servers: the
              <MkLink to="/open-source">open-source edition</MkLink> has every feature, under
              AGPL-3.0.
            </span>
          </p>
        </div>
        <MkSolutionPlans currency="USD" caption="Two Minute Billing Cloud plans, billed monthly" />
      </UContainer>
    </MkFold>

    <!-- 8. FAQ -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="Usage-based billing questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 9. Close -->
    <MkCta
      place="close"
      title="Bill your first metered plan"
      accent="metered plan"
      description="Create a meter, price it, and see the usage on an invoice."
      :secondary="{ label: 'Developers', to: '/solutions/developers' }"
      shot="/product/subscriptions-2026-11-11"
      data-fold="close"
      data-surface="tint"
      data-job="act"
    />

    <MkKit
      title="Start billing what customers use"
      :reason="reason"
      :points="points"
      :topics="topics"
    />
  </div>
</template>

<style scoped>
.ub-hero {
  display: grid;
  gap: 2.5rem;
  align-items: center;
}
@media (min-width: 1024px) {
  .ub-hero {
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
    gap: 3.5rem;
  }
}
.ub-hero-text,
.ub-hero-pic {
  min-width: 0;
}
.ub-hero-pic figcaption {
  margin-top: 0.5rem;
  text-align: right;
  font-size: 0.8125rem;
  color: var(--ui-text-dimmed);
}
.ub-hero-pic {
  animation: ub-slide 0.8s cubic-bezier(0.2, 0.7, 0.2, 1) both;
}
@keyframes ub-slide {
  from {
    opacity: 0;
    transform: translateX(18px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .ub-hero-pic {
    animation: none;
  }
}
.ub-lede {
  margin-top: 1.25rem;
  max-width: 38rem;
  font-size: 1.125rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.ub-path {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-top: 1.25rem;
}
.ub-path li {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.8125rem;
}
.ub-path li + li::before {
  content: "→";
  color: var(--ui-text-dimmed);
}
.ub-path-k {
  color: var(--ui-text-muted);
}
.ub-path code {
  padding: 0.125rem 0.5rem;
  border-radius: 0.375rem;
  font-size: 0.8125rem;
  color: var(--ui-text-highlighted);
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}
.ub-head {
  max-width: 46rem;
}
.ub-duo {
  display: grid;
  gap: 2.5rem;
  align-items: center;
}
@media (min-width: 1024px) {
  .ub-duo {
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    gap: 4rem;
  }
}
.ub-duo > * {
  min-width: 0;
}
.ub-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.ub-band-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--mk-band-muted);
}
.ub-box {
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}
.ub-table {
  width: 100%;
  min-width: 30rem;
  border-collapse: collapse;
  font-size: 0.9375rem;
}
.ub-table caption {
  padding: 0.875rem 1rem 0.25rem;
  text-align: left;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.ub-table th,
.ub-table td {
  padding: 0.625rem 1rem;
  text-align: left;
  vertical-align: top;
  border-bottom: 1px solid var(--ui-border-muted);
  color: var(--ui-text-muted);
}
.ub-table thead th {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--ui-text-dimmed);
}
.ub-table tbody th {
  position: sticky;
  left: 0;
  background: var(--mk-card);
  font-weight: 600;
  color: var(--ui-text-highlighted);
  white-space: nowrap;
}
.ub-table tbody tr:last-child > * {
  border-bottom: 0;
}
.ub-src {
  margin-top: 0.75rem;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
.ub-inv {
  border-radius: 0.75rem;
  border: 1px solid var(--mk-band-line);
  background: rgb(255 255 255 / 0.03);
}
.ub-inv-head {
  padding: 0.875rem 1.25rem;
  border-bottom: 1px solid var(--mk-band-line);
  font-size: 0.8125rem;
  color: var(--mk-band-muted);
}
.ub-inv li {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.875rem 1.25rem;
  border-bottom: 1px solid var(--mk-band-line);
  color: var(--mk-band-text);
}
.ub-inv li:last-child {
  border-bottom: 0;
}
.ub-inv small {
  display: block;
  margin-top: 0.125rem;
  font-size: 0.8125rem;
  color: var(--mk-band-muted);
}
.ub-inv-total {
  font-weight: 600;
}
.ub-amt {
  font-family: "Geist Mono", ui-monospace, monospace;
  font-size: 0.875rem;
  white-space: nowrap;
}
.ub-portal {
  padding: 1.25rem;
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}
.ub-portal-head {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
.ub-portal-t {
  margin-top: 0.5rem;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.ub-bars {
  display: flex;
  align-items: flex-end;
  gap: 0.375rem;
  height: 4.5rem;
  margin-top: 1rem;
}
.ub-bars i {
  flex: 1;
  border-radius: 0.25rem;
  background: var(--mk-cyan);
}
.ub-bars i.soon {
  background: var(--mk-cyan-soft);
}
.ub-portal-rows {
  margin-top: 1rem;
  border-top: 1px solid var(--ui-border);
}
.ub-portal-rows > div {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  padding-block: 0.5rem;
  border-bottom: 1px solid var(--ui-border-muted);
  font-size: 0.875rem;
}
.ub-portal-rows dt {
  color: var(--ui-text-muted);
}
.ub-portal-rows dd {
  color: var(--ui-text-highlighted);
}
.ub-stack {
  display: grid;
  gap: 2rem;
}
.ub-stack > * {
  min-width: 0;
  max-width: 56rem;
}
.ub-portal-note {
  margin-top: 0.75rem;
  font-size: 0.8125rem;
  color: var(--ui-text-dimmed);
}
@media (min-width: 1024px) {
  .ub-duo-flip > :first-child {
    order: 0;
  }
}
.ub-steps {
  display: grid;
  gap: 1.25rem;
  margin-top: 2.25rem;
}
@media (min-width: 768px) {
  .ub-steps {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.ub-steps li {
  position: relative;
  padding: 1.25rem;
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
  transition: transform 0.2s ease;
}
.ub-steps li:hover {
  transform: translateY(-2px);
}
.ub-step-ico {
  display: block;
  width: 1.5rem;
  height: 1.5rem;
  margin-bottom: 0.75rem;
  color: var(--ui-primary);
}
.ub-steps b {
  color: var(--ui-text-highlighted);
}
.ub-steps p {
  margin-top: 0.375rem;
  font-size: 0.9375rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.ub-selfhost {
  display: flex;
  gap: 0.75rem;
  margin-top: 1.5rem;
  padding: 0.875rem 1rem;
  border-radius: 0.75rem;
  font-size: 0.9375rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}

.ub-top {
  padding-block: 1.25rem 1rem;
}
@media (max-width: 639px) {
  .ub-path {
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
.ub-cstack {
  display: grid;
  gap: 2rem;
}
.ub-cstack > * {
  min-width: 0;
  max-width: 44rem;
}
</style>
