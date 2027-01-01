import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { createStripeClient, resolveEnv, resolvePriceIdByLookupKey } from "../_shared/stripe.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

import { planLookupKey } from "../_shared/plan-prices.ts";
import { hasEarlierSubscription } from "../_shared/subscription-history.ts";
import { subscribeDuringGift } from "../_shared/gift-packs.ts";

const TRIAL_DAYS = 30;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { tier, mode = "paid", environment, billing = "monthly" } = await req.json();
    const lookupKey = planLookupKey(tier, billing);
    if (!lookupKey) throw new Error("Invalid tier");
    const wantsTrial = mode === "trial";
    const env = resolveEnv(environment);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? ""
    );
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Not authenticated");
    const token = authHeader.replace("Bearer ", "");
    const { data: userData } = await supabase.auth.getUser(token);
    const user = userData.user;
    if (!user?.email) throw new Error("Not authenticated");

    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    const stripe = createStripeClient(env);
    const priceId = await resolvePriceIdByLookupKey(stripe, lookupKey);

    // Only a real earlier subscription or gift rules out the trial.
    if (wantsTrial && await hasEarlierSubscription(admin, stripe, { userId: user.id, email: user.email })) {
      throw new Error("You're not eligible for a free trial. You can still subscribe at the regular price.");
    }

    // Bought gift months still running: billing starts when they end.
    const { data: gift, error: giftError } = await admin.from("gift_codes")
      .select("tier, ends_at").eq("redeemed_by", user.id).eq("applied_as", "access")
      .not("stripe_checkout_session_id", "is", null).gt("ends_at", new Date().toISOString())
      .order("ends_at", { ascending: false }).limit(1).maybeSingle();
    if (giftError) throw new Error(giftError.message);
    let deferred: number | null = null;
    if (gift) {
      const result = subscribeDuringGift({
        giftTier: gift.tier, giftEndsAt: new Date(gift.ends_at).getTime(), chosenTier: tier, now: Date.now(),
      });
      if (result.refuse) {
        const until = new Date(gift.ends_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
        const name = gift.tier[0].toUpperCase() + gift.tier.slice(1);
        // 200 so the Pricing page can show the reason.
        return new Response(JSON.stringify({
          error: `You have ${name} gift months until ${until}. Choose ${name} now and billing starts then, or change plan after that date.`,
        }), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 });
      }
      deferred = result.trialEnd;
    }

    const existing = await stripe.customers.list({ email: user.email, limit: 1 });
    let customerId = existing.data[0]?.id;

    if (!customerId) {
      const created = await stripe.customers.create({
        email: user.email,
        metadata: { userId: user.id },
      });
      customerId = created.id;
    }

    const origin = req.headers.get("origin") || "https://booksuite.online";
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      mode: "subscription",
      payment_method_collection: "always",
      success_url: `${origin}/dashboard?subscribed=1`,
      cancel_url: `${origin}/pricing`,
      subscription_data: {
        metadata: {
          user_id: user.id, tier,
          ...(deferred ? { booksuite_gift_until: String(deferred), booksuite_gift_tier: gift!.tier } : {}),
        },
        ...(deferred ? { trial_end: deferred } : wantsTrial ? { trial_period_days: TRIAL_DAYS } : {}),
      },
    });

    return new Response(JSON.stringify({ url: session.url, trial: wantsTrial }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return new Response(JSON.stringify({ error: msg }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
