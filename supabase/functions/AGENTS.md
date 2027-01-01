## Partner programme

- Numbers live only in `_shared/partner-config.ts` and rules in `_shared/partner-rules.ts` (unit-tested); every partner write goes through a `partner-*` function, and roles (`admin`, `partner_manager`) are checked there and in RLS. Why: money and access rules must hold whatever the browser does.
- A creator demo is `partners.demo_ends_at`, read by `get_active_tier`, `booking_fee_tier` and `check-subscription`, never a subscribed `subscriptions` row. Why: demos must end by themselves and never count as revenue.
- Partner money: pure maths in `_shared/partner-rules.ts`, job logic over injected deps in `_shared/partner-money.ts` (unit-tested, Stripe only wired in `partner-money-deps.ts`); payouts are reserved in the database before any transfer, and jobs accept only `_shared/cron-auth.ts` callers. Why: each partner is paid once, and tests never touch real Stripe.
- Gift packs: config and rules in `_shared/gift-packs.ts` (unit-tested); codes are created only server-side, once per checkout session id, by `gift-pack` sync or the webhook. Why: one payment must give exactly one code even if a notification is missed or repeated.
