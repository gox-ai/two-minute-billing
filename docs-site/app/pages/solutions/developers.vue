<script setup lang="ts">
/**
 * Solution: the subscription billing API, for developers building billing into a product. What
 * an app gets: plan-driven feature access, one integration for every gateway, usage, analytics,
 * test then live, self-hosting and cost. Requests follow the generated API reference (path
 * placeholders, never real ids). Gateway names come from data/gateways.json.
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

const gateways = gatewayData.gateways.map((g) => g.name);
const gatewayCount = gateways.length;

const calls: SolutionOption[] = [
  {
    key: "check",
    label: "Check a feature",
    title: "Can this subscription add 3 seats?",
    body: "One GET answers yes or no, with the granted value and the reason.",
    code: `GET /v1/businesses/{biz}/subscriptions/{sub}/entitlements/seats/check?required=3

{
  "object": "entitlement_check",
  "feature_key": "seats",
  "entitled": true,
  "value": "10",
  "required": 3,
  "reason": "within_limit"
}`,
  },
  {
    key: "usage",
    label: "Record usage",
    title: "Send what a customer used, as it happens",
    body: "A key makes a retry safe; the timestamp decides the billing period.",
    code: `POST /v1/businesses/{biz}/usage_events

{
  "key": "{your event id}",
  "customer": "{your workspace id}",
  "event_name": "api_calls",
  "properties": { "calls": 120 }
}`,
  },
  {
    key: "mrr",
    label: "Read MRR",
    title: "The figures the dashboard shows, by API",
    body: "Ask for one or more measures; the answer says when it was computed.",
    code: `POST /v1/analytics/query

{
  "queries": [{ "measure": "mrr", "currency": "USD" }]
}

→ { "object": "analytics_batch", "as_of": "{time}", "data": [ … ] }`,
  },
];

/** The reasons the entitlement check can give (`reason` in the API reference). */
const reasons = [
  { code: "granted", means: "A switch feature is on for the plan" },
  { code: "within_limit", means: "The amount you asked about fits the limit" },
  { code: "over_limit", means: "The amount would go past the limit" },
  { code: "unlimited", means: "The plan sets no limit" },
  { code: "switch_off", means: "The feature is on the plan but turned off" },
  { code: "not_granted", means: "The plan does not include the feature" },
];

const faq = [
  {
    label: "Do I have to use the dashboard?",
    content:
      "No. Every screen in the dashboard is also an endpoint, so anything you can do there, you can do by API.",
  },
  {
    label: "Which payment gateways can I use?",
    content: `${gatewayCount} gateways, each on the business's own account. The integrations page lists them with the methods each one takes.`,
    link: { text: "The integrations page", to: "/integrations" },
  },
  {
    label: "Can I run it on my own servers?",
    content:
      "Yes. Two Minute Billing is open source, and the self-hosted edition has every billing feature.",
  },
  {
    label: "How do I test before real money moves?",
    content:
      "Use a test business with test cards for each gateway. Build and check everything there, then copy your catalog to live.",
  },
];

useMarketingSeo({
  title: "Subscription billing API for developers",
  crumb: "Developers",
  parents: [{ name: "Solutions", path: "/solutions" }],
  description: `Subscription billing API for developers: check plan limits from your app, record usage, read MRR, and charge through ${gatewayCount} gateways with one integration.`,
  og: {
    headline: "Subscription billing API",
    title: "Subscription billing API for developers",
    description: `Plan limits, usage, analytics and ${gatewayCount} gateways behind one API.`,
  },
  faq,
  offers,
});

const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);
const points = [
  "Every dashboard screen is also an endpoint",
  "Plan limits your app reads, so pricing changes need no deploy",
  `One integration for ${gatewayCount} payment gateways`,
];
const topics = {
  calls: "what a call looks like",
  access: "gating features",
  gateways: "gateways",
  usage: "sending usage",
  numbers: "the analytics API",
  test: "test, then live",
  cost: "what it costs",
  faq: "the questions",
};
</script>

<template>
  <div class="dv">
    <!-- 1. Hero -->
    <MkFold name="hero" surface="plain" job="hook" still class="mk-hero dv-top">
      <UContainer class="dv-hero">
        <div class="dv-hero-text">
          <MkBreadcrumbs />
          <MkByline class="mt-3" />
          <h1 class="mk-h1 mt-4 text-highlighted">Subscription billing API for developers</h1>
          <p class="dv-lede">
            Two Minute Billing is a subscription billing API for developers who build billing into
            their product. Every dashboard screen is also an endpoint: check plan limits from your
            app, record usage as it happens, read MRR by API, and charge through the
            <MkLink to="/integrations">payment gateway each business already uses</MkLink>, with one
            integration for all {{ gatewayCount }}.
          </p>
          <p class="dv-call">
            <code>GET …/entitlements/seats/check</code>
            <span aria-hidden="true">→</span>
            <code>"entitled": true</code>
          </p>
          <div class="mt-7 flex flex-wrap items-start gap-x-3 gap-y-3">
            <MkCtaButton place="hero" :reason="reason" class="items-start" />
            <UButton to="/help/developers/api-reference" size="xl" color="neutral" variant="ghost">
              API reference
            </UButton>
          </div>
        </div>
        <figure class="dv-hero-pic">
          <MkIllustration
            name="IllDevelopersHero"
            :width="600"
            :height="460"
            alt="Your app asks whether a customer can add 3 seats, and the answer is allowed, with 10 seats on the plan."
            eager
          />
          <figcaption>Example figures.</figcaption>
        </figure>
      </UContainer>
    </MkFold>

    <!-- 2. What a call looks like: the page's own tool -->
    <MkFold id="calls" name="calls" surface="tint" job="show">
      <UContainer class="dv-duo">
        <div class="dv-copy">
          <span class="mk-kicker">The API</span>
          <h2 class="mk-h2 mt-3 text-highlighted">What a call looks like</h2>
          <p class="dv-p">
            Three calls cover most of what an app needs from billing. Every request and response,
            with each field, is in the
            <MkLink to="/help/developers/api-reference">REST API reference</MkLink>, and the
            <MkLink to="/help/developers/getting-started/quickstart">developer quickstart</MkLink>
            goes from sign-up to a first subscription.
          </p>
        </div>
        <MkSolutionPicker
          param="call"
          legend="Your app wants to"
          hint="Select a call"
          :options="calls"
          note="Values in braces are yours."
        />
      </UContainer>
    </MkFold>

    <!-- 3. Gate features from the plan: the reasons as a table -->
    <MkFold id="access" name="access" surface="plain" job="answer">
      <UContainer class="al-top dv-duo">
        <div class="dv-copy">
          <span class="mk-kicker">Feature access</span>
          <h2 class="mk-h2 mt-3 text-highlighted">Keep plan limits out of your code</h2>
          <p class="dv-p">
            Define features once, as a switch, a number of seats or a metered amount, and grant them
            per plan. An upgrade changes access the moment it applies.
          </p>
          <p class="dv-p">
            One subscription can get an override without a new plan, and each answer says why, so
            your app can show the right message. The
            <MkLink to="/help/developers/api-reference/entitlements">entitlement endpoints</MkLink>
            list every field; the plan side is on the
            <MkLink to="/solutions/saas">SaaS billing software page</MkLink>.
          </p>
        </div>
        <div>
          <div
            class="mk-table-box dv-box"
            role="region"
            aria-label="Entitlement check reasons"
            tabindex="0"
            :data-checked="checked"
            data-source="/help/developers/api-reference/entitlements/check-entitlement-for-a-subscription"
          >
            <table class="dv-table">
              <caption>
                The reasons an entitlement check gives
              </caption>
              <thead>
                <tr>
                  <th scope="col">reason</th>
                  <th scope="col">What it means</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in reasons" :key="r.code">
                  <th scope="row">
                    <code>{{ r.code }}</code>
                  </th>
                  <td>{{ r.means }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="dv-src">
            From the check-entitlement API reference, generated from our OpenAPI file.
          </p>
        </div>
      </UContainer>
    </MkFold>

    <!-- 4. One integration for every gateway: the dark band -->
    <MkFold id="gateways" name="gateways" surface="dark" job="reassure" class="mk-band">
      <UContainer class="dv-gwstack">
        <div>
          <span class="mk-kicker">Payments</span>
          <h2 class="mk-h2 mt-3">One integration for every gateway</h2>
          <p class="dv-band-p">
            Write the payment flow once. Each business adds its own gateway account, payments settle
            there, and each charge goes to the account that takes its currency. Cards, wallets and
            bank debits come through the same API; the
            <MkLink to="/integrations">gateway integrations list</MkLink> shows what each one takes.
          </p>
        </div>
        <ul class="dv-gw-list" :aria-label="`${gatewayCount} payment gateways`">
          <li v-for="g in gateways" :key="g">{{ g }}</li>
        </ul>
      </UContainer>
    </MkFold>

    <!-- 5. Usage as it happens -->
    <MkFold id="usage" name="usage" surface="plain" job="show">
      <UContainer class="al-top dv-usage">
        <div class="dv-copy">
          <span class="mk-kicker">Usage</span>
          <h2 class="mk-h2 mt-3 text-highlighted">Send usage as it happens, and it bills</h2>
          <p class="dv-p">
            Send events one at a time or up to 500 in one request. The timestamp decides the period,
            so a late record bills in the right month. A wrong record can be voided until an invoice
            carries it. Meters and rate cards are on the
            <MkLink to="/solutions/usage">usage-based billing page</MkLink>.
          </p>
        </div>
        <ul class="mk-ticks dv-list">
          <li>Meters such as sum, count, peak, unique, last and time-weighted</li>
          <li>Your own customer ids, such as a workspace id</li>
          <li>Usage so far, on demand, to show customers in your app</li>
          <li>A retry with the same key never counts twice</li>
        </ul>
      </UContainer>
    </MkFold>

    <!-- 6. Your numbers in your tools -->
    <MkFold id="numbers" name="numbers" surface="tint" job="prove">
      <UContainer class="al-top dv-duo">
        <div class="dv-copy">
          <span class="mk-kicker">Analytics API</span>
          <h2 class="mk-h2 mt-3 text-highlighted">Read MRR in your own warehouse</h2>
          <p class="dv-p">
            One endpoint returns MRR, ARR, churn, retention and receivables: the same figures the
            dashboard shows. The
            <MkLink to="/help/developers/api-reference/analytics">analytics endpoints</MkLink>
            take one or more measures in a batch.
          </p>
        </div>
        <dl class="dv-spec">
          <div>
            <dt>Currencies</dt>
            <dd>Per currency; dollars and euros are never added together</dd>
          </div>
          <div>
            <dt>Cuts</dt>
            <dd>By plan, country, currency or business</dd>
          </div>
          <div>
            <dt>Freshness</dt>
            <dd>Each answer carries when it was computed</dd>
          </div>
        </dl>
      </UContainer>
    </MkFold>

    <!-- 7. Test, then live -->
    <MkFold id="test" name="test" surface="geo-grid" job="reassure">
      <UContainer>
        <div class="dv-head">
          <span class="mk-kicker">How it works</span>
          <h2 class="mk-h2 mt-3 text-highlighted">Build in a test business, then go live</h2>
        </div>
        <ol class="dv-steps">
          <li>
            <b>Model plans and features</b>
            <p>In a test business, in the dashboard or by API.</p>
          </li>
          <li>
            <b>Connect your app</b>
            <p>Check entitlements and send usage.</p>
          </li>
          <li>
            <b>Test each gateway</b>
            <p>Test cards for declines, expired cards and 3-D Secure.</p>
          </li>
          <li>
            <b>Go live</b>
            <p>Copy your catalog to live, with a preview of each change.</p>
          </li>
        </ol>
      </UContainer>
    </MkFold>

    <!-- 8. What it costs, and running it yourself -->
    <MkFold id="cost" name="cost" surface="tint" job="relief">
      <UContainer class="dv-cstack">
        <div class="dv-copy">
          <span class="mk-kicker">Pricing</span>
          <h2 class="mk-h2 mt-3 text-highlighted">Every endpoint on every plan</h2>
          <p class="dv-p">
            There is no API tier: the Free plan has the same endpoints as the largest. Cloud has a
            fixed monthly fee, never a share of revenue. To run it yourself, the
            <MkLink to="/open-source">AGPL-3.0 source code</MkLink> has every feature.
          </p>
        </div>
        <MkSolutionPlans currency="USD" caption="Two Minute Billing Cloud plans, billed monthly" />
      </UContainer>
    </MkFold>

    <!-- 9. FAQ -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="Billing API questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 10. Close -->
    <MkCta
      place="close"
      title="Bill your first customer from the API"
      accent="from the API"
      description="Create an API key, model a plan with a feature, and check it from your app."
      :secondary="{ label: 'API reference', to: '/help/developers/api-reference' }"
      shot="/product/subscriptions-2026-11-11"
      data-fold="close"
      data-surface="tint"
      data-job="act"
    />

    <MkKit
      title="Build billing into your product"
      :reason="reason"
      :points="points"
      :topics="topics"
    />
  </div>
</template>

<style scoped>
.dv-hero {
  display: grid;
  gap: 2.5rem;
  align-items: center;
}
@media (min-width: 1024px) {
  .dv-hero {
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
    gap: 3.5rem;
  }
}
.dv-hero-text,
.dv-hero-pic {
  min-width: 0;
}
.dv-hero-pic figcaption {
  margin-top: 0.5rem;
  text-align: right;
  font-size: 0.8125rem;
  color: var(--ui-text-dimmed);
}
.dv-hero-pic {
  animation: dv-drop 0.75s cubic-bezier(0.2, 0.7, 0.2, 1) both;
}
@keyframes dv-drop {
  from {
    opacity: 0;
    transform: translateY(-14px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .dv-hero-pic {
    animation: none;
  }
}
.dv-lede {
  margin-top: 1.25rem;
  max-width: 38rem;
  font-size: 1.125rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.dv-call {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-top: 1.25rem;
  color: var(--ui-text-dimmed);
}
.dv-call code {
  padding: 0.25rem 0.625rem;
  border-radius: 0.375rem;
  font-size: 0.8125rem;
  color: var(--mk-band-text);
  background: var(--mk-band);
}
.dv-head {
  max-width: 46rem;
}
.dv-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.dv-band-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--mk-band-muted);
}
.dv-duo,
.dv-usage {
  display: grid;
  gap: 2.5rem;
  align-items: center;
}
@media (min-width: 1024px) {
  .dv-duo {
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    gap: 4rem;
  }
  .dv-usage {
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr);
    gap: 4rem;
  }
}
.dv-duo > *,
.dv-usage > * {
  min-width: 0;
}
.dv-box {
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}
.dv-table {
  width: 100%;
  min-width: 26rem;
  border-collapse: collapse;
  font-size: 0.9375rem;
}
.dv-table caption {
  padding: 0.875rem 1rem 0.25rem;
  text-align: left;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.dv-table th,
.dv-table td {
  padding: 0.5625rem 1rem;
  text-align: left;
  border-bottom: 1px solid var(--ui-border-muted);
  color: var(--ui-text-muted);
}
.dv-table thead th {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--ui-text-dimmed);
}
.dv-table tbody th {
  position: sticky;
  left: 0;
  background: var(--mk-card);
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.dv-table tbody tr:last-child > * {
  border-bottom: 0;
}
.dv-src {
  margin-top: 0.75rem;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
.dv-gwstack {
  display: grid;
  gap: 2rem;
}
.dv-gwstack > div {
  max-width: 46rem;
}
.dv-gw-list {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
}
@media (min-width: 640px) {
  .dv-gw-list {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (min-width: 1024px) {
  .dv-gw-list {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
}
.dv-gw-list li {
  text-align: center;
  padding: 0.375rem 0.5rem;
  border-radius: 999px;
  font-size: 0.8125rem;
  overflow-wrap: anywhere;
  color: var(--mk-band-text);
  border: 1px solid var(--mk-band-line);
  transition: transform 0.2s ease;
}
.dv-gw-list li:hover {
  transform: translateY(-2px);
}
.dv-list {
  color: var(--ui-text);
}
.dv-spec {
  display: grid;
  gap: 0.75rem;
}
.dv-spec > div {
  display: grid;
  gap: 0.25rem;
  padding: 1rem 1.25rem;
  border-left: 3px solid var(--mk-cyan);
  background: var(--mk-card);
  border-radius: 0 0.5rem 0.5rem 0;
}
.dv-spec dt {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.dv-spec dd {
  color: var(--ui-text-muted);
}
.dv-steps {
  display: grid;
  gap: 1rem;
  margin-top: 2.25rem;
  counter-reset: dv;
}
@media (min-width: 768px) {
  .dv-steps {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.dv-steps li {
  counter-increment: dv;
  padding: 1.25rem;
  border-radius: 0.75rem;
  border: 1px dashed var(--ui-border-accented);
  background: var(--mk-canvas);
}
.dv-steps li::before {
  content: "Step " counter(dv);
  display: block;
  margin-bottom: 0.5rem;
  font-family: "Geist Mono", ui-monospace, monospace;
  font-size: 0.75rem;
  color: var(--ui-text-dimmed);
}
.dv-steps b {
  color: var(--ui-text-highlighted);
}
.dv-steps p {
  margin-top: 0.375rem;
  font-size: 0.9375rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}

.dv-top {
  padding-block: 1.25rem 1rem;
}
@media (max-width: 639px) {
  .dv-call {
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
.dv-cstack {
  display: grid;
  gap: 2rem;
}
.dv-cstack > * {
  min-width: 0;
  max-width: 44rem;
}
</style>
