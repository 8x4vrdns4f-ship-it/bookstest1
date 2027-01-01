## Partner programme

- Numbers live only in `_shared/partner-config.ts` and rules in `_shared/partner-rules.ts` (unit-tested); every partner write goes through a `partner-*` function, and roles (`admin`, `partner_manager`) are checked there and in RLS. Why: money and access rules must hold whatever the browser does.
- A creator demo is `partners.demo_ends_at`, read by `get_active_tier`, `booking_fee_tier` and `check-subscription`, never a subscribed `subscriptions` row. Why: demos must end by themselves and never count as revenue.
