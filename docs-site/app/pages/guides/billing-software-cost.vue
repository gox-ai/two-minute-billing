<script setup lang="ts">
/**
 * Guide: what subscription billing software costs. Price models are described by shape only, and
 * the calculator compares our flat plan (read from the catalogue through /api/plans, never typed)
 * with a percentage model the reader sets, starting at a common market rate. No other product is
 * named and no other product's figure is shown. Brief: tmbilling-growth deliverables/
 * guide-billing-software-cost (approved 2026-12-13).
 */
import MkCostCalculator from "~/components/marketing/MkCostCalculator.vue";
import MkCta from "~/components/marketing/MkCta.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkGuideHero from "~/components/marketing/MkGuideHero.vue";
import MkGuideSection from "~/components/marketing/MkGuideSection.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkLink from "~/components/marketing/MkLink.vue";
import MkGuideMore from "~/components/marketing/MkGuideMore.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

// "plans-visitor", not "plans": see useFreeBand.
const { data } = await useFetch("/api/plans", { key: "plans-visitor" });
const freeBand = await useFreeBand("plans-visitor");
const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);

/** Visitor's currency, as billing decides it. */
const currency = computed(() => data.value?.preferred ?? "USD");
const fmt = (minor: number, cur = currency.value) =>
  new Intl.NumberFormat(moneyLocale(cur), {
    style: "currency",
    currency: cur,
    maximumFractionDigits: minor % 100 === 0 ? 0 : 2,
  }).format(minor / 100);
const free = computed(() => (data.value?.free ?? []).find((p) => p.currency === currency.value));
/** Paid monthly plans with their limits, smallest first. */
const costPlans = computed(() =>
  (data.value?.plans ?? [])
    .filter((p) => p.amountMinor > 0 && p.currency === currency.value && p.interval === "month")
    .map((p) => ({ name: p.name, amountMinor: p.amountMinor, bandMinor: bandOf(p) }))
    .filter(
      (p): p is { name: string; amountMinor: number; bandMinor: number } => p.bandMinor != null,
    )
    .sort((a, b) => a.bandMinor - b.bandMinor),
);
/** Every step's monthly price ("$39 a month, $69 a month, ..."), from the catalogue. */
const ourPrices = computed(() => {
  const list = costPlans.value;
  if (!list.length) return "";
  return list.length > 1
    ? `${fmt(list[0]!.amountMinor)} to ${fmt(list.at(-1)!.amountMinor)} a month`
    : `${fmt(list[0]!.amountMinor)} a month`;
});
const ourModel = computed(
  () =>
    `Two Minute Billing is free while you bill less than ${freeBand.value} a month. After that, you pay ${ourPrices.value}. Your fixed monthly fee adjusts automatically to your billing range.`,
);

/** Where the calculator starts: a common published rate for percentage-priced billing software. */
const MARKET_RATE = "0.7";

const toc = [
  { id: "shapes", label: "Six ways billing software is priced" },
  { id: "calculator", label: "What it costs at your size" },
  { id: "extras", label: "What the price leaves out" },
  { id: "self-hosting", label: "Open source and self-hosting" },
  { id: "build-or-buy", label: "Build or buy" },
  { id: "predictable", label: "Keeping the bill predictable" },
  { id: "faq", label: "Questions and answers" },
];

const shapes = [
  [
    "Fixed monthly fee by billing range",
    "One fee covers a range of monthly billing totals",
    "Teams that want a predictable monthly expense",
    "Just over the cutoff, you pay for more capacity than you use",
  ],
  [
    "Percentage of billing",
    "You pay a share of everything you bill",
    "Businesses starting out with low sales",
    "Every sale raises the fee, with no upper limit",
  ],
  [
    "Base fee plus a percentage",
    "You pay a monthly minimum plus a share of billing",
    "Teams that want a particular level of support",
    "You owe the base fee even in slow months, and the percentage charge grows with sales",
  ],
  [
    "Fee per event",
    "You pay for each invoice, event or API call",
    "Businesses with few invoices or occasional bursts of activity",
    "Many small invoices can add up to a large fee",
  ],
  [
    "Custom quote",
    "The vendor sets a price for your contract",
    "Large businesses with complex billing needs",
    "You need a quote before you can budget",
  ],
  [
    "Merchant of record",
    "A share of each sale covers payment processing and tax handling",
    "Small digital sellers who want to avoid tax registration",
    "You give up a larger share of each sale and no longer act as the seller",
  ],
];

const faq = computed(() => [
  {
    label: "How much does billing software cost?",
    content: `Two Minute Billing sets your fixed monthly fee using the billing range you reached in the last full calendar month. For your first paid month, we use what you've billed so far that month. You get every feature in every billing range.`,
  },
  {
    label: "Which billing software costs the least?",
    content: `The lowest-cost billing software for your business depends on how much you bill and how many invoices you send. With per-invoice pricing, many small sales cost more to bill than a few large sales totaling the same amount. Compare quotes using both your monthly sales and your invoice count.`,
  },
  {
    label: "Is there a free billing software?",
    content: `Yes, Two Minute Billing offers free subscription billing with no time limit while you stay below the monthly billing limit. You can also host the open-source engine yourself. Some free invoicing tools send invoices but don't manage subscriptions.`,
  },
  {
    label: "Which free billing software is best?",
    content: `The best free billing software supports the way you charge customers within its free usage limits. Check for caps on customers, billing volume and features. Test recurring charges, prorated changes and failed-payment recovery before you decide.`,
  },
  {
    label: "Does billing software charge on top of the payment gateway?",
    content: `Yes, billing software fees are separate from the processing fees you pay through your own payment gateway. Two Minute Billing adds nothing to the gateway's card or ACH fees.`,
    link: { text: "payment gateway", to: "/integrations" },
  },
  {
    label: "How are billing software fees calculated?",
    content: `To calculate a percentage fee, multiply your monthly billing total by the rate. For example, 0.7% of $10,000 is $70. Add the monthly base fee if the vendor charges one.`,
  },
]);

useMarketingSeo({
  title: "How much does billing software cost?",
  crumb: "Billing software cost",
  parents: [{ name: "Guides", path: "/guides" }],
  description:
    "Compare six ways to price subscription billing software, check for extra fees and calculate what a fixed monthly fee or a percentage would cost.",
  og: {
    headline: "Guide",
    title: "How much does subscription billing software cost?",
    description: "Price models explained, and a calculator.",
  },
  faq: faq.value,
});

const points = [
  "Use every feature in live mode while you're billing for free.",
  "Connect your own payment gateway so it can pay you directly into your bank account.",
  "Your billing range adjusts automatically each month. Two Minute Billing never takes a share of your revenue.",
];
const topics = {
  shapes: "the six price shapes",
  calculator: "the cost calculator",
  extras: "what the price leaves out",
  "self-hosting": "open source and self-hosting",
  "build-or-buy": "build or buy",
  predictable: "keeping the bill predictable",
  faq: "the cost questions",
};
const more = GUIDES.filter((g) => g.to !== "/guides/billing-software-cost");
</script>

<template>
  <div>
    <MkGuideHero
      h1="How much does subscription billing software cost?"
      lede="How much you pay for subscription billing software depends on how the vendor counts your sales. Some vendors take a percentage of every sale, sometimes on top of a base fee. Two Minute Billing charges a fixed monthly fee for your billing range. Use the calculator to see what each approach would cost your business."
      :scope="ourModel"
      :reason="reason"
      :toc="toc"
    />

    <MkGuideSection
      id="shapes"
      kicker="Price models"
      title="Six ways billing software is priced"
      answer="The six pricing models are fixed fees by billing range, percentages, base fees plus percentages, per-event charges, custom quotes and merchant-of-record fees. Each puts a different price on growth."
      surface="tint"
      wide
      job="compare"
    >
      <div
        class="mk-table-box gs-table"
        role="region"
        aria-labelledby="gc-shapes-cap"
        tabindex="0"
        data-checked="2026-12-13"
        data-source="/pricing"
      >
        <table>
          <caption id="gc-shapes-cap">
            The six price shapes, described without naming any product
          </caption>
          <thead>
            <tr>
              <th scope="col">Shape</th>
              <th scope="col">How it works</th>
              <th scope="col">Suits</th>
              <th scope="col">Hurts</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in shapes" :key="s[0]">
              <td data-label="Shape">{{ s[0] }}</td>
              <td data-label="How it works">{{ s[1] }}</td>
              <td data-label="Suits">{{ s[2] }}</td>
              <td data-label="Hurts">{{ s[3] }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        With Two Minute Billing, you stay the seller. A merchant of record sells to customers in its
        own name and pays you. For a side-by-side look at billing software, read
        <MkLink to="/compare">the comparisons</MkLink>.
      </p>
    </MkGuideSection>

    <MkGuideSection
      id="calculator"
      kicker="Calculator"
      title="What it costs at your size"
      :answer="`The calculator compares a fixed monthly fee with a percentage charge at your monthly billing volume. Enter how much you bill each month. The percentage starts at ${MARKET_RATE}% with no base fee, and you can change both figures.`"
      surface="dark"
      job="relief"
    >
      <MkCostCalculator
        :plans="costPlans"
        :free-band-minor="free?.bandMinor ?? 0"
        :currency="currency"
        :market-rate="MARKET_RATE"
      />
      <p class="gs-note">
        Use the amount you collect in a month after refunds. Results show monthly costs in your
        currency before tax and payment gateway fees. The calculator uses the current fees for each
        billing range listed on <MkLink to="/pricing">pricing</MkLink>.
      </p>
    </MkGuideSection>

    <MkGuideSection
      id="extras"
      kicker="Hidden costs"
      title="What the price leaves out"
      answer="A billing software quote can leave out payment processing, tax tools, usage charges, setup, support and data exports. Minimum spending requirements and annual commitments can also affect what you pay."
      job="read"
    >
      <ul class="mk-ticks">
        <li>What does your own payment gateway charge for card and ACH payments?</li>
        <li>Does the quoted price cover tax calculation?</li>
        <li>Will you pay extra for each invoice, event or API call?</li>
        <li>How much does setup or onboarding cost?</li>
        <li>Which level of support comes with the fee?</li>
        <li>Must you commit for a year or spend a minimum amount each month or year?</li>
      </ul>
      <p>
        Two Minute Billing has no setup fee, per-invoice charge or add-on modules to buy. Every
        billing range includes <MkLink to="/product/tax">tax on each invoice line</MkLink>. You or
        your accountant still file and pay the tax.
      </p>
    </MkGuideSection>

    <MkGuideSection
      id="self-hosting"
      kicker="Open source"
      title="Open source and self-hosting"
      answer="Self-hosting the Two Minute Billing AGPL-3.0 engine costs nothing in license fees, but you pay for servers and engineering time. Budget for upgrades, monitoring and repairs."
      surface="tint"
      job="read"
    >
      <p>
        The full billing engine runs on Node.js and PostgreSQL. Two Minute Billing Cloud covers
        hosting, upgrades and monitoring for a fixed monthly fee. Read
        <MkLink to="/open-source">how self-hosting works</MkLink> to decide which tasks your team
        can take on.
      </p>
      <h3>Questions to ask before you self-host</h3>
      <ul class="mk-ticks">
        <li>Who installs upgrades and security fixes?</li>
        <li>Who monitors billing and responds when a charge fails because the system is down?</li>
        <li>Where will you store backups, and who will test that you can restore them?</li>
        <li>What does the license allow you to do with the engine?</li>
        <li>How many hours of engineering work will you need each month?</li>
      </ul>
    </MkGuideSection>

    <MkGuideSection
      id="build-or-buy"
      kicker="Build or buy"
      title="Build or buy"
      answer="Building billing software means paying engineers to maintain proration, tax calculations, payment retries, invoices and audit records. Estimate who will own each task and how long it will take. Include the cost of refunds if a billing error reaches customers."
      job="read"
    >
      <ul class="mk-ticks">
        <li>Who writes and tests the rules for prorating upgrades and downgrades?</li>
        <li>Who keeps tax rates and rules up to date?</li>
        <li>Who schedules payment retries and writes emails to customers whose cards fail?</li>
        <li>Who handles credit notes and refunds and keeps a record of each change?</li>
        <li>Who can keep billing running if the developer who built it leaves?</li>
      </ul>
      <p>
        Use <MkLink to="/guides/choose-billing-software">The buyer checklist</MkLink> to find out
        which tasks a billing tool can take off your team’s hands.
      </p>
    </MkGuideSection>

    <MkGuideSection
      id="predictable"
      kicker="Planning"
      title="Keeping the bill predictable"
      answer="The break-even point is the billing volume where a percentage charge equals the fixed monthly fee for your billing range. At very low volume, a percentage can cost less than our first paid fee. Above the break-even point, our fee costs less until you enter a higher billing range."
      surface="tint"
      job="read"
    >
      <p>
        With Two Minute Billing, you can calculate your next monthly fee as soon as the calendar
        month ends. You pay in advance, so you know the cost before the next month’s sales come in.
      </p>
      <h3>Before you sign</h3>
      <ul class="mk-ticks">
        <li>Ask for the highest monthly bill you could face if your billing volume tripled.</li>
        <li>Find out whether there’s a cap on what you can owe each month.</li>
        <li>Check what one more sale would cost at the upper limit of a billing range.</li>
        <li>Look for minimum spending requirements and annual commitments in the contract.</li>
        <li>Run the calculator again at three times your current billing volume.</li>
      </ul>
    </MkGuideSection>

    <MkFaq
      id="faq"
      box
      wide
      :items="faq"
      title="Billing software cost questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <MkCta
      place="close"
      title="Start with a fixed monthly fee and every feature"
      accent="fixed monthly fee"
      description="Start free without a credit card. Once you reach the free limit, you pay a fixed monthly fee for your billing range."
      shot="/product/business-home-2026-11-11"
      :zoom="1.6"
      data-fold="close"
      data-surface="tint"
      data-job="act"
    />

    <MkGuideMore :links="more" />

    <MkKit
      title="Start billing on your own gateway"
      :reason="reason"
      :points="points"
      :topics="topics"
    />
  </div>
</template>
