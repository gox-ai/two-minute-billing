<script setup lang="ts">
/**
 * Solution: billing for ecommerce and D2C stores that sell products once and on repeat, from one
 * catalog and one hosted checkout. Only what exists: one-time purchases, buy links with quantity
 * and optional items, a cart mixing one-time items with a subscription, skip (any of the next 12,
 * closing 48 h before, a limit per 12 months), pause, coupons, recovery, tax by region, a
 * shipping address at checkout, webhooks. No store plugins, inventory, shipping rates or order
 * management, so the page claims none of them, and says so early.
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

const instead: SolutionOption[] = [
  {
    key: "skip",
    label: "Skip an order",
    title: "Nothing is charged, and the subscription stays active",
    body: "Subscribers skip any of their next 12 renewals in the portal, within a yearly limit you set. Skips close 48 hours before each order, so you know the size of each run.",
    rows: [
      { k: "Charged", v: "Nothing for the skipped order" },
      { k: "Subscription", v: "Active; the next order bills on its date" },
      { k: "Your store hears", v: "A webhook to hold that order" },
    ],
  },
  {
    key: "pause",
    label: "Pause for a while",
    title: "All orders stop until the subscription resumes",
    body: "Orders stop for a while and start again. Your team can set the resume date for the customer.",
    rows: [
      { k: "Charged", v: "Nothing while paused" },
      { k: "Subscription", v: "Paused, then active again" },
      { k: "Your store hears", v: "A webhook at the pause and the resume" },
    ],
  },
  {
    key: "save",
    label: "Stay for a discount",
    title: "A subscribe-and-save coupon on repeat orders",
    body: "A percentage or fixed discount for one order, some orders or every order, at checkout or added later.",
    rows: [
      { k: "Charged", v: "The order price less the coupon" },
      { k: "Subscription", v: "Active" },
      { k: "Your store hears", v: "The paid order as usual" },
    ],
  },
  {
    key: "cancel",
    label: "Cancel",
    title: "Every order after the cancellation ends",
    body: "Customers cancel in the portal only when you allow it. A skip or a pause keeps more of them, which is why the portal can offer those first.",
    rows: [
      { k: "Charged", v: "Nothing after the cancellation" },
      { k: "Subscription", v: "Ended at the cancellation" },
      { k: "Your store hears", v: "A webhook to stop future orders" },
    ],
  },
];

const faq = [
  {
    label: "Do you have a plugin for my store platform?",
    content:
      "No. Connect your store with the REST API and webhooks. Inventory, shipping and orders stay in your store.",
    link: { text: "the REST API and webhooks", to: "/help/developers/webhooks" },
  },
  {
    label: "Can a customer buy something once and subscribe in the same checkout?",
    content:
      "Yes. Put a one-time item and a subscription in one checkout. It shows what is due today, with tax, and only the subscription renews.",
  },
  {
    label: "Can customers ship to a different address?",
    content:
      "Yes. The checkout can ask for a shipping address, optional or required. Each subscription can ship to its own address, customers change it in the portal, and every invoice keeps the address it was issued with. Tax follows the billing address.",
  },
  {
    label: "Which payment gateways can I use?",
    content: "Your own gateway account. Payments go to that account at its own rates.",
  },
  {
    label: "What is the difference between skipping and pausing?",
    content:
      "A skip passes over the orders you select, and the subscription stays active. A pause stops all orders until the subscription resumes.",
  },
  {
    label: "Do one-time orders count toward MRR?",
    content:
      "No. MRR counts committed repeat revenue only. One-time orders show in your invoices and revenue, not in MRR.",
  },
  {
    label: "Can I charge VAT, sales tax or GST on physical products?",
    content:
      "Yes. Add a tax region for each country or state you sell to, with your rates; in India, add HSN codes. We do not file returns.",
  },
  {
    label: "Can I refund part of an order?",
    content:
      "Yes. Issue a credit note for the part to return and refund it to the original payment method, or keep it as credit for the next order.",
  },
];

useMarketingSeo({
  title: "Subscription billing for ecommerce",
  crumb: "Ecommerce",
  parents: [{ name: "Solutions", path: "/solutions" }],
  description:
    "Subscription billing for ecommerce: one-time and repeat orders from one catalog and checkout, with skip, pause and tax on every invoice. No plugin needed.",
  og: {
    headline: "Subscription billing for ecommerce",
    title: "Subscription billing for ecommerce: once and on repeat, one checkout",
    description: "One-time and repeat orders on your own gateway.",
  },
  faq,
  offers,
});

const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);
const points = [
  "One-time and repeat orders from one checkout",
  "Skip and pause in the portal, so fewer customers leave",
  "Your own payment gateway account, so the money goes straight to you",
];
const topics = {
  store: "how your store connects",
  catalog: "one catalog for both",
  repeat: "skip and pause",
  recover: "failed cards",
  tax: "tax on goods",
  cost: "what it costs",
  faq: "the questions",
};
</script>

<template>
  <div class="ec">
    <!-- 1. Hero -->
    <MkFold name="hero" surface="plain" job="hook" still class="mk-hero ec-top">
      <UContainer class="ec-hero">
        <div class="ec-hero-text">
          <MkBreadcrumbs />
          <MkByline class="mt-3" />
          <h1 class="mk-h1 mt-4 text-highlighted">
            Subscription billing for ecommerce: one-time and repeat orders from one checkout
          </h1>
          <p class="ec-lede">
            Two Minute Billing is subscription billing for ecommerce and D2C stores that sell
            products once and on repeat. One catalog and one
            <MkLink to="/product/checkout-portal">hosted checkout</MkLink> take both kinds of order
            on your own payment gateway, repeat customers skip or pause instead of leaving, and your
            store keeps stock, shipping and orders.
          </p>
          <dl class="ec-cart" aria-label="One checkout, two kinds of order">
            <div>
              <dt>Once</dt>
              <dd>a paid order, no subscription</dd>
            </div>
            <div>
              <dt>On repeat</dt>
              <dd>a subscription that bills on its date</dd>
            </div>
          </dl>
          <div class="mt-7 flex flex-wrap items-start gap-x-3 gap-y-3">
            <MkCtaButton place="hero" :reason="reason" class="items-start" />
            <UButton to="#store" size="xl" color="neutral" variant="ghost"
              >How your store connects</UButton
            >
          </div>
        </div>
        <div class="ec-hero-pic">
          <MkIllustration
            name="IllEcomHero"
            :width="600"
            :height="460"
            alt="An example checkout: vitamins every month and a bottle once become a repeat order and a paid one-time order."
            eager
          />
        </div>
      </UContainer>
    </MkFold>

    <!-- 2. Your store stays in charge: the no-plugin answer, early -->
    <MkFold id="store" name="store" surface="tint" job="reassure">
      <UContainer>
        <div class="ec-head">
          <span class="mk-kicker">No plugin</span>
          <h2 class="mk-h2 mt-3 text-highlighted">Your store stays in charge</h2>
          <p class="ec-p">
            There is no store plugin. Your store connects through the REST API and
            <MkLink to="/help/developers/webhooks">billing webhooks</MkLink>: Two Minute Billing
            bills the orders, and stock, shipping and order handling stay where they are.
          </p>
          <p class="ec-p">
            A webhook goes out for every billing change, such as a paid order, a skipped order, a
            pause or a card that needs replacing, so fulfillment knows what to ship, hold or stop.
          </p>
        </div>
        <MkIllustration
          class="ec-hub"
          name="IllPageHubEcommerce"
          :phone="{ width: 390, height: 755 }"
          :width="800"
          :height="400"
          alt="Orders come in from checkout, the portal or your API; billing sends your store a webhook to ship, hold or ask for a card."
        />
      </UContainer>
    </MkFold>

    <!-- 3. One catalog, once or on repeat -->
    <MkFold id="catalog" name="catalog" surface="plain" job="show">
      <UContainer class="al-top ec-duo">
        <div class="ec-copy">
          <span class="mk-kicker">One catalog</span>
          <h2 class="mk-h2 mt-3 text-highlighted">Sell one product once, on repeat, or both</h2>
          <p class="ec-p">
            A product can carry a one-time price, a repeat price or both. A buy link or the
            <MkLink to="/product/checkout-portal">hosted checkout page</MkLink> takes the order; the
            buyer pays and gets a paid invoice with tax. The
            <MkLink to="/help/developers/recipes/one-time-purchases"
              >one-time purchases recipe</MkLink
            >
            builds it by API.
          </p>
          <ul class="mk-ticks ec-list">
            <li>One link per product or bundle, with a quantity and optional extras</li>
            <li>A one-time item and a subscription in one cart, with what is due today</li>
            <li>A shipping address at checkout, optional or required</li>
            <li>Unfinished-checkout emails an hour and a day later, when you turn them on</li>
          </ul>
        </div>
        <MkIllustration
          name="IllEcomBuyLink"
          :width="600"
          :height="420"
          alt="An example buy link for two bottles and a spare lid: a paid invoice, no subscription."
        />
      </UContainer>
    </MkFold>

    <!-- 4. Skip, pause, save: the page's own tool -->
    <MkFold id="repeat" name="repeat" surface="geo-grid" job="show">
      <UContainer>
        <div class="ec-head">
          <span class="mk-kicker">Repeat orders</span>
          <h2 class="mk-h2 mt-3 text-highlighted">
            Let a repeat customer skip a delivery instead of leaving
          </h2>
          <p class="ec-p">
            Select what a subscriber wants, and read what happens to the charge, the subscription
            and your store. The
            <MkLink to="/help/guides/customers-and-subscriptions#skip-a-renewal"
              >skip a renewal guide</MkLink
            >
            sets the limits.
          </p>
        </div>
        <div class="ec-tool al-top">
          <MkSolutionPicker
            param="customer"
            legend="Your subscriber wants to"
            hint="Select a request"
            :options="instead"
          />
          <MkIllustration
            name="IllSkipHero"
            :width="600"
            :height="460"
            alt="An example: April skipped in the portal, charged nothing, and your store told to hold that order."
          />
        </div>
      </UContainer>
    </MkFold>

    <!-- 5. Failed cards -->
    <MkFold id="recover" name="recover" surface="tint" job="relief">
      <UContainer class="al-top ec-duo ec-duo-flip">
        <MkIllustration
          name="IllCardRecovery"
          :width="600"
          :height="320"
          alt="An example renewal retried twice and paid on the second retry."
        />
        <div class="ec-copy">
          <span class="mk-kicker">Failed card recovery</span>
          <h2 class="mk-h2 mt-3 text-highlighted">Keep repeat orders paid when a card fails</h2>
          <p class="ec-p">
            When the card for a repeat order declines, other saved cards are tried, retries follow
            the decline reason, and each reminder carries a link to pay. See
            <MkLink to="/product/recovery">failed payment recovery</MkLink>.
          </p>
          <ul class="mk-ticks ec-list">
            <li>Customers hear before a card on a live subscription expires</li>
            <li>A new card pays what is owed at once</li>
          </ul>
        </div>
      </UContainer>
    </MkFold>

    <!-- 6. Tax on goods: one row, the country pages hold the detail -->
    <MkFold id="tax" name="tax" surface="plain" job="answer">
      <UContainer>
        <div class="ec-taxrow">
          <UIcon name="i-lucide-landmark" class="ec-taxrow-ico" />
          <div>
            <h2 class="mk-h3 text-highlighted">
              VAT, sales tax and GST on one-time and repeat orders
            </h2>
            <p class="ec-p">
              The same tax rules apply to both kinds of order, from the rates you enter for each
              country or state; in India each line carries its HSN code. We do not file returns. The
              detail is on the pages for
              <MkLink to="/solutions/us">US sales tax and ACH</MkLink>,
              <MkLink to="/solutions/europe">EU and UK VAT</MkLink> and
              <MkLink to="/solutions/india">GST billing in India</MkLink>.
            </p>
          </div>
        </div>
      </UContainer>
    </MkFold>

    <!-- 7. What it costs -->
    <MkFold id="cost" name="cost" surface="tint" job="relief">
      <UContainer class="ec-cstack">
        <div class="ec-copy">
          <span class="mk-kicker">Pricing</span>
          <h2 class="mk-h2 mt-3 text-highlighted">No share of every order</h2>
          <p class="ec-p">
            You pay a fixed monthly fee, never a share of revenue. Your fee rises only when you move
            into a higher billing range. Payments settle in your own gateway account.
          </p>
        </div>
        <MkSolutionPlans currency="USD" caption="Two Minute Billing Cloud plans, billed monthly" />
      </UContainer>
    </MkFold>

    <!-- 8. FAQ: the plugin question first -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="Ecommerce billing questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 9. Close -->
    <MkCta
      place="close"
      title="Take your first order today"
      accent="today"
      description="Add a product with a one-time and a monthly price, share its link, bill a test order, then watch the repeat order come due on its date."
      shot="/product/invoice-detail-2026-11-11"
      data-fold="close"
      data-surface="tint"
      data-job="act"
    />

    <MkKit title="Sell once and on repeat" :reason="reason" :points="points" :topics="topics" />
  </div>
</template>

<style scoped>
.ec-hero {
  display: grid;
  gap: 2.5rem;
  align-items: center;
}
@media (min-width: 1024px) {
  .ec-hero {
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
    gap: 3.5rem;
  }
}
.ec-hero-text,
.ec-hero-pic {
  min-width: 0;
}
.ec-hero-pic {
  animation: ec-pop 0.7s cubic-bezier(0.2, 0.8, 0.3, 1.1) both;
}
@keyframes ec-pop {
  from {
    opacity: 0;
    transform: scale(0.96);
  }
}
@media (prefers-reduced-motion: reduce) {
  .ec-hero-pic {
    animation: none;
  }
}
.ec-lede {
  margin-top: 1.25rem;
  max-width: 38rem;
  font-size: 1.125rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.ec-cart {
  display: grid;
  gap: 0.5rem;
  max-width: 30rem;
  margin-top: 1.25rem;
}
.ec-cart > div {
  display: flex;
  align-items: baseline;
  gap: 0.75rem;
  font-size: 0.9375rem;
}
.ec-cart dt {
  flex: none;
  width: 6.5rem;
  padding: 0.125rem 0.625rem;
  border-radius: 999px;
  text-align: center;
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--ui-text-highlighted);
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}
.ec-cart dd {
  color: var(--ui-text-muted);
}
.ec-head {
  max-width: 46rem;
}
.ec-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.ec-hub {
  display: block;
  max-width: 56rem;
  margin: 2.5rem auto 0;
}
.ec-duo {
  display: grid;
  gap: 2.5rem;
  align-items: center;
}
@media (min-width: 1024px) {
  .ec-duo {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 4rem;
  }
}
.ec-duo > * {
  min-width: 0;
}
.ec-list {
  margin-top: 1.25rem;
  color: var(--ui-text);
}
.ec-tool {
  display: grid;
  gap: 2rem;
  margin-top: 2rem;
  align-items: center;
}
@media (min-width: 1024px) {
  .ec-tool {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 3rem;
  }
}
.ec-tool > * {
  min-width: 0;
}
.ec-taxrow {
  display: flex;
  gap: 1.25rem;
  max-width: 56rem;
  padding: 1.5rem;
  border-radius: 0.75rem;
  background: var(--mk-card);
  box-shadow: 0 0 0 1px var(--mk-ring);
}
.ec-taxrow-ico {
  flex: none;
  width: 1.75rem;
  height: 1.75rem;
  color: var(--ui-primary);
}

.ec-top {
  padding-block: 1.25rem 1rem;
}
@media (max-width: 639px) {
  .ec-cart {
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
.ec-cstack {
  display: grid;
  gap: 2rem;
}
.ec-cstack > * {
  min-width: 0;
  max-width: 44rem;
}
</style>
