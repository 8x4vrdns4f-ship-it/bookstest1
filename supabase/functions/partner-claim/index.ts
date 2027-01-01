// Signed in: claims the referral for a new business account, once. Every
// eligibility rule is checked here; the browser only says which code it saw.
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { z } from "npm:zod@3.23.8";
import { claimProblem, normaliseCode, pickReferral, type ReferralCandidate } from "../_shared/partner-rules.ts";
import { hasEarlierSubscription } from "../_shared/subscription-history.ts";
import { createStripeClient, resolveEnv } from "../_shared/stripe.ts";
import { checkRateLimit } from "../_shared/rate-limit.ts";

// Defined here: the pinned supabase-js version has no "/cors" entry.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const Body = z.object({
  code: z.string().max(20).optional(),
  clickedAt: z.number().int().positive().optional(),
  source: z.enum(["link", "code"]).optional(),
});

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

    const parsed = Body.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);

    const createdAt = new Date(user.created_at).getTime();
    const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    const candidates: ReferralCandidate[] = [];
    const fromBrowser = normaliseCode(parsed.data.code);
    if (fromBrowser && parsed.data.clickedAt) {
      candidates.push({ code: fromBrowser, at: parsed.data.clickedAt, source: parsed.data.source ?? "link" });
    }
    const fromSignup = normaliseCode(meta.referral_code);
    if (fromSignup) {
      candidates.push({
        code: fromSignup,
        // It was on the sign-up form, so never later than the account (a fast
        // device clock must not lose the referral).
        at: Math.min(Number(meta.referral_at) || createdAt, createdAt),
        source: meta.referral_source === "link" ? "link" : "code",
      });
    }
    const referral = pickReferral(candidates, createdAt);
    if (!referral) return json({ claimed: false, reason: "no_code" });

    if (!await checkRateLimit({ bucket: "partner_claim", max: 10, windowSeconds: 3600 }, user.id, admin)) {
      return json({ claimed: false, reason: "try_later" });
    }

    const emailPattern = user.email.replace(/[\\%_]/g, "\\$&");
    const [live, existing, business, seat, invite, partner] = await Promise.all([
      admin.rpc("partner_programme_live"),
      admin.from("partner_referrals").select("id").eq("referred_user_id", user.id).maybeSingle(),
      admin.from("business_settings").select("user_id").eq("user_id", user.id).maybeSingle(),
      admin.from("employees").select("id").eq("auth_user_id", user.id).neq("user_id", user.id).limit(1),
      admin.from("employees").select("id").ilike("email", emailPattern).neq("user_id", user.id).limit(1),
      admin.from("partners").select("id, user_id, status").eq("code", referral.code).maybeSingle(),
    ]);
    const failed = [live, existing, business, seat, invite, partner].find((r) => r.error);
    if (failed) throw new Error(failed.error!.message);

    let partnerEmail = "";
    if (partner.data) {
      const { data } = await admin.auth.admin.getUserById(partner.data.user_id);
      partnerEmail = data.user?.email ?? "";
    }

    const input = {
      live: live.data === true,
      alreadyReferred: !!existing.data,
      accountCreatedAt: createdAt,
      now: Date.now(),
      isStaff: meta.role === "employee" || !!seat.data?.length || !!invite.data?.length,
      isBusiness: !!business.data,
      userId: user.id,
      userEmail: user.email,
      partner: partner.data ? { userId: partner.data.user_id, email: partnerEmail, status: partner.data.status } : null,
    };
    // Cheap checks first; Stripe is only asked when everything else passes.
    let problem = claimProblem({ ...input, hasEarlierSubscription: false });
    if (!problem) {
      const stripe = createStripeClient(resolveEnv(undefined));
      const had = await hasEarlierSubscription(admin, stripe, { userId: user.id, email: user.email });
      problem = claimProblem({ ...input, hasEarlierSubscription: had });
    }
    if (problem) return json({ claimed: false, reason: problem });

    const { error } = await admin.from("partner_referrals").insert({
      partner_id: partner.data!.id, referred_user_id: user.id, source: referral.source,
    });
    if (error && error.code !== "23505") throw new Error(error.message);
    return json({ claimed: !error });
  } catch (e) {
    console.error("partner-claim error", e);
    return json({ error: "Something went wrong" }, 500);
  }
});
