// Signed in partner: is my Stripe account ready for payouts, and (creators) set
// one up. Creators get a Stripe Express account that can only receive transfers.
// Businesses use the account they connect on the Payments page.
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { z } from "npm:zod@3.23.8";
import { createStripeClient, resolveEnv, sanitizeOrigin } from "../_shared/stripe.ts";

// Defined here: the pinned supabase-js version has no "/cors" entry.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const Body = z.object({ action: z.enum(["status", "start"]), origin: z.string().max(200).optional() });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const token = req.headers.get("Authorization")?.replace("Bearer ", "");
    if (!token) return json({ error: "Not authenticated" }, 401);
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: userData } = await admin.auth.getUser(token);
    const user = userData.user;
    if (!user?.email || !user.email_confirmed_at) return json({ error: "Not authenticated" }, 401);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid request" }, 400);
    const body = parsed.data;

    const [live, isAdmin] = await Promise.all([
      admin.rpc("partner_programme_live"),
      admin.rpc("has_role", { _user_id: user.id, _role: "admin" }),
    ]);
    if (live.error || isAdmin.error) throw new Error("Lookup failed");
    if (live.data !== true && isAdmin.data !== true) return json({ error: "Not available" }, 404);

    const { data: partner, error: partnerError } = await admin.from("partners")
      .select("id, kind, status, stripe_account_id, stripe_account_env").eq("user_id", user.id).maybeSingle();
    if (partnerError) throw new Error(partnerError.message);
    if (!partner || partner.status !== "accepted") return json({ error: "Your partner account isn't active." });

    const env = resolveEnv(undefined);
    const stripe = createStripeClient(env);
    let accountId: string | null =
      partner.kind === "creator" && partner.stripe_account_env === env ? partner.stripe_account_id : null;
    // Where the account is managed: here for creators, otherwise the Payments page.
    let via: "partner" | "payments" = partner.kind === "creator" ? "partner" : "payments";
    if (!accountId) {
      const { data: business, error } = await admin.from("connect_accounts")
        .select("stripe_account_id").eq("user_id", user.id).eq("environment", env).maybeSingle();
      if (error) throw new Error(error.message);
      if (business?.stripe_account_id) {
        accountId = business.stripe_account_id;
        via = "payments";
      }
    }

    // deno-lint-ignore no-explicit-any
    const account: any = accountId ? await stripe.accounts.retrieve(accountId) : null;
    const state = !account ? "none" : account.capabilities?.transfers === "active" ? "ready" : "incomplete";

    if (body.action === "status") return json({ state, via });

    // start
    if (via === "payments") return json({ error: "Connect Stripe from your Payments page." });
    if (!accountId) {
      const created = await stripe.accounts.create({
        type: "express",
        country: "GB",
        email: user.email,
        capabilities: { transfers: { requested: true } },
        metadata: { user_id: user.id, booksuite_partner_id: partner.id },
      }, { idempotencyKey: `partner-account-${partner.id}-${env}-${Math.floor(Date.now() / 60000)}` });
      const { error } = await admin.from("partners")
        .update({ stripe_account_id: created.id, stripe_account_env: env }).eq("id", partner.id);
      if (error) throw new Error(error.message);
      accountId = created.id;
    }

    if (state === "ready") {
      const login = await stripe.accounts.createLoginLink(accountId!);
      return json({ url: login.url });
    }
    const origin = sanitizeOrigin(body.origin || req.headers.get("origin"), "https://booksuite.online");
    const link = await stripe.accountLinks.create({
      account: accountId!,
      refresh_url: `${origin}/partners/dashboard`,
      return_url: `${origin}/partners/dashboard`,
      type: "account_onboarding",
    });
    return json({ url: link.url });
  } catch (e) {
    console.error("partner-connect error", e);
    return json({ error: "Stripe isn't available right now. Please try again later." });
  }
});
