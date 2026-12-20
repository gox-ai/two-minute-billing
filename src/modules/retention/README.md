# retention

Retention rules: which offers the portal cancel flow shows, by the customer's reason and by
who is cancelling. Settings → Retention rules.

## How a cancel picks its offers

1. The portal loads the flow (`GET /portal/v1/subscriptions/:sub/cancel_flow`). When any
   enabled rule looks at the reason, the flow returns `reason_first: true` and the page asks
   the reason before it shows offers (a business with the reason step off gets it as optional).
2. The page loads the flow again with `?reason_code=`. Rules are checked in `position` order;
   the first **enabled** rule whose conditions **all** match decides the offers.
3. A rule with `offers: {}` shows no offers (e.g. "just trying it out").
4. No match = the business's default offers (`storefront_config.retention_*`, Settings →
   Customer portal). A business with no rules keeps the flow it had.
5. Taking an offer (`POST …/retention_offer {offer, reason_code}`) re-runs the match for that
   reason, so a customer can only take an offer their reason was given.

"Offer once per customer" (`retention_offer_once`) applies to rule offers too.

**Merchant app override.** `POST …/customers/:cus/portal_sessions {retention: {skip_offers?,
coupon?}}` (0571, `portal_sessions.retention`): `skip_offers` shows no offers in that session;
`coupon` (must be active) becomes the discount offer whatever the rule.

**Staff.** `GET /v1/businesses/:biz/subscriptions/:sub/retention_offers?reason_code=` returns
the offers the rules give for that reason, and `POST …/retention_offer` takes one for the
customer. The portal's cancel switch does not apply to staff; "offer once" does. The staff
cancel dialog shows them. The event's `retention.by` says `staff`.

**What the customer loses.** With `cancel_show_lost_benefits` (default off) the flow returns
`lost_benefits`: one line per feature the subscription's plans grant (switch on, quota > 0,
unlimited), at most 8. A 100% coupon reads "Your next N payments are free".

## Conditions (`conditionsSchema`, AND)

| Key | Matches |
|---|---|
| `reason_codes` | the reason code given |
| `reason_categories` | the reason's category (`reason_codes.category`: pricing, competitor, product, support, not_needed, temporary, other) |
| `months_subscribed` `{gte?, lt?}` | whole months since `started_at` (else `start_date`, `created_at`), business clock |
| `mrr` `{gte_minor?, lt_minor?, currency}` | the subscription's MRR; another currency never matches |
| `total_paid` `{gte_minor?, lt_minor?, currency}` | the customer's succeeded payments less succeeded refunds, in that currency (read only when a rule asks) |
| `plans` | a plan product id on the subscription |
| `billing_periods` | `billing_period_unit` |
| `statuses` | active, in_trial, non_renewing, paused |
| `customer_metadata`, `subscription_metadata` | every key equals the value |

## Offers (`offersSchema`, at most one of each)

`pause {months 1–12 | null, customer_chooses}` · `downgrade {price}` (a recurring plan price,
scheduled for the term end; now in a trial) · `discount {coupon}` (applied at once) ·
`contact {url}`. Coupon and price must exist and be active when the rule is saved. Every
rule's coupon is refused by the portal and checkout coupon boxes (`retention-coupon.ts`).

## Records and events

`retention_events` (0483, extended 0570): `flow_started` (once per subscription per half hour),
`offer_accepted`, `cancelled`, each with `rule_id`, MRR and currency; a discount also stores
`discount_mrr_minor` (what it takes off MRR each month while it lasts, an estimate from the
coupon), a cancel stores the customer's `comment`. A taken offer emits
`subscription_retention_offer_accepted`. The portal report (`/portal_report` → `retention`)
reads them: opened flows, saves by rule, saved MRR and saved MRR after discounts.

## Tests (experiments)

`retention_rules.experiment` (0572): `{control_percent 0–50, variant_b?: {percent, offers}}`.
`assignVariant` puts each subscription in one arm for good (sha256 of subscription + rule):
`control` sees no offers; of the rest, `variant_b.percent` see variant B's offers, the others the
rule's own (`a`). Every event records its `variant`; `offers_viewed` (once per subscription per
half hour, when the flow's offers are final) is the base. The report's `experiments` gives per
arm: saw, accepted, cancelled, saved, cancel rate — control is the baseline.

## Competitor question and titles

`cancel_competitors` (≤20 names): after a reason in the `competitor` category the portal asks
"Which product?" — a name from the list, or typed (after Other, or always when there is no
list); a list name is stored as the business wrote it, typed text as written (trimmed, ≤60). Report: `competitors`. `cancel_copy` overrides the three step titles.

## Embedded cancel flow

A portal session with `action: "cancel_flow", object: <sub>` opens `/portal/cancel?sub=` — the
cancel flow alone. With `embed_origin` the merchant shows it with `TMB.cancelFlow.open({url})`
(popup, 520×720 unless the call sets a size) or `.mount(el, {url})` (inline). The frame posts
`cancel_flow {outcome: offer_accepted | cancelled | kept, subscription, offer?}`; the popup closes
at once on `kept`, 2 s after the others (`closeOnDone: false` keeps it).

## Win-back offers (`winback.ts`)

A coupon for a customer who cancelled (`in_term`: `cancel_at_period_end`, plan still running) or
whose subscription ended (`ended`). `winback_offers` (0578) is ordered like the rules; conditions
are the rule conditions without `statuses`, plus `states` and `days_since` (since
`cancel_booked_at` or `canceled_at`). The reason is the subscription's `cancel_reason_code`.
No offer while the customer has any live subscription. Showing an offer (portal banner,
`/portal/winback`) records a `winback_grants` row: open `valid_days` (3–90, default 14) from then,
and no other offer for `wait_months` (1–36, default 12) after the newest grant. The API read
(`GET /customers/:cus/winback_offer`) and a dashboard preview record nothing. Claim, in term:
`reactivateSubscription` + the coupon, no charge. Claim, ended: the restart checkout
(`mintRestartSession` with `coupons`, `restart_price`), eligibility as restart without
`allow_restart`/window; completion marks the grant (`markWinbackClaimedByCheckout`). The coupon
may not be a cancel-flow coupon: those are refused at checkout. Events
`subscription_winback_offer_shown` / `_claimed`. Portal link action `winback` (no object) →
`TMB.winback.open/mount`; `show_in_portal` off hides only the portal banner.

**Email sequence (`winback-email.ts`, 0579, 0597).** `email_days` (1–5 days, each 1–90,
sorted; default `[1, 3, 5]`; null = none) per offer, counted from the cancel
(`cancel_booked_at`, else `canceled_at`), for a plan in term or ended. `email_after_days` is a
deprecated alias (`[n]` on write, the first day on read). The `winback_emails` tick pass looks at
cancelled subscriptions of businesses with the `winback_offer` email type on, inside a 7-day
window after any enabled offer's email day: `winbackOfferForEmail` records the grant (or reuses
the open one) and returns the step; the claim moves `winback_grants.emails_sent` to the number of
days due (missed days send once, never a burst), then one `email_messages` row with a portal link
to `/portal/winback` that lives as long as the offer. Later emails get "Reminder: " before the
subject. In term the copy says keep (`endsDate`), after the end come back (`endedDate`). A plan
that ends mid-sequence keeps its open grant (its `state` moves to `ended`). A claim, a live
subscription or the offer's end stops it. `winback_email_checks`: `done` is final, others are
looked at again after a day.

## Activity

`GET /v1/businesses/:biz/retention_events?start=&end=&limit=` (business days, at most 1000,
newest first): each offer taken and cancel with customer, reason, rule, comment, MRR and an
`outcome` — `saved` (no cancel within the 30-day hold), `pending` (hold not over), `lost`
(cancelled within the hold), `cancelled`, and `by` (`customer` | `staff`). `q` matches words in
the comment or the competitor (trigram index, 0573); `by` filters on who took the offer. The
Retention report shows the newest 50 and exports up to 1000 as CSV. Notification kind `cancellation_saved` (off by default) fires on a taken offer.

## Retention report (`report.ts`)

`GET /v1/businesses/:biz/retention_report?start=&end=&compare=&currency=&plan=&rule=&category=&by=`
— Reports → Retention. Saves, lost and save rate come from `cancellationSaves`, the same as the
library's Cancellation Saves figure. Filters narrow rows AFTER saves are worked out (a cancel
revokes a save whatever the filter); `opened` and `left_without_choice` are null with a rule,
category or By filter, because a started flow has none of those. Funnel: opened → gave a
reason → saw offers → took an offer → saved after 30 days; "left" = opened with no choice
within a day. Offers `shown` comes from `offers_viewed.offers` (0573; null before). Rule tests:
each arm's cancel rate against the control group, a two-proportion z-test at 95%, and at least
30 customers per group (`compareToControl`). Library figures: `retention_saved_mrr`,
`retention_net_saved_mrr`, `retention_flows_opened`.

## Comment themes (`themes.ts`)

`GET /retention_comment_themes?start=&end=` returns the newest run for the range and never calls
a model. `POST` (dashboard members only; `assistant:use` + `reports:view`) groups up to 500
comments in one call on the assistant's model (own key, else platform), records the tokens on
the assistant allowance, refuses when it is used up, and allows one run per business per 10
minutes. Comments are data in the prompt; the reply is parsed as JSON and each comment counts in
one theme at most. Table `retention_comment_themes` (0573), org RLS.

## Surface

```
GET    /v1/businesses/:biz/retention_rules
POST   /v1/businesses/:biz/retention_rules            { name, conditions?, offers?, enabled?, position? }
GET    /v1/businesses/:biz/retention_rules/:rrl
PATCH  /v1/businesses/:biz/retention_rules/:rrl       { name?, conditions?, offers?, enabled?, position? }
DELETE /v1/businesses/:biz/retention_rules/:rrl
POST   /v1/businesses/:biz/retention_rules/reorder    { ids: [every rule id, first checked first] }
POST   /v1/businesses/:biz/retention_rules/preview    { subscription, reason_code? } → rule + offers
GET    /v1/businesses/:biz/winback_offers             (+ POST, GET/PATCH/DELETE :wbo, POST reorder)
GET    /v1/businesses/:biz/customers/:cus/winback_offer   the offer now; records nothing
GET    /v1/businesses/:biz/winback_report?start=&end=
GET    /portal/v1/winback                              shows it (records the grant)
POST   /portal/v1/winback/claim                        { return_url?, cancel_url? }
```

At most 50 rules per business. Table `retention_rules` (migration 0570), org RLS.
Suites: `pnpm verify:retention-rules`, `pnpm verify:retention-report` (mock model; no AI cost),
`pnpm verify:winback`.

## Changelog

- **2026-12-16** — Win-back email sequence (0597): `email_days` (default 1, 3, 5) from the
  cancel, in term or ended; `emails_sent` on grants; "Reminder: " subjects; in-term wording;
  a grant follows its plan from in term to ended. `email_after_days` deprecated.

- **2026-12-12** — Win-back offers (`winback.ts`, migration 0578): settings page, API, portal
  banner and `/portal/winback`, `TMB.winback`, claim (in term / ended), grants with validity and
  wait, events, report section. `verify:winback`.

- **2026-12-10** — PR4: Reports → Retention (`retention_report`), comment search + `by` on
  `retention_events`, comment themes on request (`retention_comment_themes`), 0573 (`actor`,
  `offers` on events, comment trigram index, themes table), three library figures. The Portal
  report keeps a three-figure summary and links here.

- **2026-12-10** — P3: embeddable cancel flow (`cancel_flow` portal action, `/portal/cancel`,
  `TMB.cancelFlow.open/mount`, `cancel_flow` event), rule experiments (0572: control group +
  variant B, `variant` on events, `offers_viewed`), competitor question (`cancel_competitors`,
  `competitor` on events), step titles (`cancel_copy`), report `experiments` + `competitors`.
- **2026-12-10** — P2: staff offers (`/subscriptions/:sub/retention_offers`, `…/retention_offer`),
  portal-session override (0571), `cancel_show_lost_benefits`, free wording for 100% coupons,
  `retention_events` activity API + report table + CSV, notification `cancellation_saved`, portal
  cancel notifications carry the reason and the customer's words, event `retention.by`.
- **2026-12-10** — created. Rules, reason categories, rule-aware cancel flow and offer
  acceptance, comment on cancel, `flow_started`, `subscription_retention_offer_accepted`,
  report by rule + saved MRR (net of discounts). Migration 0570.
