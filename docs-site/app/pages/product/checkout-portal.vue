<script setup lang="ts">
/**
 * Product: hosted checkout, payment links, the pricing page and the customer portal.
 * Brief: tmbilling-growth deliverables/product-checkout-portal (approved J0360). Link lifetimes
 * as in the hosted checkout and portal guide: an API link 1 hour by default, an emailed link
 * 5 days by default, single use.
 */
import MkCta from "~/components/marketing/MkCta.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkIllustration from "~/components/marketing/MkIllustration.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkProductHero from "~/components/marketing/MkProductHero.vue";
import MkProductMove from "~/components/marketing/MkProductMove.vue";
import MkProductPoints from "~/components/marketing/MkProductPoints.vue";
import MkProductPortal from "~/components/marketing/MkProductPortal.vue";
import MkProductRow from "~/components/marketing/MkProductRow.vue";
import MkProductShelf from "~/components/marketing/MkProductShelf.vue";
import MkProductSteps from "~/components/marketing/MkProductSteps.vue";
import MkProductWhy from "~/components/marketing/MkProductWhy.vue";
import MkProse from "~/components/marketing/MkProse.vue";
import MkShot from "~/components/marketing/MkShot.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

const freeBand = await useFreeBand();
const offers = await useCatalogOffers();
const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);

const checkout = [
  {
    icon: "i-lucide-receipt-text",
    title: "What is due today",
    body: "The first invoice with tax and one-time items, or the trial, before the customer pays.",
  },
  {
    icon: "i-lucide-smartphone",
    title: "Wallets",
    body: "Apple Pay, Google Pay and Link through Stripe; UPI and net banking through Razorpay in India.",
  },
  {
    icon: "i-lucide-shield-check",
    title: "3-D Secure on the page",
    body: "When the bank asks for authentication, the customer completes it without leaving.",
  },
  {
    icon: "i-lucide-ticket-percent",
    title: "Coupon codes",
    body: "Let buyers enter a code at checkout, when you allow it.",
  },
];

const links = [
  {
    title: "Reusable payment links",
    body: "Share one link anywhere. Each visitor gets a checkout of their own, and opens and sales are counted.",
  },
  {
    title: "A hosted pricing page",
    body: "Mark the payment links to show, and the page lists each with its buy button.",
  },
  {
    title: "Quantities and optional items",
    body: "Let buyers select a quantity within limits you set, and add optional items.",
  },
  {
    title: "Unfinished checkout emails",
    body: "When you turn them on: an email an hour after a buyer leaves, and again a day later.",
  },
];

const safe = [
  {
    icon: "i-lucide-key-round",
    title: "Single-use entry",
    body: "Opening a link spends it. Your API key never reaches the browser.",
  },
  {
    icon: "i-lucide-timer",
    title: "Two short windows",
    body: "An API link works for one hour by default; an emailed link for five days. You set both.",
  },
  {
    icon: "i-lucide-octagon-x",
    title: "Revoke at any time",
    body: "End a checkout or portal link, and the session it opened, with one action.",
  },
  {
    icon: "i-lucide-palette",
    title: "Your brand",
    body: "Logo, icon and brand color on checkout, the portal, invoices and email.",
  },
];

const why = [
  {
    term: "Card numbers never reach your servers",
    body: "Card details go straight to your payment gateway, which keeps your scope at PCI DSS SAQ-A.",
  },
  {
    term: "Portal links work once",
    body: "Opening a link spends it, so a forwarded email cannot open the account a second time.",
  },
  {
    term: "Reminders for unfinished checkouts",
    body: "When you turn them on, an unfinished checkout gets a reminder after an hour and again a day later.",
  },
];

const steps = [
  {
    icon: "i-lucide-link",
    title: "Share a link",
    body: "A payment link, the pricing page, or a checkout session your app creates through the API.",
  },
  {
    icon: "i-lucide-shopping-cart",
    title: "The buyer pays",
    body: "On a hosted checkout with your brand, with tax shown before they pay.",
  },
  {
    icon: "i-lucide-repeat",
    title: "The subscription starts",
    body: "The invoice is paid, and your app hears about it by webhook.",
  },
  {
    icon: "i-lucide-user-cog",
    title: "The customer manages it",
    body: "Cards, invoices and changes in the portal, with no ticket to your team.",
  },
];

const faq = [
  {
    label: "Do card details touch my servers?",
    content:
      "No. Card details go from the customer's browser to your gateway. They never reach your servers or ours, which keeps you out of the compliance scope that storing card numbers brings.",
  },
  {
    label: "Do customers need a password for the portal?",
    content:
      "No. You send a portal link from the dashboard, or your app requests one through the API for a signed-in user. A customer whose link expired can ask for a new one by email, and it goes to the address on file.",
  },
  {
    label: "How long does a portal link work?",
    content:
      "A link your app gets through the API works for one hour by default, and you can set 1 to 24 hours. A link you send by email works for five days by default, and you can set 1 to 14 days. Each link works once.",
  },
  {
    label: "Can I embed checkout in my own site?",
    content:
      "Yes. Checkout opens as a popup over your page or inline in your layout, and the portal opens as a popup, on the websites you list. The embed recipe has the code.",
    link: { text: "embed recipe", to: "/help/developers/recipes/embed-checkout-and-portal" },
  },
  {
    label: "Can I publish a pricing page?",
    content:
      "Yes. Mark the payment links you want on it, and the hosted pricing page lists them, each with its buy button.",
  },
  {
    label: "Can customers cancel on their own?",
    content:
      "Only when you allow it. You also select whether their cancellation applies at once or at the end of the term.",
  },
];

useMarketingSeo({
  title: "Customer portal software and checkout",
  crumb: "Checkout and portal",
  parents: [{ name: "Product", path: "/product" }],
  description:
    "Customer portal software and a hosted checkout with your brand: payment links, a pricing page and self-serve billing. Cards go straight to your gateway.",
  og: {
    headline: "Checkout and portal",
    title: "A hosted checkout and a self-serve billing portal",
    description: "Card details go straight to your gateway.",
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
  why: "why it is safe",
  checkout: "the hosted checkout",
  portal: "the customer portal",
  links: "payment links",
  safe: "how links stay safe",
  how: "from link to subscription",
  moving: "moving your customers over",
  faq: "the checkout and portal questions",
};
</script>

<template>
  <div>
    <!-- 1. Hero -->
    <MkProductHero
      h1="A hosted checkout and a self-serve billing portal, with your brand"
      lede="Two Minute Billing gives you a hosted checkout, payment links, a public pricing page and a self-serve customer portal, each with your logo and colors. Card details go straight to your payment gateway, and customers change cards, pay invoices and manage their plan without writing to you. The [hosted checkout and portal guide](/help/guides/hosted-checkout-and-portal) has the setup."
      :reason="reason"
    >
      <template #proof>
        <ul class="cp-chips" aria-label="Ways to pay at checkout">
          <li>Cards</li>
          <li>Apple Pay</li>
          <li>Google Pay</li>
          <li>3-D Secure</li>
        </ul>
      </template>
      <MkIllustration
        name="IllCheckoutHero"
        :width="600"
        :height="460"
        alt="Example: a branded hosted checkout with the amount due today and its tax, and the customer portal behind it."
        eager
      />
    </MkProductHero>

    <!-- 2. Why it matters -->
    <MkProductWhy
      title="Checkout and portal pages that keep card numbers off your servers"
      text="The pages that take a card are the ones that most need to be tight. Card details go to [your own payment gateway](/product/payments), and every link that opens an account works once."
      :items="why"
    />

    <!-- 3. Hosted checkout -->
    <MkProductRow
      name="checkout"
      surface="plain"
      job="show"
      kicker="Hosted checkout"
      title="A checkout that shows what is due, with tax, before the buyer pays"
      text="The buyer selects a plan, enters their details and pays on a page with your logo and colors. What they see due is what they are charged. Apple Pay needs your domain registered with your gateway. Free trials and upgrades work as in [billing for SaaS](/solutions/saas)."
    >
      <template #visual>
        <MkShot
          src="/product/fragments/hosted-checkout-2026-10-27"
          alt="Hosted checkout: the buyer's details, the steps to pay, and the plan they are buying with the tax for each billing period"
          :width="2272"
          :height="912"
        />
      </template>
      <template #below>
        <MkProductPoints :items="checkout" wide class="mt-0!" />
      </template>
    </MkProductRow>

    <!-- 4. Customer portal: the page's own tool -->
    <MkFold id="portal" name="portal" surface="tint" job="answer">
      <UContainer class="cp-split">
        <div>
          <p class="mk-kicker mb-3">Customer portal</p>
          <h2 class="mk-h2 text-highlighted">
            A customer portal where you decide what customers can do
          </h2>
          <p class="cp-p">
            <MkProse
              text="Cards and backups, invoices, billing details, coupons, plan changes, pauses, skips and cancellations: each is a switch under Settings. Turn one on to see the portal change. Backup cards there also help [recover failed payments](/product/recovery)."
            />
          </p>
          <p class="cp-p">
            <MkProse
              text="We make the link, not the customer: you send it from the dashboard, or your app gets one through the API for a signed-in user, as in [sending a portal link](/help/guides/hosted-checkout-and-portal#send-a-customer-a-link)."
            />
          </p>
        </div>
        <MkProductPortal />
      </UContainer>
    </MkFold>

    <!-- 5. Payment links -->
    <MkProductRow
      :shot="{
        src: '/product/hosted-pages-2026-11-11',
        alt: 'Hosted pages settings: coupon codes, payment method permissions, and the cancel, pause and skip switches for the portal',
        scale: 1.45,
      }"
      name="links"
      surface="plain"
      job="show"
      flip
      kicker="Payment links"
      title="Sell from one link, or from a hosted pricing page"
      text="Sell a plan or a one-time product from one link, or publish a pricing page that lists the links you mark. The [checkout and portal recipe](/help/developers/recipes/checkout-and-portal) creates the same through the API."
    >
      <MkProductPoints :items="links" as="terms" />
    </MkProductRow>

    <!-- 6. Safe by design -->
    <MkProductRow
      name="safe"
      surface="tint"
      job="reassure"
      kicker="Safe by design"
      title="Links that work once, expire soon and can be revoked"
      text="A link you create for your app works for 60 minutes by default; a link you send by email works for five days, so a customer can open it later. Each one works once. How we protect the rest is on [our security page](/security)."
    >
      <template #visual>
        <figure class="mk-surface p-5">
          <figcaption class="cp-link-head">
            <span>Example: a portal link</span>
            <UBadge color="success" variant="subtle">Unused</UBadge>
          </figcaption>
          <div class="mt-3 truncate rounded-lg bg-elevated px-3 py-2 font-mono text-xs text-toned">
            billing.example.com/portal/session/••••••••••••
          </div>
          <dl class="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div class="rounded-lg border border-default px-3 py-2">
              <dt class="text-xs text-muted">Uses left</dt>
              <dd class="font-medium text-highlighted">1</dd>
            </div>
            <div class="rounded-lg border border-default px-3 py-2">
              <dt class="text-xs text-muted">Expires in</dt>
              <dd class="font-medium text-highlighted tabular-nums">60 min</dd>
            </div>
            <div class="rounded-lg border border-default px-3 py-2">
              <dt class="text-xs text-muted">Made by</dt>
              <dd class="font-medium text-highlighted">Your app, through the API</dd>
            </div>
            <div class="rounded-lg border border-default px-3 py-2">
              <dt class="text-xs text-muted">Opens</dt>
              <dd class="font-medium text-highlighted">The customer portal</dd>
            </div>
          </dl>
          <div class="mt-4 flex justify-end">
            <span
              class="rounded-lg border border-default px-3 py-1.5 text-xs font-medium text-highlighted"
              >Revoke</span
            >
          </div>
        </figure>
      </template>
      <template #below>
        <MkProductPoints :items="safe" wide class="mt-0!" />
      </template>
    </MkProductRow>

    <!-- 7. How it works -->
    <MkProductSteps
      title="From a link to a managed subscription"
      text="Your app hears about each step by webhook, and the first invoice is [a branded PDF](/product/invoicing) with its tax."
      :steps="steps"
    />

    <!-- 8. Moving over -->
    <MkProductMove
      what="your customers, their subscriptions and the references to their saved cards"
      lead="Your customers keep the cards they saved at your gateway. After the move, send each one a portal link, and they see their plan, invoices and cards with your brand."
    />

    <!-- 9. FAQ -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="Checkout and customer portal questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 10. Close -->
    <MkCta
      place="close"
      title="Take your first payment on a hosted checkout"
      accent="hosted checkout"
      description="Create a plan and a payment link, and share it. Buyers pay on a page with your brand, and their card goes to your gateway."
      shot="/product/hosted-pages-2026-11-11"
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
.cp-chips {
  display: grid;
  grid-template-columns: repeat(2, max-content);
  gap: 0.5rem;
  margin-top: 1.5rem;
}
@media (min-width: 640px) {
  .cp-chips {
    grid-template-columns: repeat(4, max-content);
  }
}
.cp-chips li {
  padding: 0.25rem 0.75rem;
  border-radius: 0.375rem;
  border: 1px solid var(--ui-border);
  background: var(--mk-card);
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--ui-text-toned);
}
.cp-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.65;
  color: var(--ui-text-muted);
}
.cp-split {
  display: grid;
  gap: 2.5rem;
}
@media (min-width: 1024px) {
  .cp-split {
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    gap: 4rem;
    align-items: center;
  }
}
.cp-link-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
</style>
