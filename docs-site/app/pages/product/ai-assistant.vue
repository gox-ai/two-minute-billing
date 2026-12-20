<script setup lang="ts">
/**
 * Product: Billy, the AI assistant for billing in the dashboard. Answers from the member's own
 * data with every figure checked, questions with options, changes the member confirms, included
 * use and the read-only MCP server.
 * Brief: tmbilling-growth deliverables/product-ai-assistant (approved J0360); closing secondary
 * is the Billy guide (owner decision J0361).
 */
import MkCta from "~/components/marketing/MkCta.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkIllustration from "~/components/marketing/MkIllustration.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkProductAsk from "~/components/marketing/MkProductAsk.vue";
import MkProductHero from "~/components/marketing/MkProductHero.vue";
import MkProductPoints from "~/components/marketing/MkProductPoints.vue";
import MkProductRow from "~/components/marketing/MkProductRow.vue";
import MkProductShelf from "~/components/marketing/MkProductShelf.vue";
import MkProductSteps from "~/components/marketing/MkProductSteps.vue";
import MkProductWhy from "~/components/marketing/MkProductWhy.vue";
import MkProse from "~/components/marketing/MkProse.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

const GUIDE = "/help/guides/ask-billy";
const MCP_GUIDE = "/help/developers/getting-started/connect-ai-assistants";
const freeBand = await useFreeBand();
const offers = await useCatalogOffers();
const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);

const why = [
  {
    term: "No spreadsheet hunt",
    body: "Ask what a customer paid or why an invoice changed. Billy reads the records and shows them to you.",
  },
  {
    term: "Figures you can check",
    body: "Billy finds each number in your data before you see it, and marks a number it cannot find.",
  },
  {
    term: "Your team stays in control",
    body: "Billy uses each member's own permissions. A change waits until a member confirms it.",
  },
];

const ask = [
  {
    icon: "i-lucide-command",
    title: "From any page",
    body: "Select the round Billy button, or type a question in the search box.",
  },
  {
    icon: "i-lucide-file-text",
    title: "About this record",
    body: "On an invoice, customer, subscription or payment, Billy starts with that record.",
  },
  {
    icon: "i-lucide-at-sign",
    title: "Mention a record",
    body: "Type @ and a name, an email or an invoice number.",
  },
  {
    icon: "i-lucide-image",
    title: "Attach a screenshot",
    body: "Images only: PNG, JPEG or WebP, up to 10 MB.",
  },
];

const checked = [
  { title: "The steps it took", body: "For example, “Read 6 refunds” and “Checked 4 figures”." },
  { title: "Record cards and tables", body: "Select a record to open it." },
  {
    title: "Marked when not found",
    body: "A number that Billy cannot find has a dotted underline and a warning.",
  },
  {
    title: "Links to the right screen",
    body: "Open the screen where you act, and questions to ask next.",
  },
];

const questions = [
  { title: "Buttons, not typing.", body: "Select an option, or press its number key." },
  { title: "Your default, labeled.", body: "The option your settings use shows “Your default”." },
  {
    title: "Real amounts.",
    body: "Credits and refunds come from the billing engine's preview, not from the AI model.",
  },
  { title: "Your own answer.", body: "“Type a different answer” is always there." },
];

const changes = [
  {
    icon: "i-lucide-shield",
    title: "Off until you turn it on",
    body: "In Settings › Billy, an owner or admin turns on “Let Billy take actions”.",
  },
  {
    icon: "i-lucide-coins",
    title: "Money changes ask twice",
    body: "Refunds, credit notes, charges, voids and credits need a second switch, and “You cannot undo this” each time.",
  },
  {
    icon: "i-lucide-user-check",
    title: "Your permissions, your name",
    body: "The activity log shows that you made the change, via Billy.",
  },
  {
    icon: "i-lucide-timer",
    title: "One time only",
    body: "A change runs once. A card that you do not confirm expires after 15 minutes.",
  },
];

const mcp = [
  {
    icon: "i-lucide-plug",
    title: "Add the server",
    body: "Add the Two Minute Billing server address as a custom connector in your AI tool.",
  },
  {
    icon: "i-lucide-log-in",
    title: "Sign in and select a business",
    body: "Developer tools use a read-only API key instead.",
  },
  {
    icon: "i-lucide-message-square",
    title: "Ask in your AI tool",
    body: "“Which customers have unpaid invoices?” The tool reads only what you can read.",
  },
  {
    icon: "i-lucide-unplug",
    title: "Disconnect at any time",
    body: "Settings › Developer › Connected apps. Access stops at once.",
  },
];

const faq = computed(() => {
  return [
    {
      label: "Can Billy change my billing by itself?",
      content:
        "No. Billy can prepare a change, such as a plan change or a refund, and show you exactly what it will do. Nothing changes until you select Confirm. An owner or admin must turn this on first, and money changes need a second switch and a second confirmation.",
    },
    {
      label: "What data can Billy see?",
      content:
        "Only what your role allows. Billy reads through our API with your sign-in, so a member who cannot see invoices gets no answers about invoices. Your conversations are your own.",
    },
    {
      label: "Does Billy use my billing data to train AI models?",
      content:
        "No. Billy does not use your billing data to train AI models. It reads your data only to answer the question you ask, with the access your role gives you. The security page has the details.",
      link: { text: "security page", to: "/security" },
    },
    {
      label: "Which AI model does Billy use?",
      content:
        "On Cloud, Billy uses our AI model provider. You can add your own key from OpenAI, Anthropic or Google instead. On a self-hosted installation, you set the model, which can be a local model on an OpenAI-compatible server.",
    },
    {
      label: "How much Billy use is included?",
      content:
        "Billy is included whether you use Two Minute Billing for free or pay monthly. You can also use your own API key from OpenAI, Anthropic, or Google.",
      link: { text: "plans and prices page", to: "/pricing" },
    },
    {
      label: "Can I use my billing data in claude.ai or ChatGPT?",
      content:
        "Yes. Connect our read-only MCP server to claude.ai, ChatGPT, Claude Code, Cursor or another MCP client. It can read your data, but it cannot change anything.",
    },
  ];
});

useMarketingSeo({
  title: "AI billing assistant for your own data",
  crumb: "AI assistant",
  parents: [{ name: "Product", path: "/product" }],
  description:
    "An AI billing assistant: ask Billy about invoices, customers, subscriptions, payments and MRR. It answers from your own data and waits for your confirm.",
  og: {
    headline: "AI assistant for billing",
    title: "An AI assistant for billing that answers from your own data",
    description: "Every figure checked. Changes wait for your click.",
  },
  faq: faq.value,
  offers,
});

const points = [
  "Every feature, including Billy, is available even when you pay nothing.",
  "Your own payment gateway account, so the money goes straight to you",
  "Your monthly price varies by billing range. We never take a share of revenue.",
];
const topics = {
  why: "why trust its answers",
  ask: "asking Billy",
  try: "what Billy does with a question",
  checked: "checked answers",
  questions: "how Billy asks",
  changes: "changes you confirm",
  included: "what is included",
  how: "the MCP server",
  never: "what Billy never does",
  faq: "the questions about Billy",
};
</script>

<template>
  <div>
    <!-- 1. Hero -->
    <MkProductHero
      h1="An AI assistant for billing that answers from your own data"
      lede="Billy is the AI assistant in Two Minute Billing. Ask about invoices, customers, subscriptions, payments and MRR in plain words. Billy reads your own billing data with your permissions, checks every figure, and links to the screen where you act. Changes wait for your confirmation, as the [Billy guide](/help/guides/ask-billy) shows."
      :reason="reason"
    >
      <template #proof>
        <blockquote class="ai-ask">
          <p>“How much did this customer pay this year?”</p>
          <footer>Open Billy with <kbd>⌘J</kbd>, or <kbd>Ctrl+J</kbd> on Windows and Linux</footer>
        </blockquote>
      </template>
      <MkIllustration
        name="IllBillyHero"
        :width="600"
        :height="460"
        alt="Example: on a customer page, Billy answers how much the customer paid this year, with every figure found in your data."
        eager
      />
    </MkProductHero>

    <!-- 2. Why it matters -->
    <MkProductWhy
      title="Answers from your own billing records, with your team in control"
      text="A customer asks about a charge. Finance asks why MRR moved. Billy finds the answer in your data and shows the records behind it, from the same figures as [the MRR reports](/product/reporting)."
      :items="why"
    />

    <!-- 3. Ask -->
    <MkProductRow
      name="ask"
      surface="plain"
      job="show"
      kicker="Ask"
      title="Ask about any invoice, customer or MRR change"
      text="Open Billy from any page, or from a record. Ask in plain words, or attach a screenshot, such as an email from a bank, and Billy explains it. More ways are in [how to ask Billy](/help/guides/ask-billy)."
    >
      <MkProductPoints :items="ask" />
      <p class="ai-kbd">
        Keyboard: <kbd>⌘J</kbd> on a Mac, <kbd>Ctrl+J</kbd> on Windows and Linux.
      </p>
      <template #visual>
        <MkIllustration
          name="IllBillyAsk"
          :width="600"
          :height="460"
          :phone="{ width: 390, height: 461 }"
          alt="Example: a screenshot of a bank email is attached, and Billy explains what the bank approved for the customer."
        />
      </template>
    </MkProductRow>

    <!-- 4. Try a question: the page's own tool -->
    <MkFold id="try" name="try" surface="tint" job="answer">
      <UContainer>
        <div class="ai-head">
          <p class="mk-kicker">What Billy does</p>
          <h2 class="mk-h2 text-highlighted">What Billy reads, and what you get back</h2>
          <p>
            <MkProse
              text="Select an example question. Billy reads only what your role can see, and an answer always shows the records it came from. Questions about pricing models or setup are answered from [the help pages](/help/getting-started/what-it-does) too."
            />
          </p>
        </div>
        <MkProductAsk />
      </UContainer>
    </MkFold>

    <!-- 5. Checked answers -->
    <MkProductRow
      name="checked"
      surface="plain"
      job="prove"
      flip
      kicker="Checked answers"
      title="Every figure in an answer is found in your data"
      text="Billy shows the steps it took and the records it read. It matches each number to those records before the answer reaches you."
    >
      <MkProductPoints :items="checked" as="terms" />
      <template #visual>
        <MkIllustration
          name="IllBillyFigures"
          :width="600"
          :height="460"
          :phone="{ width: 390, height: 473 }"
          alt="Example: Billy answers how much was refunded in a month, with the largest refund named and every figure found in your data."
        />
      </template>
    </MkProductRow>

    <!-- 6. Questions -->
    <MkProductRow
      name="questions"
      surface="tint"
      job="show"
      kicker="Questions"
      title="When a request needs a choice, Billy asks"
      text="For a cancellation or a refund, Billy asks one short question at a time. Your business's own default is selected, and the amounts come from the billing engine's preview, as in [subscription proration](/product/subscriptions)."
    >
      <ol class="ai-q">
        <li v-for="q in questions" :key="q.title">
          <b>{{ q.title }}</b> {{ q.body }}
        </li>
      </ol>
      <template #visual>
        <MkIllustration
          name="IllBillyQuestion"
          :width="600"
          :height="460"
          :phone="{ width: 390, height: 458 }"
          alt="Example: Billy asks how to treat unused days when a subscription ends now: no credit, prorated credit or full credit."
        />
      </template>
    </MkProductRow>

    <!-- 7. Changes you confirm -->
    <MkProductRow
      name="changes"
      surface="plain"
      job="reassure"
      flip
      kicker="Changes you confirm"
      title="Billy prepares the change. You confirm it."
      text="Ask Billy to update a customer, change a subscription or [pause dunning](/product/recovery), send a billing email or a payment link, or give a refund or credit. Billy shows exactly what will change, and nothing changes until you select Confirm."
    >
      <MkProductPoints :items="changes" />
      <template #visual>
        <MkIllustration
          name="IllBillyConfirm"
          :width="600"
          :height="460"
          :phone="{ width: 390, height: 496 }"
          alt="Example: Billy prepares a change from a monthly to a yearly plan with its credit and amount due, done after you confirm."
        />
      </template>
    </MkProductRow>

    <!-- 8. What is included -->
    <MkFold id="included" name="included" surface="tint" job="relief">
      <UContainer>
        <div class="ai-head">
          <p class="mk-kicker">What is included</p>
          <h2 class="mk-h2 text-highlighted">Is Billy included on the Free plan?</h2>
          <p>
            <MkProse
              text="Yes. Billy, the AI assistant, is included on the Free plan and the paid plan. Billy answers questions using your billing data and makes no changes until you select Confirm. You can also use your own AI key from OpenAI, Anthropic, or Google."
            />
          </p>
        </div>
        <p class="ai-self">
          Self-hosted: set your own model key, or a local model on an OpenAI-compatible server.
        </p>
      </UContainer>
    </MkFold>

    <!-- 9. Your AI tools (MCP) -->
    <MkProductSteps
      kicker="Your AI tools (MCP)"
      title="A read-only MCP server for claude.ai, ChatGPT, Claude Code and Cursor"
      text="Our MCP server lets the AI tool you already use read your billing data. It can look things up and ask for estimates, but it cannot change anything. [Connect an AI assistant](/help/developers/getting-started/connect-ai-assistants) has the steps."
      :steps="mcp"
    />

    <!-- 10. What Billy never does -->
    <MkFold id="never" name="never" surface="dark" job="reassure" class="mk-band ai-band">
      <UContainer class="ai-never">
        <div>
          <h2 class="mk-h2 ai-band-h">What Billy never does</h2>
          <p class="ai-band-p">
            <MkProse
              text="The limits a security review asks about first, in one place. Each one is enforced by the product, not by the AI model, and the rest of [our security practice](/security) is written down too."
            />
          </p>
        </div>
        <ul>
          <li>
            <UIcon name="i-lucide-ban" class="mt-1 size-4 shrink-0" />
            <span>Billy never changes your billing without a member's Confirm.</span>
          </li>
          <li>
            <UIcon name="i-lucide-ban" class="mt-1 size-4 shrink-0" />
            <span>Billy never reads data your role cannot see.</span>
          </li>
          <li>
            <UIcon name="i-lucide-ban" class="mt-1 size-4 shrink-0" />
            <span>Billy never acts on its own: every change starts with your question.</span>
          </li>
          <li>
            <UIcon name="i-lucide-ban" class="mt-1 size-4 shrink-0" />
            <span>The MCP server never changes anything at all.</span>
          </li>
        </ul>
      </UContainer>
    </MkFold>

    <!-- 11. FAQ -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="Questions about Billy"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 12. Close: the second action is the Billy guide (owner decision J0361) -->
    <MkCta
      place="close"
      title="Ask your billing a question today"
      accent="question"
      description="Start on the Free plan. Billy is included on every plan and answers from your own billing data, with each figure checked and each change waiting for you. No credit card is required."
      :secondary="{ label: 'Read the Billy guide', to: GUIDE }"
      shot="/product/home-dashboard-2026-11-11"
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
.ai-ask {
  max-width: 34rem;
  margin-top: 1.5rem;
  padding: 0.875rem 1rem;
  border-left: 2px solid var(--ui-primary);
  border-radius: 0 0.5rem 0.5rem 0;
  background: color-mix(in oklab, var(--ui-primary) 6%, transparent);
}
.ai-ask p {
  font-size: 1rem;
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.ai-ask footer {
  margin-top: 0.375rem;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
kbd {
  padding: 0 0.3125rem;
  border-radius: 0.25rem;
  border: 1px solid var(--ui-border-accented);
  background: var(--mk-card);
  font-family: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.75rem;
  color: var(--ui-text-highlighted);
}
.ai-kbd {
  margin-top: 1.25rem;
  font-size: 0.875rem;
  color: var(--ui-text-muted);
}
.ai-head {
  display: grid;
  gap: 0.75rem;
  max-width: 48rem;
  margin-bottom: 2.25rem;
}
.ai-head > p:not(.mk-kicker) {
  font-size: 1.0625rem;
  line-height: 1.65;
  color: var(--ui-text-muted);
}
.ai-q {
  display: grid;
  gap: 0.75rem;
  margin-top: 1.75rem;
  counter-reset: q;
}
.ai-q li {
  position: relative;
  padding-left: 2rem;
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-muted);
  counter-increment: q;
}
.ai-q li::before {
  content: counter(q);
  position: absolute;
  left: 0;
  top: 0.125rem;
  display: grid;
  place-items: center;
  width: 1.375rem;
  height: 1.375rem;
  border-radius: 999px;
  background: var(--mk-plain-soft);
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--mk-plain);
}
.ai-q b {
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.ai-self {
  margin-top: 1.5rem;
  font-size: 0.875rem;
  color: var(--ui-text-muted);
}
.ai-band {
  background: var(--mk-night);
  color: var(--mk-night-text);
}
:global(.dark) .ai-band {
  background: var(--mk-night-deep);
  border-block: 1px solid rgb(255 255 255 / 0.06);
}
.ai-never {
  display: grid;
  gap: 2rem;
}
@media (min-width: 1024px) {
  .ai-never {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 4rem;
  }
}
.ai-band-h {
  color: var(--mk-night-head);
}
.ai-band-p {
  margin-top: 1rem;
  line-height: 1.65;
  color: var(--mk-night-body);
}
.ai-band :deep(.mk-link) {
  color: var(--mk-night-link);
  text-decoration-color: rgb(127 214 225 / 0.4);
}
.ai-band :deep(.mk-link-plus) {
  background: rgb(127 214 225 / 0.16);
  color: var(--mk-night-link);
}
.ai-never ul {
  display: grid;
  gap: 1rem;
}
.ai-never li {
  display: flex;
  gap: 0.625rem;
  line-height: 1.55;
  color: var(--mk-night-body);
}
.ai-never li svg {
  color: var(--mk-night-label);
}
</style>
