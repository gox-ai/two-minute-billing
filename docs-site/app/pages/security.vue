<script setup lang="ts">
/**
 * Security, and the home of the vulnerability policy (SECURITY.md in the repository root).
 * Only what the code enforces. Never "PCI compliant"; nothing about certifications or audit
 * reports either way; no backups, residency or uptime claims. Links /sub-processors.
 */
import MkBreadcrumbs from "~/components/marketing/MkBreadcrumbs.vue";
import MkByline from "~/components/marketing/MkByline.vue";
import MkCompanyTable from "~/components/marketing/MkCompanyTable.vue";
import MkCopy from "~/components/marketing/MkCopy.vue";
import MkCta from "~/components/marketing/MkCta.vue";
import MkCtaButton from "~/components/marketing/MkCtaButton.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkIllustration from "~/components/marketing/MkIllustration.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkLink from "~/components/marketing/MkLink.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

const freeBand = await useFreeBand();
const offers = await useCatalogOffers();
const repo = useRepoUrl();
const pageDates = useState<{ path: string; m?: string } | null>("tm-page-seo");
const checked = computed(() => pageDates.value?.m?.slice(0, 10));

/** What we claim, and how the product enforces each claim. */
const claims = [
  [
    "Card numbers never reach our servers",
    "Card fields are hosted by your gateway. We store its reference, the last four digits and the expiry.",
  ],
  [
    "Ledger rows are never edited or deleted",
    "The application's database role has no right to change or delete a ledger row.",
  ],
  [
    "The audit log is append-only",
    "The application's database role can only read and add audit entries.",
  ],
  [
    "One organization cannot read another's data",
    "Each request runs in a database session scoped to its organization.",
  ],
  [
    "Gateway credentials are encrypted",
    "AES-256-GCM before they are stored. The API never returns them.",
  ],
  ["Webhooks are signed", "HMAC-SHA256 over the raw body, with a secret you can rotate."],
];

const notClaimed = [
  "PCI compliance for your business. SAQ-A is the scope card data adds; your assessment is your own.",
  "Uptime figures, where Cloud data is hosted, or how Cloud backups are kept. Ask us for these.",
  "Anything this page does not state. If your review needs it, we answer in writing.",
];

const cards = [
  {
    icon: "i-lucide-monitor",
    title: "Typed in the browser",
    body: "The customer enters the card on a field your gateway hosts.",
  },
  {
    icon: "i-lucide-vault",
    title: "Stored by your gateway",
    body: "Your gateway keeps the card and returns a reference.",
  },
  {
    icon: "i-lucide-link",
    title: "We keep the reference",
    body: "With the last four digits and the expiry. Never the number.",
  },
  {
    icon: "i-lucide-credit-card",
    title: "Charged by reference",
    body: "Each renewal tells your gateway which saved card to charge.",
  },
];

const pci = [
  {
    icon: "i-lucide-shield-check",
    title: "3-D Secure on the page",
    body: "When the bank asks for authentication, the customer completes it on the checkout or portal page.",
  },
  {
    icon: "i-lucide-key-round",
    title: "Single-use portal links",
    body: "A portal link works once. A link you make expires after an hour; a link sent by email lasts five days unless you change it.",
  },
];

const money = [
  {
    icon: "i-lucide-book-lock",
    title: "Append-only ledger",
    body: "Balances come from double-entry records. A correction is a new entry. In a live business, the database refuses to edit or delete a ledger row.",
  },
  {
    icon: "i-lucide-file-lock",
    title: "Issued invoices are fixed",
    body: "Amounts on a posted invoice never change. A correction is a credit note with its own reason.",
  },
  {
    icon: "i-lucide-hourglass",
    title: "A timeout is not a decline",
    body: "When a gateway answer is lost, the payment stays pending until the gateway confirms what happened.",
  },
  {
    icon: "i-lucide-flask-conical",
    title: "Test data stays test data",
    body: "A test business can be wiped clean to start again. Live ledgers cannot.",
  },
];

const access = [
  {
    icon: "i-lucide-users",
    title: "Fixed and custom roles",
    body: "Five fixed roles, or a custom role with only the permissions you select. Nobody can give more than they hold.",
  },
  {
    icon: "i-lucide-fingerprint",
    title: "Passkeys",
    body: "Sign in with a passkey, with no email or password. A passkey counts as a second factor.",
  },
  {
    icon: "i-lucide-smartphone",
    title: "Two-factor sign-in",
    body: "An authenticator app or a passkey, with recovery codes for the day a phone is lost. Admins can require it for everyone.",
  },
  {
    icon: "i-lucide-monitor-smartphone",
    title: "Sessions you can see",
    body: "List the browsers signed in and sign out any of them. A password reset signs out all of them.",
  },
  {
    icon: "i-lucide-text-cursor-input",
    title: "Passwords screened",
    body: "Common passwords are refused. An optional breached-password check never sends the password itself.",
  },
  {
    icon: "i-lucide-log-in",
    title: "Google sign-in",
    body: "Matched on the Google account itself, not on an email address someone could later take over.",
  },
];

const audit = [
  {
    icon: "i-lucide-user-check",
    title: "The person or the key",
    body: "Dashboard changes name the signed-in person. API changes name the key. A change made through Billy names the member, via Billy.",
  },
  {
    icon: "i-lucide-diff",
    title: "Before and after",
    body: "Each entry keeps the changed values, so you can see what a setting was before.",
  },
  {
    icon: "i-lucide-scroll-text",
    title: "Gateway and request logs",
    body: "Every call to your gateway and its response, and every API request, with secrets hidden before they are stored.",
  },
  {
    icon: "i-lucide-webhook",
    title: "Signed webhooks",
    body: "Your endpoint checks the signature on each delivery, and you rotate the secret at any time.",
  },
];

const isolation = [
  {
    icon: "i-lucide-building-2",
    title: "Scoped to your organization",
    body: "Each read and write of your billing records runs in a database session limited to your organization, so the database itself filters out every other organization's rows.",
  },
  {
    icon: "i-lucide-globe-lock",
    title: "No calls to private networks",
    body: "A webhook or logo address that resolves to a private or local network is refused, redirects included.",
  },
  {
    icon: "i-lucide-gauge",
    title: "Rate limits",
    body: "Requests are counted per API key, per signed-in member and on the sign-in and sign-up pages, so a guesser hits a ceiling.",
  },
  {
    icon: "i-lucide-shield",
    title: "Security headers",
    body: "The API and the dashboard send security headers that stop the dashboard loading in another site's frame.",
  },
];

const billy = [
  {
    icon: "i-lucide-user-check",
    title: "The member's permissions",
    body: "Each look-up goes through the API with the member's sign-in. Billy never has more access than the member.",
  },
  {
    icon: "i-lucide-eye-off",
    title: "Private conversations",
    body: "A member's conversations are their own. Screenshots are deleted with the conversation, and in all cases after 90 days.",
  },
  {
    icon: "i-lucide-mouse-pointer-click",
    title: "Changes need a click",
    body: "Off until an owner or admin turns them on. Money changes need a second switch and a second confirmation.",
  },
  {
    icon: "i-lucide-brain",
    title: "Not used for training",
    body: "Two Minute Billing does not use your billing data to train AI models.",
  },
];

const billySettings = [
  { label: "Billy", hint: "Members can ask Billy questions.", on: true },
  {
    label: "Let Billy take actions",
    hint: "Billy prepares changes that a member confirms.",
    on: false,
  },
  { label: "Allow money actions", hint: "Refunds, credit notes and payments.", on: false },
];

const keys = [
  {
    icon: "i-lucide-sliders-horizontal",
    title: "Access per key",
    body: "Full access, read only, or read and write per resource. A reporting job gets a key that changes nothing.",
  },
  {
    icon: "i-lucide-flask-conical",
    title: "One mode per key",
    body: "A key works in test or in live. A test key cannot reach live data, by id or by mistake.",
  },
  {
    icon: "i-lucide-hash",
    title: "Stored as hashes",
    body: "API keys, portal links and checkout links are stored hashed. The plain value is shown once.",
  },
  {
    icon: "i-lucide-lock",
    title: "Gateway keys encrypted",
    body: "Your gateway credentials are encrypted with AES-256-GCM and never returned through the API.",
  },
];

const apiKeys = [
  { name: "Reporting job", scope: "Read only", mode: "Live" },
  { name: "Backend", scope: "Custom", mode: "Live" },
  { name: "CI tests", scope: "Full access", mode: "Test" },
];

const roles = ["Owner", "Admin", "Manager", "Ops", "Developer", "Your custom role"];

const faq = [
  {
    label: "Do you store card numbers?",
    content:
      "No. Card details go from your customer's browser to your payment gateway, which stores them. We keep a reference to the saved card and its last four digits, never the number.",
  },
  {
    label: "Can my team's test work email a real customer?",
    content:
      "No. Test businesses send email only to members of your team, and test keys cannot reach live data.",
  },
  {
    label: "Can I see who changed a price or cancelled a subscription?",
    content:
      "Yes. The audit log records who made each change, from the dashboard or through the API, with the values before and after.",
  },
  {
    label: "Does Billy send my billing data to an AI provider?",
    content:
      "Yes. Billy sends your question and the records it read to the AI model: OpenAI on Cloud, or your own provider when you add your own key. On a self-hosted installation, you can use a local model, and the data stays on your servers. Every company that processes your data is on our sub-processors page.",
    link: { text: "sub-processors page", to: "/sub-processors" },
  },
];

useMarketingSeo({
  title: "Billing security and PCI SAQ-A scope",
  crumb: "Security",
  description:
    "Card numbers never reach our servers, money lives in an append-only ledger, and an audit log names who changed what. Report a vulnerability privately.",
  og: {
    headline: "Billing security",
    title: "Billing security: PCI DSS SAQ-A scope, a ledger and an audit log",
    description: "PCI DSS SAQ-A scope. Append-only ledger. Audit log.",
  },
  faq,
  offers,
});

const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);
const points = [
  "Card numbers stay with your own payment gateway",
  "Every change in the audit log, with a name next to it",
  "Every feature is available in live mode, even when you pay nothing.",
];
const topics = {
  claims: "what we claim",
  cards: "card data and SAQ-A scope",
  ledger: "the ledger",
  access: "roles and sign-in",
  audit: "the audit log",
  isolation: "isolation",
  billy: "Billy and your data",
  keys: "API keys",
  report: "reporting a vulnerability",
  faq: "the security questions",
};
</script>

<template>
  <div class="sec">
    <!-- 1. Hero -->
    <MkFold name="hero" surface="plain" job="hook" still class="mk-hero cmp-hero">
      <UContainer class="cmp-hero-grid">
        <div>
          <MkBreadcrumbs />
          <MkByline class="mt-3" />
          <h1 class="mk-h1 mt-4 text-highlighted">
            Billing security that keeps card numbers off your servers
          </h1>
          <p class="cmp-lede">
            Two Minute Billing keeps card numbers off its servers: they go from your customer's
            browser to your payment gateway, so card data keeps your PCI DSS scope at SAQ-A. Money
            is recorded in an append-only ledger, the audit log names who changed what, and test
            data cannot reach a live customer.
          </p>
          <p class="sec-hero-links">
            <NuxtLink to="/sub-processors">Sub-processors</NuxtLink>
            <span aria-hidden="true">·</span>
            <a href="#report">Report a vulnerability</a>
          </p>
          <div class="mt-6 flex flex-wrap items-start gap-x-3 gap-y-3">
            <MkCtaButton place="hero" :reason="reason" class="items-start" />
          </div>
        </div>
        <div class="cmp-in-reveal">
          <MkIllustration
            name="IllSecurityHero"
            :width="600"
            :height="460"
            alt="An audit log entry records a subscription cancelled from the dashboard by a named team member; card numbers never reach our servers, which keeps PCI DSS scope at SAQ-A; test and live are kept apart."
            eager
          />
        </div>
      </UContainer>
    </MkFold>

    <!-- 2. What we claim, and what we do not -->
    <MkFold id="claims" name="claims" surface="tint" job="reassure" :data-checked="checked">
      <UContainer>
        <div class="cmp-head">
          <p class="mk-kicker">For your security review</p>
          <h2 class="mk-h2 text-highlighted">What we claim, and what we do not</h2>
          <p>
            Every claim on this page is something the product enforces in its code, and the code is
            open source, so your reviewers can read it. Each one says how.
          </p>
        </div>
        <MkCompanyTable
          caption="What Two Minute Billing claims, and how the product enforces it"
          :head="['We claim', 'How it is enforced']"
          :rows="claims"
          source="the Two Minute Billing source code"
          :source-to="repo"
          :checked="checked"
        />
        <div class="sec-not">
          <h3 class="mk-h3 text-highlighted">What this page does not claim</h3>
          <ul>
            <li v-for="n in notClaimed" :key="n">
              <UIcon name="i-lucide-minus" class="mt-1 size-4 shrink-0" />
              <span>{{ n }}</span>
            </li>
          </ul>
        </div>
      </UContainer>
    </MkFold>

    <!-- 3. Cards and SAQ-A scope -->
    <MkFold id="cards" name="cards" surface="plain" job="show">
      <UContainer class="sec-zig">
        <div>
          <p class="mk-kicker">PCI DSS SAQ-A</p>
          <h2 class="mk-h2 text-highlighted">Card data stays with your gateway</h2>
          <p class="sec-p">
            Card numbers go from your customer's browser straight to your
            <MkLink to="/product/checkout-portal">hosted checkout</MkLink> field at your payment
            gateway. They never reach our servers or yours, so the card data in your billing stays
            in SAQ-A scope.
          </p>
          <ol class="sec-flow">
            <li v-for="(c, i) in cards" :key="c.title">
              <span class="sec-flow-n" aria-hidden="true">{{ i + 1 }}</span>
              <span
                ><b>{{ c.title }}.</b> {{ c.body }}</span
              >
            </li>
          </ol>
          <ul class="sec-points sec-points-1">
            <li v-for="p in pci" :key="p.title">
              <UIcon :name="p.icon" class="sec-ico" />
              <span
                ><b>{{ p.title }}.</b> {{ p.body }}</span
              >
            </li>
          </ul>
        </div>
        <div class="mk-surface p-5" role="img" aria-labelledby="sec-flow">
          <span id="sec-flow" class="sr-only"
            >The card goes from the customer's browser to your gateway, which stores it. Two Minute
            Billing keeps only a reference.</span
          >
          <ol class="grid gap-3" aria-hidden="true">
            <li class="flex items-center gap-3 rounded-[14px] border border-default p-4">
              <UIcon name="i-lucide-monitor" class="size-6 text-(--mk-plain)" />
              <span
                ><span class="block font-medium text-highlighted">Customer's browser</span
                ><span class="text-xs text-muted">Types the card</span></span
              >
            </li>
            <li
              class="mk-billing flex items-center gap-3 rounded-[14px] border border-(--mk-mark-line) bg-(--mk-mark-soft) p-4"
            >
              <UIcon name="i-lucide-vault" class="mk-ico size-6" />
              <span
                ><span class="block font-medium text-highlighted">Your gateway</span
                ><span class="text-xs text-muted">Stores the card</span></span
              >
            </li>
            <li class="flex items-center gap-3 rounded-[14px] border border-default p-4">
              <span class="mk-mark" />
              <span
                ><span class="block font-medium text-highlighted">Two Minute Billing</span
                ><span class="text-xs text-muted"
                  >Keeps a reference, the last four and the expiry</span
                ></span
              >
            </li>
          </ol>
        </div>
      </UContainer>
    </MkFold>

    <!-- 4. Ledger and invoices -->
    <MkFold id="ledger" name="ledger" surface="tint" job="prove">
      <UContainer class="sec-zig sec-flip sec-top">
        <div>
          <p class="mk-kicker">Append-only ledger</p>
          <h2 class="mk-h2 text-highlighted">An append-only ledger and invoices that stay fixed</h2>
          <p class="sec-p">
            Finance can trust a number when nothing behind it can be edited after the fact. The
            database enforces it, not only the application. Read how the
            <MkLink to="/product/invoicing">invoices and credit notes</MkLink> work.
          </p>
          <ul class="sec-points">
            <li v-for="p in money" :key="p.title">
              <UIcon :name="p.icon" class="sec-ico" />
              <span
                ><b>{{ p.title }}.</b> {{ p.body }}</span
              >
            </li>
          </ul>
        </div>
        <MkIllustration
          name="IllLedger"
          :width="600"
          :height="420"
          alt="An append-only ledger: two invoices, a payment and a ₹500.00 credit note leave ₹3,038.82 owed."
        />
      </UContainer>
    </MkFold>

    <!-- 5. Access -->
    <MkFold id="access" name="access" surface="plain" job="show">
      <UContainer class="sec-zig">
        <div>
          <p class="mk-kicker">Access control</p>
          <h2 class="mk-h2 text-highlighted">
            Roles, passkeys and two-factor sign-in for your team
          </h2>
          <p class="sec-p">
            Each person gets their own login, a role in each organization and a second factor. The
            steps are in <MkLink to="/help/guides/your-team">your team and roles</MkLink>.
          </p>
          <ul class="sec-points">
            <li v-for="p in access" :key="p.title">
              <UIcon :name="p.icon" class="sec-ico" />
              <span
                ><b>{{ p.title }}.</b> {{ p.body }}</span
              >
            </li>
          </ul>
        </div>
        <div class="mk-surface p-5" role="img" aria-labelledby="sec-roles">
          <span id="sec-roles" class="sr-only"
            >Five fixed roles: Owner, Admin, Manager, Ops and Developer, and a custom role.
            Two-factor sign-in is required for the organization.</span
          >
          <div aria-hidden="true">
            <div class="text-sm font-semibold text-highlighted">Roles</div>
            <div class="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
              <UBadge v-for="r in roles" :key="r" color="neutral" variant="outline" size="lg">{{
                r
              }}</UBadge>
            </div>
            <div
              class="mt-5 flex items-center justify-between gap-3 rounded-lg bg-elevated px-3 py-2.5 text-sm"
            >
              <span class="flex items-center gap-2 text-highlighted">
                <UIcon name="i-lucide-shield-alert" class="size-4 text-(--mk-plain)" />
                Require two-factor sign-in
              </span>
              <span class="sec-on rounded-full px-2 py-0.5 text-xs font-semibold">On</span>
            </div>
          </div>
        </div>
      </UContainer>
    </MkFold>

    <!-- 6. Audit log and signed webhooks -->
    <MkFold id="audit" name="audit" surface="tint" job="prove">
      <UContainer>
        <div class="cmp-head">
          <p class="mk-kicker">Audit log</p>
          <h2 class="mk-h2 text-highlighted">
            An audit log of who changed what, with the values before and after
          </h2>
          <p>
            The audit log covers changes made in the dashboard and through the API, across the
            organization and in each business. It is append-only by database permissions: entries
            can be added and read, never changed. Webhook signatures are described in the
            <MkLink to="/help/developers/webhooks">webhooks guide</MkLink>.
          </p>
        </div>
        <ul class="sec-grid">
          <li v-for="p in audit" :key="p.title">
            <UIcon :name="p.icon" class="sec-ico" />
            <b>{{ p.title }}</b>
            <span>{{ p.body }}</span>
          </li>
        </ul>
      </UContainer>
    </MkFold>

    <!-- 7. Isolation and outbound safety -->
    <MkFold id="isolation" name="isolation" surface="dark" job="reassure" class="mk-band cmp-band">
      <UContainer>
        <div class="cmp-head">
          <h2 class="mk-h2">Your data stays in your organization</h2>
          <p class="cmp-band-lead">
            Another customer cannot read your records, and a bad address cannot turn our servers
            against a private network.
          </p>
        </div>
        <ul class="sec-grid sec-grid-dark">
          <li v-for="p in isolation" :key="p.title">
            <UIcon :name="p.icon" class="sec-ico" />
            <b>{{ p.title }}</b>
            <span>{{ p.body }}</span>
          </li>
        </ul>
      </UContainer>
    </MkFold>

    <!-- 8. Billy and AI -->
    <MkFold id="billy" name="billy" surface="plain" job="reassure">
      <UContainer class="sec-zig sec-flip">
        <div>
          <p class="mk-kicker">AI assistant</p>
          <h2 class="mk-h2 text-highlighted">Billy reads only what your role allows</h2>
          <p class="sec-p">
            Billy is the AI assistant in the dashboard. On Cloud it uses OpenAI, or your own model
            provider when you add your own key; every company that processes your data is on the
            <MkLink to="/sub-processors">sub-processors list</MkLink>. An owner can turn Billy off
            for the whole organization, and AI tools you connect through MCP are read-only.
          </p>
          <ul class="sec-points">
            <li v-for="p in billy" :key="p.title">
              <UIcon :name="p.icon" class="sec-ico" />
              <span
                ><b>{{ p.title }}.</b> {{ p.body }}</span
              >
            </li>
          </ul>
        </div>
        <div class="mk-surface overflow-hidden" role="img" aria-labelledby="sec-billy">
          <span id="sec-billy" class="sr-only"
            >Settings, Billy: Billy is on, Let Billy take actions is off, Allow money actions is
            off. The model is included with your plan, or your own key.</span
          >
          <div aria-hidden="true">
            <div
              class="flex items-center gap-2 border-b border-default px-5 py-3.5 text-sm font-semibold text-highlighted"
            >
              <UIcon name="i-lucide-sparkles" class="size-4 text-(--mk-plain)" />
              Settings · Billy
            </div>
            <ul class="divide-y divide-default">
              <li
                v-for="b in billySettings"
                :key="b.label"
                class="flex items-center gap-3 px-5 py-3 text-sm"
              >
                <span class="min-w-0 flex-1">
                  <span class="block text-highlighted">{{ b.label }}</span>
                  <span class="block text-xs text-muted">{{ b.hint }}</span>
                </span>
                <span class="sec-tog" :class="{ 'is-on': b.on }" />
              </li>
              <li class="flex items-center gap-3 px-5 py-3 text-sm">
                <span class="min-w-0 flex-1">
                  <span class="block text-highlighted">Model</span>
                  <span class="block text-xs text-muted"
                    >Included with your plan, or your own key</span
                  >
                </span>
              </li>
            </ul>
          </div>
        </div>
      </UContainer>
    </MkFold>

    <!-- 9. Keys and tokens; self-hosted -->
    <MkFold id="keys" name="keys" surface="tint" job="show">
      <UContainer class="sec-zig">
        <div>
          <p class="mk-kicker">Keys and tokens</p>
          <h2 class="mk-h2 text-highlighted">API keys with the access each job needs</h2>
          <p class="sec-p">
            Each key works in one mode, with the access you select, and can be rotated with an
            overlap or revoked at once. To keep billing data on your own servers, run the
            <MkLink to="/open-source">open-source engine</MkLink> yourself; the gateway, mail server
            and model provider you connect still get what you send them.
          </p>
          <ul class="sec-points">
            <li v-for="p in keys" :key="p.title">
              <UIcon :name="p.icon" class="sec-ico" />
              <span
                ><b>{{ p.title }}.</b> {{ p.body }}</span
              >
            </li>
          </ul>
        </div>
        <div class="mk-surface overflow-hidden" role="img" aria-labelledby="sec-keys">
          <span id="sec-keys" class="sr-only"
            >Three API keys: a read-only live key for a reporting job, a live key with custom access
            for the backend, and a test key for CI.</span
          >
          <div aria-hidden="true">
            <div class="border-b border-default px-5 py-3.5 text-sm font-semibold text-highlighted">
              API keys
            </div>
            <ul class="divide-y divide-default">
              <li
                v-for="k in apiKeys"
                :key="k.name"
                class="flex items-center gap-3 px-5 py-3 text-sm"
              >
                <UIcon name="i-lucide-key-round" class="size-4 shrink-0 text-muted" />
                <span class="min-w-0 flex-1 truncate text-highlighted">{{ k.name }}</span>
                <UBadge color="neutral" variant="outline">{{ k.scope }}</UBadge>
                <UBadge :color="k.mode === 'Test' ? 'warning' : 'success'" variant="subtle">{{
                  k.mode
                }}</UBadge>
              </li>
            </ul>
          </div>
        </div>
      </UContainer>
    </MkFold>

    <!-- 10. Report a vulnerability: the policy, as in SECURITY.md -->
    <MkFold id="report" name="report" surface="plain" job="answer">
      <UContainer class="sec-report">
        <div>
          <p class="mk-kicker">Vulnerability policy</p>
          <h2 class="mk-h2 text-highlighted">Report a vulnerability</h2>
          <p class="sec-p">
            We handle money and customer data, so we take reports seriously and are grateful for
            them. Email us privately. Do not open a public issue, pull request or discussion for a
            security problem.
          </p>
          <p class="sec-mail">
            <UIcon name="i-lucide-shield-alert" class="size-5 shrink-0 text-(--mk-plain)" />
            <MkCopy kind="email" :value="SECURITY_EMAIL" />
          </p>
          <p class="sec-p">
            We acknowledge your report, keep you updated while we correct it, and agree a disclosure
            date with you. Give us a reasonable chance to release a fix before you disclose it.
            Security fixes go into the latest release.
          </p>
        </div>
        <div class="sec-policy">
          <div>
            <h3 class="mk-h3 text-highlighted">What to include</h3>
            <ul>
              <li>What the issue is, and what an attacker could do with it</li>
              <li>The steps or a proof of concept to reproduce it</li>
              <li>The version or commit you tested, and whether it was self-hosted or Cloud</li>
              <li>How you want to be credited, if at all</li>
            </ul>
          </div>
          <div>
            <h3 class="mk-h3 text-highlighted">Scope</h3>
            <ul>
              <li>
                In scope: the engine, the dashboard, hosted checkout and customer portal, the API
                and the SDK.
              </li>
              <li>
                Out of scope: services we integrate with (report those to the provider), denial of
                service through volume alone, and findings that need an account or machine that is
                already compromised.
              </li>
              <li>
                Test on your own self-hosted instance or a test business. Never access, change or
                delete data that is not yours.
              </li>
            </ul>
          </div>
        </div>
      </UContainer>
    </MkFold>

    <!-- 11. FAQ -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="Billing security questions"
      data-fold="faq"
      data-surface="tint"
      data-job="answer"
    />

    <!-- 12. Close -->
    <MkCta
      place="close"
      title="Have a security review to run?"
      accent="security review"
      description="Tell us what your team needs to see, and we walk them through it: the card flow, PCI DSS scope, roles, the audit log and our sub-processors."
      :secondary="{ label: 'Contact us', to: '/contact' }"
      shot="/product/invoice-detail-2026-11-11"
      data-fold="close"
      data-surface="plain"
      data-job="act"
    />

    <MkKit
      title="Bill securely on your own gateway"
      :reason="reason"
      :points="points"
      :topics="topics"
    />
  </div>
</template>

<style scoped>
.sec-hero-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 1rem;
  font-size: 0.9375rem;
  color: var(--ui-text-dimmed);
}
.sec-hero-links a {
  color: var(--ui-primary);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.sec :deep(.cmp-head > p),
.sec .sec-p {
  max-width: 65ch;
}
.sec-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.sec-zig {
  display: grid;
  gap: 2.5rem;
}
@media (min-width: 1024px) {
  .sec-zig {
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
    align-items: center;
    gap: 4rem;
  }
  .sec-flip > :first-child {
    order: 2;
  }
}
.sec-top {
  align-items: start;
}
.sec-points {
  display: grid;
  gap: 1rem;
  margin-top: 1.5rem;
}
@media (min-width: 640px) {
  .sec-points {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1.25rem 1.75rem;
  }
  .sec-points-1 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.sec-points li {
  display: flex;
  gap: 0.625rem;
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-muted);
}
.sec-points b,
.sec-flow b {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.sec-ico {
  flex: none;
  width: 1.25rem;
  height: 1.25rem;
  margin-top: 0.125rem;
  color: var(--ui-primary);
}
.sec-flow {
  display: grid;
  gap: 0.75rem;
  margin-top: 1.5rem;
}
.sec-flow li {
  display: flex;
  gap: 0.75rem;
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-muted);
}
.sec-flow-n {
  display: grid;
  flex: none;
  place-items: center;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 999px;
  background: color-mix(in oklab, var(--ui-primary) 12%, transparent);
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--ui-primary);
}
.sec-not {
  margin-top: 2rem;
}
.sec-not ul {
  display: grid;
  gap: 0.625rem;
  margin-top: 0.875rem;
  max-width: 52rem;
}
.sec-not li {
  display: flex;
  gap: 0.5rem;
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-toned);
}
.sec-not :deep(svg) {
  color: var(--ui-text-dimmed);
}
.sec-grid {
  display: grid;
  gap: 1.5rem;
}
@media (min-width: 640px) {
  .sec-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (min-width: 1024px) {
  .sec-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.sec-grid li {
  display: grid;
  align-content: start;
  gap: 0.5rem;
  padding-top: 1rem;
  border-top: 1px solid var(--ui-border);
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-muted);
}
.sec-grid b {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.sec-grid-dark li {
  border-color: color-mix(in oklab, var(--mk-night-head) 12%, transparent);
  color: var(--mk-night-body);
}
.sec-grid-dark b {
  color: var(--mk-night-head);
}
.sec-grid-dark .sec-ico {
  color: var(--mk-night-link);
}
.sec-report {
  display: grid;
  gap: 2.5rem;
}
@media (min-width: 1024px) {
  .sec-report {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 4rem;
  }
}
.sec-mail {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  width: fit-content;
  margin-top: 1.25rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--mk-card);
  font-size: 1.0625rem;
  font-weight: 500;
}
.sec-policy {
  display: grid;
  gap: 2rem;
}
.sec-policy ul {
  display: grid;
  gap: 0.5rem;
  margin-top: 0.75rem;
  padding-left: 1.125rem;
  list-style: disc;
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-toned);
}
/* Switches in the drawn settings card: the status green when on, never the brand fill. */
.sec-tog {
  position: relative;
  flex: none;
  width: 2.125rem;
  height: 1.25rem;
  border-radius: 999px;
  background: var(--ui-border-accented);
}
.sec-tog::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 1rem;
  height: 1rem;
  border-radius: 50%;
  background: var(--ui-bg);
  box-shadow: 0 1px 2px color-mix(in oklab, var(--ui-text) 20%, transparent);
}
.sec-tog.is-on {
  background: var(--mk-ok);
}
.sec-tog.is-on::after {
  left: calc(100% - 1rem - 2px);
}
.sec-on {
  background: color-mix(in oklab, var(--mk-ok) 14%, transparent);
  color: var(--mk-ok);
}
</style>
