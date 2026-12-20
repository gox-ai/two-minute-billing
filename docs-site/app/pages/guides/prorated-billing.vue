<script setup lang="ts">
/**
 * Guide: prorated billing for subscriptions, with a calculator that uses the engine's own rule
 * (utils/proration.ts). Brief: tmbilling-growth deliverables/guide-prorated-billing (approved
 * 2026-12-13). Subscription billing only. Example figures are labelled and round; no product is
 * named; no legal claim is made.
 */
import MkCta from "~/components/marketing/MkCta.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkGuideHero from "~/components/marketing/MkGuideHero.vue";
import MkGuideSection from "~/components/marketing/MkGuideSection.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkLink from "~/components/marketing/MkLink.vue";
import MkProrationCalculator from "~/components/marketing/MkProrationCalculator.vue";
import MkGuideMore from "~/components/marketing/MkGuideMore.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

const freeBand = await useFreeBand();
const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);

const toc = [
  { id: "meaning", label: "What prorated billing means" },
  { id: "when", label: "When proration happens" },
  { id: "formula", label: "How to calculate proration" },
  { id: "examples", label: "Worked examples" },
  { id: "calculator", label: "Proration calculator" },
  { id: "choices", label: "Choices that change the result" },
  { id: "mistakes", label: "Common mistakes" },
  { id: "invoice", label: "How to show it on the invoice" },
  { id: "faq", label: "Questions and answers" },
];

const events = [
  [
    "A customer starts mid-cycle",
    "Charge for the days left",
    "Bill a part period first, or start the cycle on the sign-up day",
  ],
  [
    "Upgrade",
    "Credit the old plan's unused time, charge the new plan for the rest",
    "Collect now, or add it to the next invoice",
  ],
  [
    "Downgrade",
    "The same two lines, netting to a credit",
    "Keep the credit on the account, refund it, or change at the end of the period",
  ],
  [
    "Add seats or an add-on",
    "Charge for the days left",
    "Collect now, or add it to the next invoice",
  ],
  [
    "Remove seats or an add-on",
    "Credit the days left",
    "Credit them, or let the customer keep them to the period end",
  ],
  [
    "Cancel mid-term",
    "Credit the unused time",
    "Credit, refund, or let access run to the period end",
  ],
];

const faq = [
  {
    label: "What does it mean if a payment is prorated?",
    content:
      "A prorated payment covers only the part of a billing period a customer uses. The word comes from the Latin pro rata, which means in proportion. A customer who joins on day 11 of a month with 30 days pays for 20 days.",
  },
  {
    label: "How do I prorate a bill?",
    content:
      "Divide the price by the number of days in the period, then multiply by the days used or unused. A $60 plan in a 30-day month costs $60 ÷ 30 = $2 a day, so 10 days costs $20. On a plan change, work out the credit and the charge separately, then subtract.",
  },
  {
    label: "What is the formula for proration?",
    content:
      "Prorated amount = price × days in use ÷ days in the period. For a plan change: credit = old price × unused days ÷ period days, charge = new price × unused days ÷ period days, and amount due = charge − credit. Round the result to the smallest currency unit.",
  },
  {
    label: "Is proration based on 30 or 31 days?",
    content:
      "Use the real days in the period, not a fixed 30 or 31. That means 28, 29, 30 or 31 days for a month, and 365 or 366 for a year. Two Minute Billing divides by the actual length of the period, so June uses 30 days and July 31.",
  },
  {
    label: "Is it prorated or pro-rated?",
    content:
      "Both spellings are in use. Prorated, without the hyphen, is the usual form in US billing. Pro rata is the Latin phrase the word comes from. This guide uses prorated.",
  },
  {
    label: "How to avoid prorated charges?",
    content:
      "Make the change at the end of the billing period, when no time is left to prorate. As the seller, you can schedule a change for the end of the term, or turn proration off for upgrades, downgrades or both in your business settings.",
    link: { text: "turn proration off", to: "/product/subscriptions" },
  },
  {
    label: "Is prorated billing a good thing?",
    content:
      "For most customers, yes: they pay only for the time they use. It also stops a seller from giving away time on an upgrade. The cost is a longer invoice, so show each line clearly.",
  },
  {
    label: "What does a prorated refund mean?",
    content:
      "A prorated refund returns the money for unused time. If a customer paid $60 and cancels with 10 of 30 days left, a prorated refund is $20. Whether a customer gets one is the seller's choice: it can go back to the card or stay as credit on the account.",
  },
  {
    label: "Is there an Excel formula for prorating?",
    content:
      "Put the price in B1, the days in the period in B2 and the days used in B3. Then use =ROUND(B1/B2*B3, 2). For a plan change, work out the credit and the charge in two cells and subtract the credit from the charge.",
  },
  {
    label: "What is a prorated subscription?",
    content:
      "A prorated subscription charges or credits only for the days a customer holds a plan. That happens in a first period that starts mid-cycle, in a change in the middle of a period, or in a cancellation before the period ends.",
  },
];

useMarketingSeo({
  title: "Prorated billing, explained for subscriptions",
  crumb: "Prorated billing",
  parents: [{ name: "Guides", path: "/guides" }],
  description:
    "Prorated billing for subscriptions: the formula, worked examples, exact-time and whole-day methods, and a calculator that uses our billing engine's rule.",
  og: {
    headline: "Guide",
    title: "Prorated billing, explained for subscriptions",
    description: "The formula, worked examples and a calculator.",
  },
  faq,
});

const points = [
  "Every feature is available in live mode, even when you pay nothing.",
  "Your own payment gateway account, so the money goes straight to you",
  "Your monthly price varies by billing range. We never take a share of revenue.",
];
const topics = {
  meaning: "what prorated billing means",
  when: "when proration happens",
  formula: "how to calculate proration",
  examples: "the worked examples",
  calculator: "the proration calculator",
  choices: "the choices that change the result",
  mistakes: "common proration mistakes",
  invoice: "how to show proration on an invoice",
  faq: "the proration questions",
};
const more = GUIDES.filter((g) => g.to !== "/guides/prorated-billing");
</script>

<template>
  <div>
    <MkGuideHero
      h1="Prorated billing, explained for subscriptions"
      lede="Prorated billing charges or credits a customer only for the part of a billing period they use. In Two Minute Billing, an upgrade halfway through a month credits the unused half of the old plan and charges the second half of the new one. The difference is what the customer owes."
      scope="Subscription billing is the only subject here, not rent, utility or phone bills."
      :reason="reason"
      :toc="toc"
    />

    <MkGuideSection
      id="meaning"
      kicker="The idea"
      title="What prorated billing means"
      answer="Prorated comes from the Latin pro rata, meaning in proportion. In subscription billing it means the amount is cut to match the time used. A customer who joins partway through a month pays only for the days that remain. The price per day stays the same. Only the number of days changes."
      surface="tint"
      job="read"
    >
      <p>
        Proration works in both directions. A charge covers time the customer will use and has not
        paid for. A credit covers time they paid for and will not use.
      </p>
      <ul class="mk-ticks">
        <li>A charge: time used, not yet paid for.</li>
        <li>A credit: time paid for, not used.</li>
        <li>The amount due: the charge minus the credit.</li>
      </ul>
    </MkGuideSection>

    <MkGuideSection
      id="when"
      kicker="Events"
      title="When proration happens"
      answer="Proration runs whenever the amount owed changes in the middle of a billing period. That covers a customer who starts mid-cycle, an upgrade, a downgrade, added or removed seats and add-ons, and an early cancellation. Each event makes a charge, a credit or both. The table shows the usual result and the choice you make."
      wide
      job="show"
    >
      <div
        class="mk-table-box gs-table"
        role="region"
        aria-labelledby="gd-events-cap"
        tabindex="0"
        data-checked="2026-12-13"
        data-source="/product/subscriptions"
      >
        <table>
          <caption id="gd-events-cap">
            What each event produces, and what you decide
          </caption>
          <thead>
            <tr>
              <th scope="col">Event</th>
              <th scope="col">Charge or credit</th>
              <th scope="col">Your choice</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="e in events" :key="e[0]">
              <td data-label="Event">{{ e[0] }}</td>
              <td data-label="Charge or credit">{{ e[1] }}</td>
              <td data-label="Your choice">{{ e[2] }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        <MkLink to="/product/subscriptions">Subscription management</MkLink> software runs these
        events for you, and shows the amounts before you confirm.
      </p>
    </MkGuideSection>

    <MkGuideSection
      id="formula"
      kicker="The arithmetic"
      title="How to calculate proration"
      answer="Divide the price by the number of days in the billing period to get a daily rate. Multiply it by the days used or unused. For a $45 plan in a 30-day month, 10 days costs $45 ÷ 30 × 10 = $15. Use the real length of the period, not a fixed 30 days."
      surface="tint"
      job="read"
    >
      <h3>The formula for a plan change</h3>
      <ul class="mk-ticks">
        <li>Credit = old price × unused time ÷ period.</li>
        <li>Charge = new price × unused time ÷ period.</li>
        <li>Amount due = charge − credit.</li>
      </ul>
      <p>
        A negative amount due is a credit for the customer. Round each figure to the smallest
        currency unit, half up.
      </p>
      <h3>Exact time or whole days</h3>
      <p>
        Unused time can be measured two ways. By exact time, a change at noon counts half of that
        day. By whole days, the day of an upgrade or downgrade counts as unused time, and a customer
        who cancels keeps the day they cancel in.
      </p>
      <p>
        Two Minute Billing measures by exact time by default. A business setting switches it to
        whole billing days.
      </p>
    </MkGuideSection>

    <MkGuideSection
      id="examples"
      kicker="Examples"
      title="Worked examples"
      answer="Four changes cover most cases: an upgrade, a downgrade, extra seats and a cancellation. Each example uses round numbers and counts from the start of day 16, so half the month is left. Only the figures change from case to case. The method stays the same."
      wide
      job="show"
    >
      <div class="gs-cards">
        <div class="gs-ex">
          <p class="mk-label">Example: an upgrade</p>
          <h3>Team at $60 a month to Business at $150, on day 16</h3>
          <dl>
            <div>
              <dt>Unused time on Team ($60 × 15 ÷ 30)</dt>
              <dd>−$30.00</dd>
            </div>
            <div>
              <dt>Business for the rest ($150 × 15 ÷ 30)</dt>
              <dd>$75.00</dd>
            </div>
            <div class="gs-sum">
              <dt>Due now, before tax</dt>
              <dd>$45.00</dd>
            </div>
          </dl>
        </div>
        <div class="gs-ex">
          <p class="mk-label">Example: a downgrade</p>
          <h3>Business at $150 a month to Team at $60, on day 16</h3>
          <dl>
            <div>
              <dt>Unused time on Business ($150 × 15 ÷ 30)</dt>
              <dd>−$75.00</dd>
            </div>
            <div>
              <dt>Team for the rest ($60 × 15 ÷ 30)</dt>
              <dd>$30.00</dd>
            </div>
            <div class="gs-sum">
              <dt>Credit for the customer</dt>
              <dd>$45.00</dd>
            </div>
          </dl>
          <p>
            By default, Two Minute Billing keeps this as credit on the account and takes it off the
            next invoice. A setting refunds it instead.
          </p>
        </div>
        <div class="gs-ex">
          <p class="mk-label">Example: extra seats</p>
          <h3>Five seats at $12 each added on day 11, with 20 days left</h3>
          <dl>
            <div>
              <dt>Five seats ($60 a month × 20 ÷ 30)</dt>
              <dd>$40.00</dd>
            </div>
            <div class="gs-sum">
              <dt>Due now, before tax</dt>
              <dd>$40.00</dd>
            </div>
          </dl>
        </div>
        <div class="gs-ex">
          <p class="mk-label">Example: a cancellation</p>
          <h3>A $90 plan cancelled on day 21, counting whole days</h3>
          <dl>
            <div>
              <dt>Unused time ($90 × 9 ÷ 30)</dt>
              <dd>−$27.00</dd>
            </div>
            <div class="gs-sum">
              <dt>Credit for the customer</dt>
              <dd>$27.00</dd>
            </div>
          </dl>
          <p>The customer keeps day 21, so 9 days are left.</p>
        </div>
      </div>
    </MkGuideSection>

    <MkGuideSection
      id="calculator"
      kicker="Calculator"
      title="Proration calculator"
      answer="Enter the prices, the billing period and the day of the change. The calculator credits the unused time on the old plan, charges the rest of the period on the new one, and shows what is due. It uses the same rule as our billing engine and runs in your browser. It covers subscriptions only."
      surface="dark"
      job="relief"
    >
      <MkProrationCalculator />
      <p class="gs-note">
        Example figures, in US dollars, before tax. Day boundaries are in UTC here. A business uses
        its own time zone.
      </p>
    </MkGuideSection>

    <MkGuideSection
      id="choices"
      kicker="Decisions"
      title="Choices that change the result"
      answer="Five choices change a prorated result: whether to prorate a downgrade at all, whether credit stays on the account or goes back to the card, whether the renewal date moves, whether the amount is due now or on the next invoice, and how tax applies. Decide each one once, and write it down."
      surface="tint"
      job="read"
    >
      <h3>Prorate, or not</h3>
      <p>
        Two Minute Billing prorates upgrades and downgrades by default. You can switch proration off
        for either direction.
      </p>
      <h3>Credit or refund</h3>
      <p>
        The default is account credit. A setting sends a downgrade's credit back to the card or bank
        payments that paid for it.
      </p>
      <h3>The renewal date</h3>
      <p>
        A plan change keeps the renewal date. Some tools restart the period on the day of the change
        and charge the full new price, so the date moves.
      </p>
      <h3>Now or next invoice</h3>
      <p>
        You can apply a change now or schedule it for the end of the term. The estimate shows the
        amounts first.
      </p>
      <h3>Tax</h3>
      <p>
        Tax follows the amount. A charge carries tax, and a credit should reverse the tax that was
        charged on that time. The estimate in Two Minute Billing shows the tax before you confirm.
        See <MkLink to="/product/tax">how tax works</MkLink>.
      </p>
    </MkGuideSection>

    <MkGuideSection
      id="mistakes"
      kicker="Pitfalls"
      title="Common mistakes"
      answer="Most proration errors come from five places: rounding each piece differently, using a fixed month length, crossing a time-zone boundary, charging an add-on twice, and ignoring tax on a credit. Each is small on one invoice and adds up over thousands of renewals. Check them before you trust a result."
      job="read"
    >
      <h3>Rounding</h3>
      <p>
        Round the credit and the charge the same way, to the smallest currency unit. Two Minute
        Billing rounds half up, so $129.00 × 30 ÷ 31 is $124.84, not $124.83.
      </p>
      <h3>Month length</h3>
      <p>
        Use the real number of days. Dividing a 31-day month by 30 raises the daily rate by about 3
        percent.
      </p>
      <h3>Time zones</h3>
      <p>
        A billing day starts at midnight in one time zone. Pick the business's zone and keep it, or
        a change at 11 p.m. lands on the wrong day.
      </p>
      <h3>Add-ons</h3>
      <p>
        Prorate an add-on from the day it joins and bill it once. Do not put its full price on the
        plan's invoice and again as a prorated line.
      </p>
      <h3>Tax on credits</h3>
      <p>
        A credit for unused time should carry the tax that was charged on it. Otherwise the customer
        is out of pocket by the tax.
      </p>
    </MkGuideSection>

    <MkGuideSection
      id="invoice"
      kicker="Customer view"
      title="How to show it on the invoice"
      answer="Customers read invoice lines, so write them as a short story: what was unused, what replaces it, and for which dates. Each line shows the plan, the dates and the amount. A customer who can follow the arithmetic does not need to ask support what the charge is."
      surface="tint"
      wide
      job="show"
    >
      <div
        class="mk-table-box gs-table"
        role="region"
        aria-labelledby="gd-lines-cap"
        tabindex="0"
        data-checked="2026-12-13"
        data-source="/product/subscriptions"
      >
        <table>
          <caption id="gd-lines-cap">
            Suggested wording for the upgrade example, with its dates
          </caption>
          <thead>
            <tr>
              <th scope="col">Line</th>
              <th scope="col">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td data-label="Line">Unused time on Team, Jun 16 to Jun 30</td>
              <td data-label="Amount">−$30.00</td>
            </tr>
            <tr>
              <td data-label="Line">Business, Jun 16 to Jun 30</td>
              <td data-label="Amount">$75.00</td>
            </tr>
            <tr>
              <td data-label="Line">Amount due</td>
              <td data-label="Amount">$45.00</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        Two Minute Billing writes each side of a change as its own invoice line, so the credit and
        the charge stay visible. The
        <MkLink to="/help/developers/recipes/plan-changes">plan changes recipe</MkLink> shows the
        same estimate through the API.
      </p>
    </MkGuideSection>

    <MkFaq
      id="faq"
      box
      wide
      :items="faq"
      title="Prorated billing questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <MkCta
      place="close"
      title="Start billing with proration done for you"
      accent="proration done for you"
      description="Change a plan in the dashboard and the estimate shows the credit, the charge and the tax before you confirm."
      shot="/product/subscriptions-2026-11-11"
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
