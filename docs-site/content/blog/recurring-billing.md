---
title: "Recurring billing: what it is and how to set it up"
seoTitle: "Recurring billing and how to set it up"
description: "Recurring billing charges a customer on a schedule from a saved payment method. How it works, its types, and how to set it up with the right authorization."
date: "2026-12-13"
updated: "2026-12-17"
category: Subscriptions
type: Guide
draft: false
related:
  - what-is-dunning
  - credit-based-pricing-vs-pay-as-you-go
cover:
  tone: billing
  coverTitle: "Monthly renewal"
  cardLabel: "Workspace subscription"
  rows:
    - label: "Plan price"
      amount: "$49 a month"
    - label: "Next payment"
      amount: "$49.00"
  value: "$49.00"
  pill: "Renews monthly"
bridge:
  title: "Run renewals on your own payment gateway"
  body: "Two Minute Billing works out what each customer owes and creates the invoice with tax. It charges the customer on schedule through your own payment gateway account. It handles trials, calculates the cost of midterm plan changes and follows up on failed payments. Your gateway pays out to your bank. You or your accountant file your taxes."
  links:
    - label: "Subscriptions"
      to: "/product/subscriptions"
    - label: "Invoicing"
      to: "/product/invoicing"
    - label: "Payment gateways"
      to: "/integrations"
sources:
  - title: "Visa Core Rules and Visa Product and Service Rules (October 24, 2026): transactions using stored credentials, and recurring transactions"
    url: "https://usa.visa.com/content/dam/VCOM/download/about-visa/visa-rules-public.pdf"
    checked: "2026-12-13"
  - title: "15 U.S.C. § 8403, Restore Online Shoppers' Confidence Act: negative option marketing on the Internet"
    url: "https://www.law.cornell.edu/uscode/text/15/8403"
    checked: "2026-12-13"
  - title: "12 CFR 1005.10, Regulation E: preauthorized transfers (Consumer Financial Protection Bureau)"
    url: "https://www.consumerfinance.gov/rules-policy/regulations/1005/10/"
    checked: "2026-12-13"
  - title: "Nacha, minor rules topics (reinitiation limited to two times)"
    url: "https://www.nacha.org/rules/minor-rules-topics-1"
    checked: "2026-12-12"
---

Recurring billing is when a business automatically charges a customer's saved payment method on a schedule the customer has authorized. The amount can stay the same or vary with usage. The charges continue until the customer cancels or the agreed term ends.

This guide is for founders and finance leads who sell subscriptions. It covers how to price renewals, collect payments, get authorization and handle failed charges.

If you want to pay your own bills automatically, ask your bank about autopay.

::in-short
- A monthly bill can stay fixed or vary with seat count or usage.
- Customers can pay automatically or review each invoice before paying.
- The authorization you need depends on how you sell the subscription and how the customer pays.
- A failed payment doesn't have to end the subscription.
::

## What is recurring billing?

Suppose you sell a monthly subscription to a design tool and a customer agrees to the monthly charge and saves a card at signup. When the next month begins, you can collect payment without asking the customer to return to checkout.

Here's how a subscription moves from signup to renewal.

1. **At checkout**, the customer reviews the offer, agrees to future payments and supplies a payment method.
2. **On the agreed start date**, you collect the first payment. A free trial can put that date after signup.
3. **At renewal**, you calculate the amount due, create an invoice and request payment from the saved card or bank account.
4. **After payment**, you send a receipt and schedule the next renewal.
5. **At cancellation or the end of a fixed term**, you stop scheduling charges as the agreement specifies.

::blog-figure{src="recurring-billing/billing-cycle" phone-height="1100" alt="After checkout and the first payment, renewals and receipts repeat until cancellation or the end of a fixed term." caption="Each successful renewal leads to a receipt and the next scheduled charge."}
::

Recurring billing software keeps track of where each customer is in that cycle. It calculates the bill and tells the payment gateway when and how much to charge.

[Two Minute Billing](/) handles that work for subscriptions. If you're deciding what your business needs, this [guide to choosing billing software](/guides/choose-billing-software) covers what to look for.

## What are the types of recurring billing?

You can charge a fixed fee, bill per seat or by usage, apply tiered rates or combine a subscription fee with usage charges. You can bill monthly under any of these models.

The billing interval tells you when to collect payment. The pricing model tells you how to calculate the amount.

| Pricing model | How you calculate the bill | Example subscription |
|---|---|---|
| Fixed fee | Charge the agreed price for each period | A design app costs $49 a month |
| Per seat | Multiply the seat price by the number of billable users | A project management app costs $12 per user each month |
| Usage-based | Add up the units used during the period and apply the agreed rate | An API charges for each request |
| Tiered pricing | Apply the rate for each tier to the units that fall within it | An email service charges a lower rate for messages beyond the first 10,000 |
| Hybrid pricing | Start with a subscription fee and add charges for usage beyond the allowance | An AI subscription includes credits and bills separately for extra usage |

The prices and usage threshold illustrate how the calculations work. For a closer look at when customers pay for usage, see [how prepaid credits compare with pay-as-you-go billing](/blog/credit-based-pricing-vs-pay-as-you-go).

The same choices apply outside software. A gym can charge a fixed membership fee, while a cleaning service can bill monthly for the visits a customer booked.

## Recurring billing, autopay and recurring invoices: what is the difference?

Recurring billing sets what you charge and when, autopay collects the payment, and a recurring invoice shows what the customer owes. The distinction matters when someone asks you to send an invoice for a subscription they already pay for automatically.

- **Recurring billing** describes how your business bills customers over the life of a subscription. You set the schedule and calculate what's due each period.
- **Autopay** describes how the customer pays. They give permission for payments to go through without approving each one separately.
- **A recurring invoice** is a bill that [invoicing software](/product/invoicing) creates on a schedule. It lists the charges for the period and the amount due. You can collect that amount automatically or ask the customer to pay it.

A customer who wants an invoice for their records can keep autopay turned on. A customer who needs to approve the bill before paying needs a different arrangement.

## What are the benefits and drawbacks of recurring billing?

A renewal schedule gives you a view of upcoming bills. How much cash you collect depends on which customers renew and which payments go through.

**Benefits**

- **Easier forecasting.** You can see which subscriptions come up for renewal and how much the fixed fees add up to.
- **Less payment follow-up.** When an automatic charge succeeds, there's no outstanding bill for your team to chase.
- **Fewer interruptions for customers.** Subscribers can keep using the service without having to remember a payment deadline each period.

**Drawbacks**

- **Limits on retries.** For declines eligible for another attempt, Visa allows up to 20 attempts in 30 days. Nacha limits reinitiation of an ACH entry to two times.
- **Consent and cancellation work.** You need to show customers the terms, get their permission to charge them and give them a way to cancel.
- **Unrecognized charges.** If a customer questions a renewal, have the original agreement and payment records handy.
- **Changes between bills.** Someone has to work out what a customer owes when they add seats, switch plans or pause service partway through a period.

## How do you set up recurring billing?

Decide what to charge and how often, choose between automatic charges and invoices, and connect a payment gateway. Get the customer's authorization before the first charge and set up how you'll handle renewals, failed payments and cancellations.

### 1. Decide what you charge and how often

Choose a pricing model and a billing interval. For a fixed fee, write down the price and what it covers. For a variable bill, specify what you count, when you count it and how you turn that count into a charge.

Decide whether to offer a free trial and when paid service begins. Use these details to set up your [plans and subscriptions](/product/subscriptions).

### 2. Choose: charge automatically or send an invoice

Charge automatically if the customer can authorize future payments at checkout.

Send an invoice if their finance team needs to approve each bill. Agree on who receives it and when payment is due.

### 3. Connect a payment gateway and choose payment methods

A payment gateway processes payment requests. Check that the gateway you choose supports the countries you sell in, the payment methods you want to offer and recurring charges on those methods.

For US customers, consider cards and ACH bank debits. You can review [how Two Minute Billing handles payments](/product/payments) and [which gateways you can connect](/integrations).

Have customers enter card details directly into the gateway's payment form. With Two Minute Billing, the card number stays with the gateway. The billing software keeps a reference it can use to request future charges.

### 4. Get the customer's authorization before the first charge

Show customers the terms before asking for billing details. State the price or how you'll calculate it. Explain when you'll charge them and how they can cancel.

Ask customers to agree explicitly to future charges. Keep a record of the terms they saw and how they accepted them.

### 5. Start the trial or take the first charge

For a subscription paid in advance, collect payment when paid service starts. If you offer a free trial, show the customer when it ends and what they'll owe if they continue.

We suggest sending the customer a reminder before the free trial ends. Include the amount, the charge date and how to cancel. Visa's notice rule is in [what a customer's authorization must cover](#what-must-a-customers-authorization-cover).

### 6. Add tax

Determine which taxes apply to the sale and show the applicable amounts on the invoice. For US software subscriptions, a starting point is this [state-by-state guide to SaaS sales tax](/blog/saas-sales-tax-by-state).

Two Minute Billing calculates sales tax, VAT and GST on individual invoice lines and keeps the records. You or your accountant file the returns and pay the tax.

### 7. Plan what happens when a payment fails

Decide how to handle a temporary decline and when to ask the customer for a different payment method. Write the payment emails and choose what happens to access if the balance remains unpaid.

The process of following up on overdue payments is called dunning. Here's [how dunning works](/blog/what-is-dunning).

### 8. Let customers change and cancel

Give subscribers a clear place to update payment details, request a plan change or cancel. Before they confirm a change, show when it takes effect and how it affects the bill.

For cancellations, tell customers when access ends and whether they still owe anything.

### 9. Send receipts and keep records

After a successful charge, send a receipt that identifies your business, the subscription and the period the payment covers.

Keep the invoice and payment record alongside the customer's authorization. If a subscriber questions a charge, you can trace it back to the price and schedule they accepted.

## Should you charge automatically or send an invoice?

Charge automatically if the customer can approve future payments in advance. If they need to review each bill, send it to the person responsible for payment.

| | Collect automatically | Send a bill for payment |
|---|---|---|
| Suitable for | Subscribers who authorize ongoing charges at signup | Accounts that require purchase orders or approval for each bill |
| Payment timing | You request payment on the scheduled date | The customer pays under the agreed terms |
| What the customer does each period | Takes action only if the payment needs attention | Reviews the bill and arranges payment |
| If payment doesn't arrive | Check the decline reason and retry or request updated details | Check the due date and follow up on the overdue balance |
| Work for your team | Review unsuccessful charges and account changes | Track outstanding invoices and contact customers about late payments |

Decide whether to offer both arrangements on the same plan. A business customer may want the same subscription as a self-serve buyer but need the invoice sent to accounts payable.

## What must a customer's authorization cover?

The authorization should tell the customer what they'll pay, when you'll charge them and how they can stop the charges. Include the terms that apply to their payment method and how they signed up.

The requirements depend on how you sell the subscription and how the customer pays. The following is general information about US law and Visa's rules. Ask a lawyer to review your terms and consent process for the payment methods you accept and the places where you sell.

**Visa's rules.** Under the 10/24/2026 edition of the Visa Core Rules, a merchant needs the cardholder's “express informed consent” to an agreement to store payment credentials. The agreement must include cancellation and refund policies.

For recurring payments, Visa also sets these requirements.

- Provide a “simple cancellation procedure” and an online way to cancel if you originally accepted the order online.
- State the fixed dates or intervals when you'll process payments.
- Notify the cardholder at least 7 days before certain recurring transactions, such as the first charge after a free trial.

**Online sales to consumers.** The Restore Online Shoppers' Confidence Act (ROSCA), 15 U.S.C. § 8403, covers online sales through a negative option feature. A subscription that continues unless the consumer cancels is an example.

For covered sales, ROSCA requires all three of the following.

- The seller “clearly and conspicuously discloses all material terms of the transaction before obtaining the consumer’s billing information”.
- The seller obtains the consumer's “express informed consent” before charging them.
- The seller provides “simple mechanisms for a consumer to stop recurring charges”.

**Bank debits from consumers.** Regulation E requires “a writing signed or similarly authenticated by the consumer” to authorize preauthorized electronic debits from a consumer's account. Whoever obtains the authorization must give the consumer a copy.

**Sample checkout wording for a fixed-price subscription (not legal advice)**

Fill in the brackets with your actual offer and policies.

> Your \[plan name\] subscription costs \[amount\] every \[billing interval\], plus applicable tax. Your first payment is due on \[date\]. We'll charge your \[payment method\] automatically on \[renewal dates or schedule\] until you cancel.
>
> \[If applicable, explain when the free trial ends and when paid service begins.\] To cancel, \[instructions\]. Cancellation takes effect \[when\]. Our refund policy is \[policy\].
>
> \[ \] I accept these terms and authorize \[business name\] to collect the payments described above from my \[payment method\].

Leave the box unchecked and put the price within sight of it. Send the customer a copy of the agreement.

## What happens when a recurring payment fails?

Check the bank's decline reason to decide what to do next. A temporary problem may clear before the next attempt, while a card issue may need the customer's attention.

Set your business's retry schedule in [Two Minute Billing's payment recovery tools](/product/recovery). Smart mode retries temporary declines, pauses the invoice when the customer must act and stops immediately when retries are prohibited.

::blog-figure{src="recurring-billing/retry-timeline" phone-height="1100" alt="A failed renewal can lead to scheduled retries, and saving a working card pays the balance at once." caption="Days 1, 3, 5 and 7 are the default retry days, and each business sets its own schedule."}
::

The email shows the amount owed and why the charge failed. Customers can pay or update their payment details from the email. Saving a working card pays the balance immediately.

If the balance remains unpaid, leave it outstanding, void the invoice or write it off. Separately, decide whether to keep the subscription active or cancel it.

## How do you handle refunds, cancellations and chargebacks?

Visa requires cancellation and refund policies in agreements for stored credentials. Explain what happens to future charges, past payments and service access.

- **Cancellations.** Confirm when billing and access end, including whether customers can use the rest of a paid period.
- **Refunds.** Check the policy the customer accepted. Record the refund amount and whether to collect the next renewal.
- **Chargebacks.** To respond to a dispute, gather the authorization, invoice, receipt and any trial reminder or cancellation confirmation. Compare their dates with the disputed charge.

Decide separately whether to refund a payment and cancel renewals. Record both decisions so the next bill reflects the agreement.

## Can a customer turn off recurring billing?

Yes, customers can stop future charges through your business. Visa requires online cancellation for recurring orders you originally accepted online.

Under Regulation E, consumers can also ask their bank to stop a preauthorized electronic payment.

Address the subscription separately. Explain how to end service and what happens to any unpaid balance for service already used.

## FAQ

Your choice of billing software depends on how you sell subscriptions and what you want to automate.

### What is the best recurring payment system for my business?

Look for a system that charges through the payment gateway you choose and supports your pricing model. Check how it handles trials, tax, failed payments and changes to a subscription partway through a billing period. Test those situations with an example subscription before committing.

### How do I set up a payment plan for a client?

For a fixed total, agree with the client on the installment amount, the due dates and when payments will end. Then [choose how to collect each installment](#should-you-charge-automatically-or-send-an-invoice).

### How can I automate recurring billing in my app?

Use your billing software's API to create a subscription when a customer signs up. Follow the [recurring billing setup steps](#how-do-you-set-up-recurring-billing) to decide which actions to automate. In Two Minute Billing's test mode, you can use a test card and fast-forward the clock to check that a renewal runs as expected.

### What's the difference between a recurring payment and a subscription?

A subscription is the agreement to provide an ongoing product or service. A recurring payment is a scheduled transfer of money to pay for it. You can also sell a subscription to a customer who prefers to [pay each invoice separately](#should-you-charge-automatically-or-send-an-invoice).

## Conclusion

Before you go live, test a renewal from the customer's point of view. Compare the invoice with the offer at checkout and make sure you can explain any difference.

[Use Two Minute Billing for free](/pricing) while you bill less than $1,000 a month, with no credit card required.
