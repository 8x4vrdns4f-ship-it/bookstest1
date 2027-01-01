# BookSuite partner programme

Your fixed rules are built as written unless listed below. Everything stays hidden behind an admin switch, "Partner programme live" (default off). While it is off, only your admin account can see the new pages.

## Where the spec meets the app today

1. **Free trial bug (already there).** The plan check saves a record for every signed-in user, paying or not. Checkout then treats any record as "already had a subscription". So a business that finishes setup and reaches the dashboard before choosing a plan is refused the trial. Referred sign-ups would hit this. Step 0 fixes it. Found by reading the code, not by running it.
2. **"No earlier subscription"** therefore has to check real history (Stripe subscriptions and redeemed gift codes), not whether a record exists.
3. **There is a Stripe webhook in the code** (refunds, disputes, paid invoices) and a live signing secret is saved. I have not checked that Stripe is delivering to it. The daily job stays the source of truth.
4. **Every non-staff sign-up gets a business automatically**, so creators look like businesses. Rule: a business gets its link automatically once it has a plan (trial, paid or gift). A creator gets one only when accepted.
5. **Plan limits are enforced in the database**, so the demo cannot live only in the plan check. The database tier functions must read it too.
6. **Subscription invoices can include booking-cost charges** (refunds, card fees, chargebacks a business owes). Commission counts plan lines only.
7. **Businesses connecting Stripe must accept responsibility for booking refunds and chargebacks.** A business that only wants commission would have to tick that too. I keep the existing step, as you asked to reuse it.
8. **Gift packs do not exist yet.** I add a "demo account" check for the future purchase to use.
9. **Transfers need money in BookSuite's Stripe balance.** If it is paid out to your bank before the 1st, transfers fail and retry next month. I have not checked your payout settings.
10. **Subscription checkout uses live Stripe even in preview**, so commission is tested with sample data, not a real subscription.
11. **Platinum has no booking fees**, so demo creators taking real bookings pay none.

## Tracking and cookie consent (what I chose)

- UK rules cover browser storage including sessionStorage, not only cookies ([ICO](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/what-are-storage-and-access-technologies)). I treat referral storage as needing consent (my reading, not legal advice).
- **Before consent:** the code is held only in the page's memory and the URL (carried into sign-up and Google sign-in). Nothing is written to the device.
- **After Accept:** saved in localStorage for 30 days, last click wins.
- Earlier "Accept" answers did not cover referrals, so the banner asks again, only for visitors arriving on a referral link. Normal visitors see no change. The Cookie page gets a referral line and a "forget my referral" button.
- A code typed at sign-up is saved on the account, so verifying on another device still works.
- Clicks are a daily count per partner, with no visitor details.

## Step 0

Trial eligibility counts only a real earlier subscription or gift.

## Phase A

- **Switch** in Admin.
- **Tracking and claiming:** `?ref=CODE` on any page; optional "Referral code" box on sign-up. Claimed once, only for a business account created in the last 30 days and after the click, never staff, never yourself (same user or email).
- **Refer & earn** (dashboard): link and code with copy and share, clicks, sign-ups, video submissions. Money figures show zero until Phase B.
- **/partners** (noindex, not in menus or sitemap): explanation and application form; log in or sign up first.
- **/partners/dashboard** for creators, outside the subscription paywall, including after the demo ends.
- **/partners/terms:** "coming soon".
- **Admin, Partners:** applications (Accept / Decline), partner list with stats, video review with note.
- **Creator demo:** Accept grants Platinum for 60 days, once per email, no card, ending by itself. It is not counted as a subscription or revenue.

## Phase B

- **Daily job:** records commission from paid invoices, reverses refunded or disputed ones, clears after 30 days. Repeating it never duplicates.
- **Creator Stripe connect** (Express, transfers only).
- **Monthly payout** on the 1st at 09:00 UK: re-check refunds, then one transfer per partner with £20 or more cleared. Failures are recorded with the reason and retried next month.
- **Screens:** earned, pending, cleared, paid, paying businesses, next payout date, history; admin commissions and payouts with totals.

## Commission calculation

- Monthly: 40% of the plan amount actually paid (after discounts), at most £40 per business per month, for 6 paid months. Mid-month upgrades share that month's cap.
- Annual: min(40% of amount x 6/12, £240), once.
- Monthly then annual within the 6 months: 40% of amount x remaining months/12, at most £40 x remaining months.
- Refunded months do not use up one of the 6.

## Choices I made (tell me to change any)

1. Creators are UK only at launch. Paying a transfers-only account abroad may need extra Stripe approval ([Stripe](https://support.stripe.com/questions/pay-out-to-connected-accounts-in-other-countries)). Non-UK business accounts get a test first.
2. Any refund, even partial, reverses that commission. Refunds after 30 days are not clawed back.
3. A business whose plan lapses still earns on earlier referrals.
4. Switching the programme off stops new clicks and claims; money already owed is still processed.
5. Deleting an account keeps money records; unpaid commission of a deleted partner is not paid.

## Technical details

### Tables (RLS on all; the browser never writes money, status or referrals)

| Table | Holds | Access |
|---|---|---|
| `partner_settings` | `live` | admin; public reads through `partner_programme_live()` |
| `partners` | user, kind, code, status, application fields, `demo_ends_at`, creator Stripe account | own and admin read |
| `partner_demo_grants` | email hash (survives account deletion) | server only |
| `partner_click_days` | partner, day, clicks | server only |
| `partner_referrals` | partner, referred user (unique), source, Stripe customer | admin read; partners get totals only via `partner_stats()` |
| `partner_videos` | URL, platform, status, admin note | own read and insert (waiting only); admin read and update |
| `partner_commissions` (B) | unique invoice id, base, amount, months, status, clears_at | admin read |
| `partner_payouts` (B) | unique partner + month, amount, transfer id, status, error | own and admin read |

### Functions and jobs

| Name | Phase | Purpose |
|---|---|---|
| `partner-click` | A | public, rate limited, counts a click |
| `partner-claim` | A | signed in; all eligibility checks |
| `partner-apply` | A | application, and a business's own code |
| `partner-admin` | A | admin only: accept, decline, demo, video review |
| `partner-connect` | B | creator onboarding link and status |
| `partner-commissions` | B | daily scheduled job |
| `partner-payouts` | B | scheduled 08:00 and 09:00 UTC on the 1st; runs only when it is 09:00 in London |

- Jobs use Lovable Cloud's managed scheduled-job authentication.
- Config: one pure file, `_shared/partner-config.ts` (40%, 6 months, £40, £240, 30 days, £20, 60 demo days, 30 attribution days). Maths in `_shared/partner-rules.ts`.
- Demo: `get_active_tier` and `booking_fee_tier` fall back to `demo_ends_at`; `check-subscription` returns Platinum with status `demo` without writing a subscribed record; the widget dialog reads the same answer; no cancel or manage buttons in demo.
- Step 0: `create-checkout` eligibility. Phase A also touches `delete-account`, `routeAfterAuth`, `RequireSubscription`, `Auth`, the cookie banner, light-theme route lists (including `index.html`) and admin tabs.
- Commission job uses live Stripe, scans recent paid invoices, maps them by the subscription's `user_id`, and re-checks self-referral by Stripe customer.
- Payouts: rows are reserved before the transfer; the unique partner + month row and idempotency key `partner-payout-{partner}-{YYYY-MM}` guard duplicates. After an unclear failure, the transfer is looked up before anything is released.

### Tests

- A: eligibility and self-referral, code and last-click rules, 30-day expiry, demo once and expiry.
- B: every plan price, both caps, 6-month limit, annual, plan switches, discounts, booking-cost lines, trial zero, reversal, 30-day clearing, £20 carry-over, one payout per month.
- Screens checked with mocked data only; no accounts or rows created.

## Estimated credits

- Step 0: about 1.
- Phase A: 25 to 35.
- Phase B: 18 to 25.

These are rough, based on earlier work in this chat (one new table with screens cost about 6.5). Commit only; nothing is published until you say.

## Optional ideas (not included)

- Email yourself when a creator applies or submits a video, and email creators the decision.
- The current cookie banner does not control visit analytics; I can connect it separately.
