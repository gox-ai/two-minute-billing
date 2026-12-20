<script setup lang="ts">
/**
 * Solution: AI billing software. Model prices per token type (list plus markup, cost plus, fixed
 * or per customer), margin after model cost, prepaid credits checked before each call, spend
 * limits and top-up, the usage widget, cost. Sources: model-prices README (hourly sync, held
 * batches), credits README (holds, 402, tax at purchase or at use), usage-controls README.
 * Figures in the pictures are examples; the margin is shown as a formula, never typed.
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

const pricing: SolutionOption[] = [
  {
    key: "list",
    label: "List price plus markup",
    title: "Each model at its list price, plus your percent",
    body: "Bill from the model price list we keep current. When a list price changes, usage after the change bills at the new price, on its own invoice line.",
    rows: [
      { k: "Your rate", v: "[list price] × (1 + [markup]%)" },
      { k: "Unit", v: "Per 1M input or output tokens, per image, per second of audio" },
      { k: "Price source on the line", v: "The model price list row, with its date" },
    ],
  },
  {
    key: "cost",
    label: "Cost plus",
    title: "Your real provider cost, plus your percent",
    body: "Record what you really pay a provider, as a negotiated rate or as the cost on each event, and price on top of that.",
    rows: [
      { k: "Your rate", v: "[cost] × (1 + [markup]%)" },
      { k: "When there is no cost", v: "Falls back to the list price" },
      { k: "Price source on the line", v: "Your cost, or the event's own cost" },
    ],
  },
  {
    key: "fixed",
    label: "Fixed rates",
    title: "Your own rate for each model and token type",
    body: "Set the rates by hand, per model and token type, and change them when you decide. A default rate bills a model you did not list.",
    rows: [
      { k: "Your rate", v: "[rate] per 1M tokens" },
      { k: "A new model appears", v: "Billed at the default rate" },
      { k: "Price source on the line", v: "Your rate card" },
    ],
  },
  {
    key: "customer",
    label: "One customer's price",
    title: "A lower markup or fixed rates for one account",
    body: "Give a large account its own markup or its own rates without a new plan. Every other customer stays on the plan's price.",
    rows: [
      { k: "Your rate", v: "The customer's override, else the plan's" },
      { k: "Applies to", v: "That customer's subscription only" },
      { k: "Price source on the line", v: "The override" },
    ],
  },
];

const widgetBars = [40, 55, 35, 70, 60, 85, 75];

const faq = [
  {
    label: "Can I charge the model's list price plus a markup?",
    content:
      "Yes. A price can bill each model at its list price plus a percent. If you pay a provider less than the list price, record your cost and price as cost plus instead, or set fixed rates for any model.",
  },
  {
    label: "What happens when a model's price changes?",
    content:
      "Usage already recorded keeps its price. Usage after the change bills at the new price, on a separate invoice line, and you get an email and a notice that list each change.",
  },
  {
    label: "How do I stop a customer from spending too much?",
    content:
      "Set a hard spend limit. When the next call would go over it, the access check answers no, and your app stops the call. A soft limit only sends an alert.",
  },
  {
    label: "Is tax charged on credits?",
    content:
      "You select it for paid credit packs: tax when the customer buys the pack, or when the credit is used. Promotional credit applies before tax is calculated, and credits in your own unit are always taxed at purchase.",
  },
  {
    label: "Can credits count actions, such as images, instead of money?",
    content:
      "Yes. A credit unit can have no money value, such as 1 image = 1 credit. Each meter has a credit cost, each usage event takes its credits when it arrives, and packs of the same credit can sell at different prices.",
  },
  {
    label: "What happens when a customer runs out of credit?",
    content:
      "Two Minute Billing refuses the extra usage or bills it in money, as you select. A refused event is refused with 402, gets a webhook and is never billed. With the bill policy, the missing credits go on the next invoice at a price you set, and an optional overdraft lets the balance go below zero first.",
  },
  {
    label: "Which payment gateways does it work with?",
    content: "Your own gateway account: credit packs, top-ups and invoices all collect there.",
    link: { text: "Your own gateway account", to: "/integrations" },
  },
  {
    label: "Can I self-host it?",
    content: "Yes. The open-source edition has every feature, including the model price list.",
  },
];

useMarketingSeo({
  title: "AI billing software for LLM tokens",
  crumb: "AI billing",
  parents: [{ name: "Solutions", path: "/solutions" }],
  description:
    "AI billing software: price each model and token type at list plus markup or cost plus, sell prepaid credits, cap spend and see margin after model cost.",
  og: {
    headline: "AI billing software",
    title: "AI billing software for tokens, credits and margin",
    description: "Model prices, prepaid credits, spend limits and margin after model cost.",
  },
  faq,
  offers,
});

const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);
const points = [
  "A price per model and token type, kept current",
  "Prepaid credits checked before each call",
  "Your own payment gateway account, so the money goes straight to you",
];
const topics = {
  define: "what AI billing is",
  pricing: "pricing each model",
  margin: "margin after model cost",
  credits: "prepaid credits",
  limits: "spend limits",
  widget: "the usage widget",
  flow: "how a call becomes an invoice",
  cost: "what it costs",
  faq: "the questions",
};
</script>

<template>
  <div class="ai">
    <!-- 1. Hero -->
    <MkFold name="hero" surface="plain" job="hook" still class="mk-hero ai-top">
      <UContainer class="ai-hero">
        <div class="ai-hero-text">
          <MkBreadcrumbs />
          <MkByline class="mt-3" />
          <h1 class="mk-h1 mt-4 text-highlighted">
            AI billing software for tokens, credits and margin
          </h1>
          <p class="ai-lede">
            Two Minute Billing is AI billing software for products that call AI models and charge
            per token, image or credit. It prices each model and token type, sells prepaid credits,
            <MkLink to="/help/developers/recipes/prepaid-ai-credits"
              >checks the balance before each call</MkLink
            >
            and shows your margin per customer after model cost, then collects through your own
            payment gateway.
          </p>
          <p
            class="ai-formula"
            aria-label="Your rate is the list price plus your markup, per 1M tokens"
          >
            <span>List price</span><b>+ your markup</b><span>= your rate per 1M tokens</span>
          </p>
          <div class="mt-7 flex flex-wrap items-start gap-x-3 gap-y-3">
            <MkCtaButton place="hero" :reason="reason" class="items-start" />
            <UButton
              to="/help/developers/recipes/bill-ai-tokens"
              size="xl"
              color="neutral"
              variant="ghost"
            >
              Bill AI tokens recipe
            </UButton>
          </div>
        </div>
        <figure class="ai-hero-pic">
          <MkIllustration
            name="IllAiBillingHero"
            :width="600"
            :height="460"
            alt="An example: a model list price drops, your price follows at list plus 20%, and the margin shows."
            eager
          />
          <figcaption>Example figures for a made-up business.</figcaption>
        </figure>
      </UContainer>
    </MkFold>

    <!-- 2. What AI billing is, and is not: the definitions an answer engine can lift -->
    <MkFold id="define" name="define" surface="tint" job="answer">
      <UContainer class="ai-stack">
        <div class="ai-head">
          <span class="mk-kicker">Definitions</span>
          <h2 class="mk-h2 mt-3 text-highlighted">What AI billing is, and what it is not</h2>
          <p class="ai-p">
            AI billing means charging your customers for the AI model calls your product makes. It
            is not AI that writes invoices for you, and it is not medical billing software. For
            plain metered products, such as API calls or storage, see
            <MkLink to="/solutions/usage">usage-based billing software</MkLink>.
          </p>
        </div>
        <dl class="ai-defs ai-defs-3">
          <div>
            <dt>AI billing</dt>
            <dd>
              Usage-based billing for model calls, priced per model and token type, often with
              prepaid credits and spend limits.
            </dd>
          </div>
          <div>
            <dt>Prepaid AI credits</dt>
            <dd>
              Units a customer buys before using your AI features. Each call spends credits, checked
              before the call runs.
            </dd>
          </div>
          <div>
            <dt>Usage margin</dt>
            <dd>
              Revenue after discounts and credit notes, minus the model cost of the same usage.
            </dd>
          </div>
        </dl>
      </UContainer>
    </MkFold>

    <!-- 3. A price per model: the page's own tool -->
    <MkFold id="pricing" name="pricing" surface="plain" job="show">
      <UContainer class="al-top ai-duo">
        <div class="ai-copy">
          <span class="mk-kicker">Model pricing</span>
          <h2 class="mk-h2 mt-3 text-highlighted">A price for each model and token type</h2>
          <p class="ai-p">
            Quote rates the way model providers do, per 1M input or output tokens, and give images,
            audio, video and characters their own prices. The model price list is checked every
            hour; a run that changes too much at once waits for review before it bills. The
            <MkLink to="/help/guides/usage-and-ai-billing/model-price-list"
              >model price list guide</MkLink
            >
            lists every source.
          </p>
          <p class="ai-p">
            Every invoice line names the price row that billed it. The
            <MkLink to="/help/developers/recipes/bill-ai-tokens">token billing recipe</MkLink> sets
            it up by API.
          </p>
        </div>
        <MkSolutionPicker
          param="rate"
          legend="Price a model by"
          hint="Select a way to price"
          :options="pricing"
          note="Amounts in brackets are yours to set."
        />
      </UContainer>
    </MkFold>

    <!-- 4. Margin by customer, model and meter -->
    <MkFold id="margin" name="margin" surface="tint" job="prove">
      <UContainer class="al-top ai-duo ai-duo-wide">
        <figure
          class="ai-margin"
          aria-label="Usage margin is revenue minus model cost, by customer, model or meter"
        >
          <p class="mk-label">Usage margin, this period</p>
          <div class="ai-eq">
            <span><small>Revenue</small><b>[revenue]</b></span>
            <i aria-hidden="true">−</i>
            <span><small>Model cost</small><b>[model cost]</b></span>
            <i aria-hidden="true">=</i>
            <span class="ai-eq-out"><small>Margin</small><b>[margin]</b></span>
          </div>
          <p class="ai-group">Group by <b>customer</b> · <b>model</b> · <b>meter</b></p>
          <dl class="ai-cost-src">
            <div>
              <dt>Model cost from</dt>
              <dd>Your negotiated rate, the cost on each event, or the list price</dd>
            </div>
            <div>
              <dt>Shown</dt>
              <dd>Usage so far by day, with cost, margin and a projection</dd>
            </div>
          </dl>
        </figure>
        <div class="ai-copy">
          <span class="mk-kicker">Cost and margin</span>
          <h2 class="mk-h2 mt-3 text-highlighted">Which customers cost more than they pay</h2>
          <p class="ai-p">See the margin before the month ends, not after the invoices go out.</p>
          <ul class="mk-ticks ai-list">
            <li>A notice when a model price moves, with the subscriptions it affects</li>
            <li>A preview of each customer's last period at a new rate</li>
            <li>The same split by model and by meter, not only by customer</li>
            <li>
              <span
                >Margin beside MRR in the
                <MkLink to="/product/reporting">billing reports</MkLink></span
              >
            </li>
          </ul>
        </div>
      </UContainer>
    </MkFold>

    <!-- 5. Prepaid credits: the dark band -->
    <MkFold id="credits" name="credits" surface="dark" job="reassure" class="mk-band">
      <UContainer>
        <div class="ai-head">
          <span class="mk-kicker">Prepaid credits</span>
          <h2 class="mk-h2 mt-3">Collect the money first, then check credit before each call</h2>
          <p class="ai-band-p">
            Customers buy packs in the portal or get credits with their plan, and your app checks
            the balance before each call. The
            <MkLink to="/help/guides/usage-and-ai-billing/prepaid-credits"
              >prepaid credits guide</MkLink
            >
            covers packs, grants and expiry.
          </p>
        </div>
        <ul class="ai-cgrid">
          <li>
            <UIcon name="i-lucide-badge-cent" class="size-5" />
            <b>Credits in your own unit</b>
            <p>Count actions, such as 1 image = 1 credit, or give credits a money value.</p>
          </li>
          <li>
            <UIcon name="i-lucide-repeat" class="size-5" />
            <b>Plan credits that roll over</b>
            <p>Credits each period, rolled over by percent, by a cap or for a number of periods.</p>
          </li>
          <li>
            <UIcon name="i-lucide-hourglass" class="size-5" />
            <b>Holds for long jobs</b>
            <p>
              Reserve credits before a job, take what each step used, release the rest. Calls at the
              same time cannot overspend.
            </p>
          </li>
          <li>
            <UIcon name="i-lucide-octagon-x" class="size-5" />
            <b>A hard stop or overage</b>
            <p>At zero, refuse the call with a 402, or bill the overage at a price you set.</p>
          </li>
        </ul>
      </UContainer>
    </MkFold>

    <!-- 6. Spend limits and top-up -->
    <MkFold id="limits" name="limits" surface="plain" job="relief">
      <UContainer class="ai-stack">
        <div class="ai-head">
          <span class="mk-kicker">Spend controls</span>
          <h2 class="mk-h2 mt-3 text-highlighted">
            Stop runaway spend at a limit, yours or your customer's
          </h2>
          <p class="ai-p">
            Set spend limits per customer, per subscription or per user. Customers can set a lower
            limit of their own in the portal, and the lower limit applies. Alerts warn on spend,
            usage, balance or days of credit left. The
            <MkLink to="/help/developers/recipes/spend-limits-and-auto-top-up"
              >spend limits recipe</MkLink
            >
            shows the calls.
          </p>
        </div>
        <ol class="ai-ladder ai-ladder-row" aria-label="How a limit and a top-up work together">
          <li><b>Alert</b><span>at a threshold you set, once per period</span></li>
          <li><b>Customer's own limit</b><span>applies when it is lower than yours</span></li>
          <li>
            <b>Your hard limit</b><span>the access check answers no, and the call stops</span>
          </li>
          <li>
            <b>Automatic top-up</b
            ><span
              >buys credit below a level or on a date; credit arrives only after the payment
              succeeds</span
            >
          </li>
        </ol>
      </UContainer>
    </MkFold>

    <!-- 7. Usage inside your own app -->
    <MkFold id="widget" name="widget" surface="tint" job="show">
      <UContainer class="al-top ai-duo ai-duo-flip">
        <figure
          class="ai-widget"
          role="img"
          aria-label="An example usage widget: balance, days of credit left and the estimated bill"
        >
          <p class="ai-widget-head">Your app · Settings · Usage</p>
          <div class="ai-widget-tiles" aria-hidden="true">
            <div><small>Balance</small><b>[credits]</b></div>
            <div><small>Days left</small><b>[days]</b></div>
            <div><small>Estimated bill</small><b>[amount]</b></div>
          </div>
          <svg
            class="ai-widget-bars"
            viewBox="0 0 140 60"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <rect
              v-for="(h, i) in widgetBars"
              :key="i"
              :x="i * 20 + 2"
              :y="60 - h * 0.6"
              width="16"
              :height="h * 0.6"
              rx="2"
              :class="{ now: i >= 5 }"
            />
          </svg>
          <p class="ai-widget-note">Example. Usage per day, last 7 days.</p>
        </figure>
        <div class="ai-copy">
          <span class="mk-kicker">Usage your customers can see</span>
          <h2 class="mk-h2 mt-3 text-highlighted">
            Show balance and days left inside your own app
          </h2>
          <p class="ai-p">
            The usage widget goes on your settings page, in your colors and font. The
            <MkLink to="/product/checkout-portal">customer portal for buyers</MkLink> shows the
            same, and sells credit packs.
          </p>
          <ul class="mk-ticks ai-list">
            <li>Balance, and days left at the last 7 days' rate</li>
            <li>Usage this period and the estimated bill</li>
          </ul>
        </div>
      </UContainer>
    </MkFold>

    <!-- 8. From a model call to a paid invoice -->
    <MkFold id="flow" name="flow" surface="geo-grid" job="show">
      <UContainer>
        <div class="ai-head">
          <span class="mk-kicker">How it works</span>
          <h2 class="mk-h2 mt-3 text-highlighted">From a model call to a paid invoice</h2>
        </div>
        <ol class="ai-flow">
          <li>
            <b>Price your models</b>
            <p>From the price list plus a markup, or your own rates.</p>
          </li>
          <li>
            <b>Check before the call</b>
            <p>
              Your app asks if the customer has credit and room under the limit; at zero the answer
              is a 402.
            </p>
          </li>
          <li>
            <b>Report the response</b>
            <p>
              The
              <MkLink to="/help/developers/recipes/bill-ai-tokens"
                >SDK helper for token usage</MkLink
              >
              turns each model response into usage.
            </p>
          </li>
          <li>
            <b>Credits pay, the rest bills</b>
            <p>Credits pay first; past them, stop the usage or bill it on the invoice, with tax.</p>
          </li>
        </ol>
      </UContainer>
    </MkFold>

    <!-- 9. What it costs -->
    <MkFold id="cost" name="cost" surface="tint" job="relief">
      <UContainer class="ai-cstack">
        <div class="ai-copy">
          <span class="mk-kicker">Pricing</span>
          <h2 class="mk-h2 mt-3 text-highlighted">
            Billing that never takes a cut of your AI revenue
          </h2>
          <p class="ai-p">
            You pay a fixed monthly fee, never a share of revenue. The fee rises only when you move
            into a higher billing range. Every feature, the model price list included, is on every
            plan. Self-hosting is free under the
            <MkLink to="/open-source">open-source license</MkLink>.
          </p>
        </div>
        <MkSolutionPlans currency="USD" caption="Two Minute Billing Cloud plans, billed monthly" />
      </UContainer>
    </MkFold>

    <!-- 10. FAQ -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="AI billing questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 11. Close -->
    <MkCta
      place="close"
      title="Bill your first model call"
      accent="model call"
      description="Price a model, sell a credit pack and check a balance."
      :secondary="{ label: 'Developers', to: '/solutions/developers' }"
      shot="/product/subscriptions-2026-11-11"
      data-fold="close"
      data-surface="tint"
      data-job="act"
    />

    <MkKit
      title="Start billing AI usage at a margin"
      :reason="reason"
      :points="points"
      :topics="topics"
    />
  </div>
</template>

<style scoped>
.ai-hero {
  display: grid;
  gap: 2.5rem;
  align-items: center;
}
@media (min-width: 1024px) {
  .ai-hero {
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
    gap: 3.5rem;
  }
}
.ai-hero-text,
.ai-hero-pic {
  min-width: 0;
}
.ai-hero-pic {
  animation: ai-fade 0.9s ease both;
}
.ai-hero-pic figcaption {
  margin-top: 0.5rem;
  text-align: right;
  font-size: 0.8125rem;
  color: var(--ui-text-dimmed);
}
@keyframes ai-fade {
  from {
    opacity: 0;
    filter: blur(6px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .ai-hero-pic {
    animation: none;
  }
}
.ai-lede {
  margin-top: 1.25rem;
  max-width: 38rem;
  font-size: 1.125rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.ai-formula {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.375rem 0.625rem;
  margin-top: 1.25rem;
  font-size: 0.9375rem;
  color: var(--ui-text-muted);
}
.ai-formula b {
  padding: 0.125rem 0.625rem;
  border-radius: 999px;
  font-weight: 600;
  color: var(--ui-text-highlighted);
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}
.ai-head {
  max-width: 46rem;
}
.ai-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.ai-band-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--mk-band-muted);
}
.ai-stack {
  display: grid;
  gap: 2rem;
}
.ai-stack > * {
  min-width: 0;
}
.ai-duo {
  display: grid;
  gap: 2.5rem;
  align-items: center;
}
@media (min-width: 1024px) {
  .ai-defs-3 {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    column-gap: 2rem;
  }
  .ai-duo-wide {
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr);
  }
  .ai-ladder-row {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .ai-duo {
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    gap: 4rem;
  }
}
.ai-duo > * {
  min-width: 0;
}
.ai-defs {
  display: grid;
  gap: 0;
  border-top: 1px solid var(--ui-border);
}
.ai-defs > div {
  padding-block: 1rem;
  border-bottom: 1px solid var(--ui-border);
}
.ai-defs dt {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.ai-defs dd {
  margin-top: 0.25rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.ai-margin,
.ai-widget {
  padding: 1.5rem 1.5rem 0.75rem;
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}
.ai-eq {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin-top: 1rem;
}
.ai-eq span {
  display: grid;
  gap: 0.25rem;
  padding: 0.75rem 1rem;
  border-radius: 0.5rem;
  background: var(--mk-wash);
}
.ai-eq small {
  font-size: 0.75rem;
  color: var(--ui-text-muted);
}
.ai-eq b {
  font-family: "Geist Mono", ui-monospace, monospace;
  font-size: 0.9375rem;
  color: var(--ui-text-highlighted);
}
.ai-eq i {
  font-style: normal;
  font-size: 1.25rem;
  color: var(--ui-text-dimmed);
}
.ai-eq-out {
  box-shadow: 0 0 0 1.5px var(--mk-cyan);
}
.ai-group {
  margin-top: 1.25rem;
  padding-top: 1rem;
  border-top: 1px solid var(--ui-border);
  font-size: 0.875rem;
  color: var(--ui-text-muted);
}
.ai-group b {
  color: var(--ui-text-highlighted);
}
.ai-cost-src {
  margin-top: 1rem;
}
.ai-cost-src > div {
  display: grid;
  gap: 0.125rem;
  padding-block: 0.625rem;
  border-top: 1px solid var(--ui-border-muted);
  font-size: 0.875rem;
}
.ai-cost-src dt {
  color: var(--ui-text-muted);
}
.ai-cost-src dd {
  color: var(--ui-text-highlighted);
}
.ai-list {
  margin-top: 1.25rem;
  color: var(--ui-text);
}
.ai-cgrid {
  display: grid;
  gap: 0 2.5rem;
  margin-top: 2rem;
}
@media (min-width: 768px) {
  .ai-cgrid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.ai-cgrid li {
  display: grid;
  gap: 0.5rem;
  padding-block: 1.25rem;
  border-top: 1px solid var(--mk-band-line);
  color: var(--mk-band-text);
}
.ai-cgrid p {
  line-height: 1.6;
  color: var(--mk-band-muted);
}
.ai-ladder {
  display: grid;
  gap: 0.5rem;
  counter-reset: ai;
}
.ai-ladder li {
  counter-increment: ai;
  display: grid;
  grid-template-columns: 2rem minmax(0, 1fr);
  column-gap: 0.75rem;
  padding: 0.875rem 1rem;
  border-radius: 0.625rem;
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}
.ai-ladder li::before {
  content: counter(ai);
  grid-row: span 2;
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: 50%;
  font-weight: 600;
  color: var(--ui-primary);
  background: color-mix(in oklab, var(--ui-primary) 10%, transparent);
}
.ai-ladder b {
  color: var(--ui-text-highlighted);
}
.ai-ladder span {
  font-size: 0.9375rem;
  color: var(--ui-text-muted);
}
.ai-widget-head {
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
.ai-widget-tiles {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.625rem;
  margin-top: 1rem;
}
.ai-widget-tiles div {
  display: grid;
  gap: 0.25rem;
  padding: 0.875rem;
  border-radius: 0.5rem;
  box-shadow: 0 0 0 1px var(--mk-ring);
}
.ai-widget-tiles small {
  font-size: 0.75rem;
  color: var(--ui-text-muted);
}
.ai-widget-tiles b {
  font-family: "Geist Mono", ui-monospace, monospace;
  font-size: 0.875rem;
  color: var(--ui-text-highlighted);
}
.ai-widget-bars {
  display: block;
  width: 100%;
  height: 4.5rem;
  margin-top: 1rem;
}
.ai-widget-bars rect {
  fill: var(--mk-cyan-soft);
}
.ai-widget-bars rect.now {
  fill: var(--mk-cyan);
}
.ai-widget-note {
  margin-top: 0.875rem;
  font-size: 0.8125rem;
  color: var(--ui-text-dimmed);
}
.ai-flow {
  display: grid;
  gap: 0;
  margin-top: 2.25rem;
  counter-reset: aif;
}
@media (min-width: 768px) {
  .ai-flow {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.ai-flow li {
  counter-increment: aif;
  position: relative;
  padding: 2.5rem 1.25rem 0 0;
}
.ai-flow li::before {
  content: counter(aif);
  position: absolute;
  top: 0;
  left: 0;
  display: grid;
  place-items: center;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 50%;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--mk-white, #fff);
  background: var(--ui-primary);
}
.ai-flow li::after {
  content: "";
  position: absolute;
  top: 0.875rem;
  left: 2.25rem;
  right: 0.5rem;
  height: 1px;
  background: var(--ui-border-accented);
}
.ai-flow li:last-child::after {
  display: none;
}
@media (max-width: 767px) {
  .ai-flow li {
    padding: 0 0 1.5rem 2.75rem;
  }
  .ai-flow li::after {
    display: none;
  }
}
.ai-flow b {
  color: var(--ui-text-highlighted);
}
.ai-flow p {
  margin-top: 0.375rem;
  font-size: 0.9375rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}

.ai-top {
  padding-block: 1.25rem 1rem;
}
@media (max-width: 639px) {
  .ai-formula {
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
.ai-cstack {
  display: grid;
  gap: 2rem;
}
.ai-cstack > * {
  min-width: 0;
  max-width: 44rem;
}
</style>
