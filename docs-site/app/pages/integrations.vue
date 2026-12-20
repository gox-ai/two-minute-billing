<script setup lang="ts">
/**
 * Integrations: only connections that exist in the product today, each with its limits.
 * HubSpot and FirstPromoter facts: src/modules/hubspot/README.md and help guide 12.
 */
import PartnerLogo from "~/components/content/PartnerLogo.vue";
import MkBreadcrumbs from "~/components/marketing/MkBreadcrumbs.vue";
import MkByline from "~/components/marketing/MkByline.vue";
import MkCompanyStack from "~/components/marketing/MkCompanyStack.vue";
import MkCompanyTable from "~/components/marketing/MkCompanyTable.vue";
import MkCta from "~/components/marketing/MkCta.vue";
import MkCtaButton from "~/components/marketing/MkCtaButton.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkIllustration from "~/components/marketing/MkIllustration.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkLink from "~/components/marketing/MkLink.vue";
import type { PartnerLogoKey } from "~/utils/partner-logos";
import gatewayData from "../../data/gateways.json";

definePageMeta({ layout: "marketing", header: false, footer: false });

/** Written by the webhook reference generator. */
const hooks = Object.values(
  import.meta.glob<{ event_count: number }>("../../data/webhooks.json", {
    eager: true,
    import: "default",
  }),
)[0];

const freeBand = await useFreeBand();
const offers = await useCatalogOffers();

/** The page's last change (the byline's date), as the check date of its tables. */
const pageDates = useState<{ path: string; m?: string } | null>("tm-page-seo");
const checked = computed(() => pageDates.value?.m?.slice(0, 10));

const gateways = gatewayData.gateways;
const gatewayRows = gateways.map((g) => [
  g.name,
  [...g.methods, ...(g.payNowWallets ?? [])].join(", "),
  g.currencies,
]);

const hubspotRows = [
  [
    "Customer",
    "Contact and company",
    "Matched on the rule you set, with your field mappings, custom fields included.",
  ],
  [
    "Subscription",
    "Deal",
    "Only the statuses you map get a pipeline stage. The amount is the MRR, the ARR or the next billing amount.",
  ],
  ["Price", "Product", "Flat and per-unit prices only. Other price kinds are skipped."],
  [
    "Issued invoice",
    "A record of a custom object",
    "HubSpot Enterprise only, and off until you turn it on. Drafts never sync.",
  ],
  [
    "Billing summary",
    "A card on the record",
    "The subscription and the amount due, with a Create subscription action when you allow it.",
  ],
  ["Workflow", "Workflow actions", "Create or change a subscription from a HubSpot workflow."],
];

const fpRows = [
  ["A customer is created with a referral id", "A sign-up, with who referred them"],
  ["An invoice is paid", "A sale for the amount charged, after discounts and before tax"],
  ["A refund settles", "A refund, so the commission follows the money"],
  ["A subscription is cancelled", "A cancellation"],
];

const own = [
  {
    icon: "i-lucide-braces",
    name: "REST API",
    body: "A documented API for billing objects, with an idempotency key on every write.",
    to: "/help/developers/api-reference",
  },
  {
    icon: "i-lucide-chart-line",
    name: "Analytics API",
    body: "MRR, churn and cohorts, pulled into your own BI tool.",
    to: "/help/developers/concepts/analytics",
  },
  {
    icon: "i-lucide-webhook",
    name: "Webhooks",
    body: `${hooks ? `${hooks.event_count} event types. ` : ""}Each endpoint gets the ones it needs, with retries and a resend.`,
    to: "/help/developers/webhooks",
  },
  {
    icon: "i-lucide-package",
    name: "TypeScript SDK",
    body: "A typed client on npm, MIT licensed, with no dependencies.",
    to: "/help/developers/getting-started/sdks",
  },
  {
    icon: "i-lucide-terminal",
    name: "Command line",
    body: "Check which server, organization and key mode your key reaches, from a terminal.",
    to: "/help/developers/getting-started/command-line",
  },
  {
    icon: "i-lucide-bot",
    name: "AI assistants (MCP)",
    body: "A read-only MCP server, so an AI assistant can read your billing data.",
    to: "/help/developers/getting-started/connect-ai-assistants",
  },
  {
    icon: "i-lucide-mail",
    name: "Your mail server",
    body: "Billing email sent through your own SMTP, from your own domain.",
    to: "/help/guides/emails-and-branding",
  },
  {
    icon: "i-lucide-bell-ring",
    name: "Google Chat",
    body: "Failed payments, disputes and cancellations, posted to a shared space.",
    to: "/help/guides/notifications",
  },
];

const steps = [
  {
    title: "Connect a gateway",
    body: "Add your gateway account, and select the currencies and payment methods it handles.",
  },
  {
    title: "Connect HubSpot to a live business",
    body: "Approve the access, set the matching and conflict rules, then select Start first sync.",
  },
  {
    title: "Add your endpoints",
    body: "Subscribe each endpoint to the events it needs, and send a test event.",
  },
  {
    title: "Billing stays first",
    body: "Each tool works from its own queue. A slow or failed tool never stops a charge.",
  },
];

const faq = [
  {
    label: "Which payment gateways do you integrate with?",
    content:
      "Twelve: Stripe, PayPal, Razorpay, Square, Braintree, Checkout.com, Adyen, Mollie, Authorize.net, GoCardless, Cashfree and PayU. Connect your own accounts, and route each currency and payment method to the right one. Payments go straight to you.",
  },
  {
    label: "Does it work with PayPal and HubSpot?",
    content:
      "Yes, for PayPal subscriptions that Two Minute Billing bills. The customer, the subscription as a deal and, on HubSpot Enterprise, each issued invoice reach HubSpot. One-off PayPal payments that we did not bill do not reach HubSpot.",
  },
  {
    label: "Which HubSpot records does it write?",
    content:
      "Contacts, companies, deals and products, and invoices to a custom object when you turn that on. Products sync only flat and per-unit prices.",
  },
  {
    label: "Can I test the HubSpot link first?",
    content:
      "Not from a test business: HubSpot connects to live businesses only, so test data never reaches your sales team's CRM. Nothing is written to HubSpot until you select Start first sync, so you can set the rules first.",
  },
  {
    label: "Is HubSpot or Two Minute Billing the source of truth?",
    content:
      "Two Minute Billing owns every billing record. HubSpot gets a copy it can act on, and edits made there come back under the conflict rule you set.",
  },
  {
    label: "Does a HubSpot outage stop billing?",
    content:
      "No. Sync runs on its own queue, apart from the billing clock. A failed push is retried later and never rolls back a charge or an invoice.",
  },
  {
    label: "Do you have a Salesforce, Zapier or QuickBooks integration?",
    content:
      "No. There is no Salesforce, Zapier, QuickBooks or Xero integration today. Connect them through webhooks and the API, and tell us what you use.",
  },
  {
    label: "My tool is not listed. Can I still connect it?",
    content:
      "Yes. Subscribe a webhook endpoint to the events you need and call the API back. Tell us what you use, too. It shapes what we build next.",
    link: { text: "webhook endpoint", to: "/help/developers/webhooks" },
  },
];

useMarketingSeo({
  title: "PayPal HubSpot integration and gateways",
  crumb: "Integrations",
  description:
    "Connect 12 payment gateways on your own accounts, sync HubSpot both ways, send affiliate events to FirstPromoter, and send webhooks to your code.",
  og: {
    headline: "Billing integrations",
    title: "Billing integrations: 12 payment gateways, HubSpot, FirstPromoter and webhooks",
    description: "12 payment gateways, HubSpot, FirstPromoter and webhooks.",
  },
  faq,
  offers,
});

const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);
const points = [
  "Every feature is available in live mode, even when you pay nothing.",
  "Your own payment gateway account, so the money goes straight to you",
  "Your monthly price varies by billing range. We never take a share of revenue.",
];
const topics = {
  gateways: "the payment gateways",
  hubspot: "the HubSpot sync",
  "paypal-hubspot": "PayPal and HubSpot together",
  firstpromoter: "FirstPromoter",
  "own-code": "the API and webhooks",
  how: "how to connect",
  faq: "the integration questions",
};
</script>

<template>
  <div class="ig">
    <!-- 1. Hero: the answer on the left, the map of connections on the right -->
    <MkFold name="hero" surface="plain" job="hook" still class="mk-hero cmp-hero">
      <UContainer class="cmp-hero-grid">
        <div>
          <MkBreadcrumbs />
          <MkByline class="mt-3" />
          <h1 class="mk-h1 mt-4 text-highlighted">
            Billing integrations: 12 payment gateways, HubSpot, FirstPromoter and webhooks
          </h1>
          <p class="cmp-lede">
            Two Minute Billing connects to 12 payment gateways on your own accounts,
            <MkLink to="/help/guides/connect-integrations">syncs HubSpot both ways</MkLink>, sends
            affiliate events to FirstPromoter and sends webhooks to your own code. Billing always
            comes first: each tool works from its own queue, so a slow or failed tool never stops a
            charge, an invoice or a renewal.
          </p>
          <div class="mt-7 flex flex-wrap items-start gap-x-3 gap-y-3">
            <MkCtaButton place="hero" :reason="reason" class="items-start" />
            <UButton
              to="/help/guides/connect-a-payment-gateway"
              size="xl"
              color="neutral"
              variant="ghost"
              >Set up a gateway</UButton
            >
          </div>
        </div>
        <div class="cmp-in-draw">
          <MkIllustration
            name="IllPageHubIntegrations"
            :width="600"
            :height="460"
            alt="Payments come in through your gateway accounts: Stripe, PayPal, Adyen, Square, Authorize.net, Razorpay and five more. The billing engine syncs HubSpot both ways, sends affiliate events to FirstPromoter, sends webhooks to your endpoints, and sends email through your own mail server."
            eager
          />
        </div>
      </UContainer>
    </MkFold>

    <!-- 2. Payment gateways: the 12, what each takes, and the guide to connect it -->
    <MkFold id="gateways" name="gateways" surface="tint" job="show" :data-checked="checked">
      <UContainer>
        <div class="cmp-head">
          <p class="mk-kicker">Payment gateways</p>
          <h2 class="mk-h2 text-highlighted">Twelve payment gateways, on your own accounts</h2>
          <p>
            Connect several in one business, each for the currencies and payment methods you select,
            and each charge goes to the account that takes it. Payments settle in your own account,
            and <MkLink to="/product/payments">routing by currency and method</MkLink>
            works the same on every gateway.
          </p>
        </div>
        <MkCompanyTable
          caption="Payment gateways and the payment methods each one takes"
          :head="['Gateway', 'Payment methods', 'Currencies']"
          :rows="gatewayRows"
          source="each gateway's setup guide"
          source-to="/help/guides/connect-a-payment-gateway"
          :checked="checked"
        >
          <template #cell="{ row, col, text }">
            <span v-if="col === 0" class="ig-gw">
              <PartnerLogo
                :name="gateways[row]!.key as PartnerLogoKey"
                :area="500"
                :max-width="84"
              />
              <span class="sr-only">{{ text }}</span>
            </span>
            <template v-else>{{ text }}</template>
          </template>
        </MkCompanyTable>
        <ul class="ig-notes">
          <li>
            <UIcon name="i-lucide-info" class="mt-0.5 size-4 shrink-0" />
            PayPal takes PayPal wallet payments only. To take cards too, connect a second gateway.
          </li>
          <li>
            <UIcon name="i-lucide-clock" class="mt-0.5 size-4 shrink-0" />
            CyberSource (cards) is next. It is finishing its live checks.
          </li>
        </ul>
      </UContainer>
    </MkFold>

    <!-- 3. HubSpot: every record it writes, and its limits -->
    <MkFold id="hubspot" name="hubspot" surface="plain" job="show" :data-checked="checked">
      <UContainer>
        <div class="cmp-head">
          <p class="mk-kicker">HubSpot billing integration</p>
          <h2 class="mk-h2 text-highlighted">
            Two-way HubSpot sync for contacts, companies, deals and products
          </h2>
          <p>
            Connect a HubSpot portal to a business, and your sales team sees billing where they
            work. Two Minute Billing stays the owner of every billing record, and edits made in
            HubSpot come back under the rule you select. The steps are in the
            <MkLink to="/help/guides/connect-integrations">HubSpot setup guide</MkLink>.
          </p>
        </div>
        <MkCompanyTable
          caption="What the HubSpot sync writes, and what to know about each record"
          :head="['In Two Minute Billing', 'In HubSpot', 'What to know']"
          :rows="hubspotRows"
          source="our HubSpot setup guide"
          source-to="/help/guides/connect-integrations"
          :checked="checked"
        />
        <ul class="ig-facts">
          <li>
            <UIcon name="i-lucide-arrow-left-right" class="ig-fact-ico" />
            <span
              ><b>Edits come back.</b> A field changed on both sides follows your rule, or waits for
              you to select the value to keep. A blank value never overwrites yours.</span
            >
          </li>
          <li>
            <UIcon name="i-lucide-timer" class="ig-fact-ico" />
            <span
              ><b>Within minutes.</b> With autosync on, a change reaches HubSpot within minutes, and
              a full sync runs every 15 minutes.</span
            >
          </li>
          <li>
            <UIcon name="i-lucide-shield-check" class="ig-fact-ico" />
            <span
              ><b>Live businesses only.</b> A test business cannot connect, so test data never
              reaches the CRM your sales team uses.</span
            >
          </li>
        </ul>
      </UContainer>
    </MkFold>

    <!-- 4. PayPal and HubSpot together: the page's own tool -->
    <MkFold
      id="paypal-hubspot"
      name="paypal-hubspot"
      surface="dark"
      job="answer"
      class="mk-band cmp-band"
    >
      <UContainer class="ig-pp">
        <div>
          <p class="mk-kicker ig-band-kicker">PayPal and HubSpot</p>
          <h2 class="mk-h2">PayPal and HubSpot together, through your billing</h2>
          <p class="cmp-band-p">
            Yes, for PayPal subscriptions that Two Minute Billing bills: the customer, the
            subscription and its amount, the amount due and, on HubSpot Enterprise, each issued
            invoice reach HubSpot. No for PayPal payments that we did not bill, such as a one-off
            payment taken in PayPal itself.
          </p>
          <p class="cmp-band-p">
            The answer comes from the billing sync, not a separate PayPal app, so it works the same
            on every gateway. Select yours to check. The steps are in the
            <MkLink to="/help/guides/connect-a-payment-gateway/paypal">PayPal setup guide</MkLink>.
          </p>
        </div>
        <MkCompanyStack :event-count="hooks?.event_count" />
      </UContainer>
    </MkFold>

    <!-- 5. FirstPromoter -->
    <MkFold
      id="firstpromoter"
      name="firstpromoter"
      surface="tint"
      job="show"
      :data-checked="checked"
    >
      <UContainer>
        <div class="cmp-head">
          <p class="mk-kicker">Affiliates</p>
          <h2 class="mk-h2 text-highlighted">FirstPromoter commission that follows the money</h2>
          <p>
            Paste your FirstPromoter API key and account id; they are stored encrypted and never
            shown again. Each event is sent right away and retried if it fails, matched by the
            referral id you store on the customer in a custom field.
          </p>
        </div>
        <MkCompanyTable
          caption="What Two Minute Billing sends to FirstPromoter"
          :head="['In Two Minute Billing', 'Sent to FirstPromoter']"
          :rows="fpRows"
          source="our FirstPromoter setup guide"
          source-to="/help/guides/connect-integrations#send-affiliate-events-to-firstpromoter"
          :checked="checked"
        />
        <ul class="ig-notes">
          <li>
            <UIcon name="i-lucide-info" class="mt-0.5 size-4 shrink-0" />
            A customer with no referral id is not a referral, and a fully discounted invoice sends
            no sale.
          </li>
          <li>
            <UIcon name="i-lucide-flask-conical" class="mt-0.5 size-4 shrink-0" />
            A test business sends events too, so connect it only to a FirstPromoter account that
            accepts test sales.
          </li>
        </ul>
      </UContainer>
    </MkFold>

    <!-- 6. Your own code -->
    <MkFold id="own-code" name="own-code" surface="plain" job="prove">
      <UContainer>
        <div class="cmp-head">
          <p class="mk-kicker">Your own code</p>
          <h2 class="mk-h2 text-highlighted">An API, webhooks and an SDK for every other tool</h2>
          <p>
            For a tool that is not listed, subscribe an endpoint to the events it needs and call the
            API back. There is no Salesforce, Zapier, QuickBooks or Xero integration today. More
            depth is on the <MkLink to="/solutions/developers">developers page</MkLink>.
          </p>
        </div>
        <ul class="ig-own">
          <li v-for="o in own" :key="o.name">
            <NuxtLink :to="o.to" class="ig-own-card">
              <span class="mk-tile size-10!" aria-hidden="true"
                ><UIcon :name="o.icon" class="size-5"
              /></span>
              <span class="ig-own-name">{{ o.name }}</span>
              <span class="ig-own-body">{{ o.body }}</span>
            </NuxtLink>
          </li>
        </ul>
      </UContainer>
    </MkFold>

    <!-- 7. How it works -->
    <MkFold id="how" name="how" surface="tint" job="show">
      <UContainer>
        <div class="cmp-head">
          <p class="mk-kicker">How it works</p>
          <h2 class="mk-h2 text-highlighted">Connect a gateway, HubSpot and your own endpoints</h2>
          <p>
            Each business connects its own tools on its Integrations page, and you need the admin
            role to connect one. Start in
            <MkLink to="/help/developers/getting-started/test-and-live">test mode</MkLink>
            with a test gateway and a webhook endpoint.
          </p>
        </div>
        <ol class="ig-steps">
          <li v-for="(s, i) in steps" :key="s.title">
            <span class="ig-step-n" aria-hidden="true">{{ String(i + 1).padStart(2, "0") }}</span>
            <h3 class="ig-step-t">{{ s.title }}</h3>
            <p>{{ s.body }}</p>
          </li>
        </ol>
      </UContainer>
    </MkFold>

    <!-- 8. FAQ: the numbered box, then the ask card -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="Billing integration questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 9. Close -->
    <MkCta
      place="close"
      title="Connect your stack in test mode"
      accent="test mode"
      description="Sign up free, connect a test gateway and a webhook endpoint, and watch the events arrive. HubSpot connects when you go live."
      shot="/product/subscriptions-2026-11-11"
      data-fold="close"
      data-surface="tint"
      data-job="act"
    />

    <MkKit title="Connect your billing stack" :reason="reason" :points="points" :topics="topics" />
  </div>
</template>

<style scoped>
.ig :deep(.cmp-head > p),
.ig :deep(.cmp-band-p) {
  max-width: 65ch;
}
.ig-gw {
  display: inline-flex;
  align-items: center;
  min-height: 1.75rem;
}
.ig-notes {
  display: grid;
  gap: 0.5rem;
  margin-top: 1.25rem;
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-toned);
}
.ig-notes li {
  display: flex;
  gap: 0.5rem;
}
.ig-notes :deep(svg) {
  color: var(--ui-text-dimmed);
}
.ig-facts {
  display: grid;
  gap: 1.25rem;
  margin-top: 2rem;
}
@media (min-width: 1024px) {
  .ig-facts {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 2rem;
  }
}
.ig-facts li {
  display: flex;
  gap: 0.75rem;
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-toned);
}
.ig-facts b {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.ig-fact-ico {
  flex: none;
  width: 1.25rem;
  height: 1.25rem;
  margin-top: 0.125rem;
  color: var(--ui-primary);
}
.ig-pp {
  display: grid;
  gap: 2.5rem;
}
@media (min-width: 1024px) {
  .ig-pp {
    grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr);
    align-items: center;
    gap: 4rem;
  }
}
.ig-band-kicker {
  color: var(--mk-night-label);
}
.ig-own {
  display: grid;
  gap: 1rem;
}
@media (min-width: 640px) {
  .ig-own {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (min-width: 1024px) {
  .ig-own {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.ig-own {
  align-items: start;
}
.ig-own-card {
  display: grid;
  gap: 0.5rem;
  padding: 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.875rem;
  background: var(--mk-card);
  transition: border-color 0.15s ease;
}
.ig-own-card:hover {
  border-color: var(--mk-spoke);
}
.ig-own-name {
  margin-top: 0.25rem;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.ig-own-body {
  font-size: 0.875rem;
  line-height: 1.55;
  color: var(--ui-text-muted);
}
.ig-steps {
  display: grid;
  gap: 1.5rem;
  counter-reset: none;
}
@media (min-width: 640px) {
  .ig-steps {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (min-width: 1024px) {
  .ig-steps {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.ig-steps li {
  padding-top: 1rem;
  border-top: 1px solid var(--ui-border);
}
.ig-step-n {
  font-family: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.75rem;
  color: var(--ui-text-dimmed);
}
.ig-step-t {
  margin-top: 0.5rem;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.ig-steps p {
  margin-top: 0.375rem;
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-muted);
}
</style>
