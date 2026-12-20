---
title: Keep more customers with offers that match why they cancel
date: 2026-12-10
type: Feature
tags: Customer portal, Subscriptions, Reports, Developers, Dashboard
summary: Ask customers why they cancel, then show the offer that fits the reason, the plan and how long they have paid. See what each offer saves on the new Retention report.
---

When a customer starts to cancel, the portal asks for the reason first. Then it shows the offers
that you set for that reason. A customer who says the price is too high can get a discount at
once, and a customer who only needs a break can get a pause.

## Offers for each reason and each customer

- **Retention rules.** Open **Settings → Retention rules** and add rules in the order you want.
  The first rule that matches the customer decides the offers. A rule can match on the reason or
  its category, the plan, the monthly amount, the billing period and how long the customer has
  subscribed.
- **Each rule has its own offers.** Select a discount coupon, a cheaper plan, a pause, or a
  "Talk to us" link. A coupon at 100% off shows as free months. A rule with no offers lets the
  customer cancel at once.
- **Your current offers stay the default.** When no rule matches, the customer sees the offers
  from **Settings → Customer portal**.
- **Test a subscription.** Select a subscription and a reason to see which rule and offers that
  customer gets.

## What customers tell you

- **Reason categories.** Each cancel reason has a category, such as price, product or competitor.
  Rules and reports use the category, so you can rename reasons without changing your rules.
- **A comment box.** Customers can tell you more in their own words.
- **Which product they move to.** After a competitor reason, the portal asks for the product name.
  Set a list of products in **Settings → Customer portal**, or let customers type the name.
- **What they lose.** You can show the plan's features on the last cancel step.

## Test your offers

- **Control group.** A rule can keep a share of customers with no offer, so you can see if the
  offer changes the result.
- **Variant B.** A rule can show different offers to a share of customers. A subscription always
  stays in the same group.
- **Clear results only.** The report gives a result when each group has at least 30 customers and
  the difference is clear. Until then it shows "Not enough customers yet".

## Cancel from your app or from the dashboard

- **Embed the cancel flow.** Open the cancel steps in a popup or inside your own page with the
  embed script. Your app gets the result: offer taken, cancelled or kept.
- **Your team sees the offers too.** When a team member cancels a subscription in the dashboard,
  the dialog shows the offers for the reason they select.
- **Alerts.** Turn on the "Cancellation stopped by an offer" notification. Cancel notifications
  now include the reason and the customer's comment.

## The Retention report

Open **Reports → Retention** to see what the cancel flow saves.

- **Saved MRR.** The monthly revenue from customers who took an offer and stayed for 30 days, with
  and without the cost of the discounts.
- **The full path.** How many customers opened the cancel flow, gave a reason, saw offers, took
  one and stayed.
- **By reason, offer and rule.** See which reasons and offers save the most customers, and which
  saves came from your team.
- **Comments.** Search what customers wrote and export it as a CSV file. Select **Group comments**
  to sort them into themes with the assistant. This uses your assistant allowance.
- **Developers.** The same figures are available from the `retention_report` endpoint, and three
  new figures can go on your custom dashboards.
