// Paid gift-month packs. Signed in only.
//  buy    -> Stripe Checkout (one-off card payment to BookSuite)
//  sync   -> turns the caller's paid checkouts into codes (backs up the webhook)
//  redeem -> access for new or lapsed accounts, Stripe credit for paying ones
//  refund -> admin only: unused bought codes within 14 days
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { z } from "npm:zod@3.23.8";
import { createStripeClient, resolveEnv, sanitizeOrigin, type StripeEnv } from "../_shared/stripe.ts";
import {
  applyGiftCredit, canRefundGift, type CreditDeps, fulfilGift, giftCreditMinor, isPackSize, packPriceMinor, redeemRoute,
} from "../_shared/gift-packs.ts";
import { fulfilDeps } from "../_shared/gift-deps.ts";
import { definitelyNotSent } from "../_shared/partner-rules.ts";

// Defined here: the pinned supabase-js version has no "/cors" entry.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
// Expected refusals answer 200 with a message the screen can show.
const refuse = (error: string) => json({ error });

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("buy"), tier: z.enum(["silver", "gold", "platinum"]), months: z.number().int() }),
  z.object({ action: z.literal("sync") }),
  z.object({ action: z.literal("redeem"), code: z.string().trim().min(1).max(40) }),
  z.object({ action: z.literal("refund"), codeId: z.string().uuid() }),
]);

const REDEEM_ERRORS: Record<string, string> = {
  INVALID_CODE: "That gift code is not valid.",
  REFUNDED: "This code has been refunded.",
  ALREADY_USED: "That code has already been redeemed.",
  EXPIRED: "This code has expired.",
  DEMO_RUNNING: "You can use this code after your free demo ends.",
  GIFT_RUNNING: "You already have gift months running. Use this code when they end.",
  ACTIVE_SUBSCRIPTION: "You already have an active subscription.",
  trial: "You can use this code after your free trial ends.",
};

// deno-lint-ignore no-explicit-any
type Any = any;

/** The caller's Stripe subscription that matters, and a customer to credit. */
async function findSubscription(stripe: Any, email: string): Promise<{ status: string; customerId: string } | null> {
  const customers = await stripe.customers.list({ email, limit: 10 });
  for (const customer of customers.data) {
    const subs = await stripe.subscriptions.list({ customer: customer.id, status: "all", limit: 10 });
    const current = subs.data.find((s: Any) => ["active", "trialing", "past_due"].includes(s.status));
    if (current) return { status: current.status, customerId: customer.id };
  }
  return null;
}

function creditDeps(admin: Any, stripe: Any, userId: string): CreditDeps {
  return {
    findCredit: async (customerId, codeId) => {
      const list = await stripe.customers.listBalanceTransactions(customerId, { limit: 100 });
      return list.data.find((t: Any) => t.metadata?.booksuite_gift_id === codeId)?.id ?? null;
    },
    createCredit: async (customerId, amountMinor, codeId) => {
      // A negative balance is money the customer has in credit.
      const t = await stripe.customers.createBalanceTransaction(customerId, {
        amount: -amountMinor, currency: "gbp", description: "BookSuite gift months",
        metadata: { booksuite_gift_id: codeId },
      }, { idempotencyKey: `gift-credit-${codeId}` });
      return t.id;
    },
    saveCredit: async (codeId, creditId) => {
      const { error } = await admin.from("gift_codes").update({ stripe_credit_id: creditId }).eq("id", codeId);
      if (error) throw new Error(error.message);
    },
    release: async (codeId) => {
      const { error } = await admin.from("gift_codes")
        .update({ redeemed_by: null, redeemed_at: null, applied_as: null, ends_at: null })
        .eq("id", codeId).eq("redeemed_by", userId).is("stripe_credit_id", null);
      if (error) console.error("gift release failed", codeId, error.message);
    },
    definitelyNotSent,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Not authenticated" }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: userData } = await caller.auth.getUser(authHeader.replace("Bearer ", ""));
    const user = userData.user;
    if (!user?.email || !user.email_confirmed_at) return json({ error: "Not authenticated" }, 401);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid request" }, 400);
    const body = parsed.data;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    // The same Stripe environment as subscriptions.
    const env = resolveEnv(undefined);

    const check = <T>({ data, error }: { data: T; error: { message: string } | null }): T => {
      if (error) throw new Error(error.message);
      return data;
    };

    if (body.action === "buy") {
      if (!isPackSize(body.months)) return json({ error: "Invalid request" }, 400);
      if (check(await admin.rpc("is_demo_account", { _user_id: user.id }))) {
        return refuse("Gift months can't be bought during a free demo.");
      }
      const plan = check(await admin.from("subscriptions")
        .select("current_period_end").eq("user_id", user.id).eq("subscribed", true).maybeSingle()) as Any;
      if (!plan || (plan.current_period_end && new Date(plan.current_period_end) <= new Date())) {
        return refuse("You need a plan to buy gift months.");
      }
      const stripe: Any = createStripeClient(env);
      const existing = await stripe.customers.list({ email: user.email, limit: 1 });
      const customer = existing.data[0]?.id
        ?? (await stripe.customers.create({ email: user.email, metadata: { userId: user.id } })).id;
      const origin = sanitizeOrigin(req.headers.get("origin"), "https://booksuite.online");
      const tierName = body.tier[0].toUpperCase() + body.tier.slice(1);
      const name = `BookSuite ${tierName} gift: ${body.months} ${body.months === 1 ? "month" : "months"}`;
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer,
        payment_method_types: ["card"],
        line_items: [{
          price_data: { currency: "gbp", unit_amount: packPriceMinor(body.tier, body.months), product_data: { name } },
          quantity: 1,
        }],
        metadata: { kind: "gift_pack", buyer_id: user.id, tier: body.tier, months: String(body.months) },
        payment_intent_data: { description: name, metadata: { kind: "gift_pack" } },
        success_url: `${origin}/dashboard?gift=paid`,
        cancel_url: `${origin}/dashboard`,
      });
      return json({ url: session.url });
    }

    if (body.action === "sync") {
      const stripe: Any = createStripeClient(env);
      const deps = fulfilDeps(admin, stripe, env);
      const customers = await stripe.customers.list({ email: user.email, limit: 10 });
      let added = 0;
      for (const customer of customers.data) {
        const sessions = await stripe.checkout.sessions.list({ customer: customer.id, limit: 20 });
        for (const session of sessions.data) {
          if (session.metadata?.buyer_id === user.id && await fulfilGift(deps, session)) added++;
        }
      }
      return json({ added });
    }

    if (body.action === "redeem") {
      const code = body.code.toUpperCase();
      const row = check(await admin.from("gift_codes").select("*").eq("code", code).maybeSingle()) as Any;
      const bought = !!row?.stripe_checkout_session_id;

      if (bought) {
        if (row.environment !== env) return refuse(REDEEM_ERRORS.INVALID_CODE);
        // A credit that was claimed but not confirmed can be finished by retrying.
        const unfinished = row.redeemed_by === user.id && row.applied_as === "credit" && !row.stripe_credit_id;
        if (row.refunded_at) return refuse(REDEEM_ERRORS.REFUNDED);
        if (row.redeemed_at && !unfinished) return refuse(REDEEM_ERRORS.ALREADY_USED);
        if (!row.redeemed_at && row.expires_at && new Date(row.expires_at) <= new Date()) return refuse(REDEEM_ERRORS.EXPIRED);

        const stripe: Any = createStripeClient(env);
        const subscription = await findSubscription(stripe, user.email);
        let route = unfinished ? "credit" : redeemRoute({
          demo: !!check(await admin.rpc("is_demo_account", { _user_id: user.id })),
          giftRunning: !!check(await admin.rpc("gift_running", { _user_id: user.id })),
          subscriptionStatus: subscription?.status ?? null,
        });
        if (route === "demo") return refuse(REDEEM_ERRORS.DEMO_RUNNING);
        if (route === "running") return refuse(REDEEM_ERRORS.GIFT_RUNNING);
        if (route === "trial") return refuse(REDEEM_ERRORS.trial);
        if (route === "credit") {
          if (!subscription) return refuse("We couldn't find your subscription. Please contact us.");
          if (!unfinished && !check(await admin.rpc("claim_gift_credit", { _code_id: row.id, _user_id: user.id }))) {
            return refuse("That code can't be redeemed right now.");
          }
          const amountMinor = giftCreditMinor(row.tier, row.months);
          await applyGiftCredit(creditDeps(admin, stripe, user.id), { codeId: row.id, customerId: subscription.customerId, amountMinor });
          return json({ applied: "credit", tier: row.tier, months: row.months, amountMinor });
        }
      }

      // Access: the database checks everything again, as the caller.
      const { data, error } = await caller.rpc("redeem_gift_code", { p_code: code });
      if (error) {
        const known = Object.keys(REDEEM_ERRORS).find((k) => error.message.includes(k));
        if (!known) throw new Error(error.message);
        return refuse(REDEEM_ERRORS[known]);
      }
      const result = (data as Any)?.[0];
      return json({ applied: "access", tier: result?.out_tier, months: bought ? row.months : 1, until: result?.out_period_end });
    }

    // refund
    const { data: isAdmin, error: roleError } = await caller.rpc("has_role", { _user_id: user.id, _role: "admin" });
    if (roleError) throw new Error(roleError.message);
    if (isAdmin !== true) return json({ error: "Forbidden" }, 403);
    const row = check(await admin.from("gift_codes").select("*").eq("id", body.codeId).maybeSingle()) as Any;
    if (!row || !canRefundGift(row)) return refuse("This code can't be refunded.");
    // Lock the code first, so it can't be redeemed while Stripe is refunding.
    const claimed = check(await admin.from("gift_codes").update({ refunded_at: new Date().toISOString() })
      .eq("id", row.id).is("redeemed_at", null).is("stripe_refund_id", null).select("id")) as Any[];
    if (!claimed.length) return refuse("This code has just been used or refunded.");
    let refundId: string;
    try {
      const stripe: Any = createStripeClient(row.environment as StripeEnv);
      const refund = await stripe.refunds.create(
        { payment_intent: row.stripe_payment_intent_id }, { idempotencyKey: `gift-refund-${row.id}` });
      refundId = refund.id;
    } catch (e) {
      const error = e as { code?: string; message?: string };
      console.error("gift refund failed", row.id, error.message);
      if (error.code === "charge_already_refunded") refundId = "stripe";
      else if (definitelyNotSent(e)) {
        check(await admin.from("gift_codes").update({ refunded_at: null }).eq("id", row.id).is("stripe_refund_id", null));
        return refuse(`Stripe refused the refund: ${error.message}`);
      } else return refuse("Stripe didn't confirm the refund. Press Refund again.");
    }
    check(await admin.from("gift_codes").update({ stripe_refund_id: refundId }).eq("id", row.id));
    return json({ ok: true });
  } catch (e) {
    console.error("gift-pack error", e);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});
