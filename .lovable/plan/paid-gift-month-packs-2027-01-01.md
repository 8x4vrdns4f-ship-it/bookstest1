# Paid gift-month packs

## What gets built

**Buying.** The "Gift months" card returns to the dashboard for any business on a plan (trial, paid or gift), not creator demo accounts. Pick a tier and a pack, pay once by card on Stripe's checkout page. No partner commission.

| Tier | 1 month | 3 months (10% off) | 6 months (15% off) |
|---|---|---|---|
| Silver | £25 | £67.50 | £127.50 |
| Gold | £59 | £159.30 | £300.90 |
| Platinum | £199 | £537.30 | £1,014.90 |

Once Stripe confirms payment, the buyer gets one code, shown as Active, Used, Expired or Refunded with a copy button. Unused codes expire after 12 months.

**Redeeming** (the existing box on Pricing).

| Redeemer | What happens |
|---|---|
| New or lapsed account | Gets that tier for the months, no card |
| Paying subscriber | Gets Stripe account credit, used on the next bills |
| On a free trial | Refused until the trial ends |
| Gift still running | Refused (one code at a time) |
| Creator demo running | Refused until the demo ends |

**Admin, Gift codes.** Shows buyer, amount and status. A Refund button appears only for unused bought codes within 14 days. It refunds in Stripe and marks the code Refunded. A refund made in Stripe, or a chargeback, also cancels an unused code.

Admin-created and existing codes behave as today: 30 days, refused if there is an active plan.

## Paying subscribers: credit, not a later billing date

I recommend credit worth the months. Stripe takes it off the next bills, with no proration and the same billing date ([Stripe](https://docs.stripe.com/billing/customer/balance)).

Pushing the billing date back would mark them as "on trial". The app would then show a free trial and charge booking fees at the trial rate.

- **Same tier, monthly:** exactly that many months free.
- **Different tier:** the plan stays the same. The credit is the gift tier's monthly price times the months. For example, 3 months of Silver (£75) on Gold covers one bill and £16 of the next.
- **Annual plan:** the same amount comes off the next yearly bill.
- Credit also pays any booking costs on the same bill.
- Partners earn only on money actually paid, so nothing on the credited part.

## Problems in the app today that affect this

1. Ending gifted access may not stick: the plan check can restore it within 30 days. Found by reading, not run. I fix it.
2. The database limit of 5 codes a month would also hit buyers. Bought codes skip it; admin codes keep it.
3. Codes are short with no attempt limit. Bought codes are longer and securely random.
4. A gift holder who subscribes is charged at once and loses the remaining time. **Addition:** date the first bill to the gift's end.
5. Stripe payment notifications are unconfirmed, so payment is also checked when the buyer returns and when the card opens.
6. Subscription-style payments are real money even in preview. I test with mocked data only.

## Wording changes

| Where | Replacement |
|---|---|
| `Pricing.tsx:77` | Delete "Gift codes for clients & partners" |
| `TierComparison.tsx:31` | "Buy gift months", ticked for all three tiers |
| `tierLimits.ts` | Remove the `giftCodes` feature (no tier gating) |
| `tierError.ts` | Remove the gift message. Admin page says "Up to 5 free codes can be created per month." |
| `niches.ts:119` | "Client portal": "Clients cancel or reschedule themselves from a secure link." |
| `niches.ts:282` | "Easy rebooking": "Clients can rebook their next treatment from their bookings page." |
| `niches.ts:294` | "Can clients pay when they book?": "They save their card when booking. The deposit or full price is taken when you confirm." |
| `niches.ts:366` | "Client portal": "Clients cancel or reschedule themselves from a secure link." |
| `niches.ts:447` | "Client portal": "Students cancel or reschedule themselves from a secure link." |
| `IndustrySections.tsx:61` (same false claim) | "Let students book the times you're free, without the back-and-forth." |
| `IndustrySections.tsx:64` | "Automatic email reminders before every lesson" |
| Redeem box | "Enter your code to add your gift months." |

## Technical details

- `gift_codes` gains: months (default 1), checkout session id (unique), payment intent, amount, environment, expiry, refunded time, applied as (access or credit), gift end. Browser access rules are unchanged.
- `redeem_gift_code` honours months, expiry and refunds. The monthly-limit trigger skips bought codes.
- `_shared/gift-packs.ts`: the one config, priced from the monthly amounts in `plan-prices.ts`.
- One new function, `gift-pack`: buy (mode payment, card only, existing Stripe helper), confirm, redeem, admin refund.
- Fulfilment is idempotent on the session id. Refunds lock the code first and use a Stripe idempotency key. Credit uses one key per code.
- Small edits: `stripe-connect-webhook`, `check-subscription`, `cancel-subscription`, `create-checkout`, `GiftCodesCard.tsx`, `GiftCodeRedeem.tsx`, `AdminGiftCodes.tsx`, `Dashboard.tsx`.
- Tests: pack prices, expiry, 14-day refunds, redemption rules, credit amounts, one code per payment.

## Estimate

About 15 to 20 credits. Commit only, no publishing.
