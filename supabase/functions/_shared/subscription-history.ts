// "Has this person ever had a subscription?" — used for the free trial and for
// referrals. A subscriptions row alone means nothing: check-subscription writes
// one for every signed-in user, paying or not.

type Row = { stripe_subscription_id?: string | null; price_id?: string | null; canceled_at?: string | null };

export function rowShowsSubscription(row: Row | null | undefined): boolean {
  return !!(row && (row.stripe_subscription_id || row.price_id || row.canceled_at));
}

/** Throws on lookup errors, so callers never treat a failure as "no history". */
export async function hasEarlierSubscription(
  // deno-lint-ignore no-explicit-any
  admin: any,
  // deno-lint-ignore no-explicit-any
  stripe: any,
  user: { userId: string; email: string },
): Promise<boolean> {
  const { data: row, error: rowError } = await admin
    .from("subscriptions")
    .select("stripe_subscription_id, price_id, canceled_at")
    .eq("user_id", user.userId)
    .maybeSingle();
  if (rowError) throw new Error(rowError.message);
  if (rowShowsSubscription(row)) return true;

  const { data: gifts, error: giftError } = await admin
    .from("gift_codes").select("id").eq("redeemed_by", user.userId).limit(1);
  if (giftError) throw new Error(giftError.message);
  if (gifts?.length) return true;

  const customers = await stripe.customers.list({ email: user.email, limit: 10 });
  for (const customer of customers.data) {
    const subs = await stripe.subscriptions.list({ customer: customer.id, status: "all", limit: 1 });
    if (subs.data.length) return true;
  }

  // Catches an earlier subscription bought under a different email address.
  try {
    const found = await stripe.subscriptions.search({ query: `metadata['user_id']:'${user.userId}'`, limit: 1 });
    if (found.data.length) return true;
  } catch (e) {
    console.error("subscription search failed", e);
  }
  return false;
}
