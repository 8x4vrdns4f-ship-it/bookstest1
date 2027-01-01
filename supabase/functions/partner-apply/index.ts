// Signed in: creator application, a business's own link, and video submissions.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.57.2";
import { z } from "npm:zod@3.23.8";
import { cleanHandle, codeFromBytes, detectPlatform } from "../_shared/partner-rules.ts";
import { notifyAdmin } from "../_shared/notify-admin.ts";
import { checkRateLimit } from "../_shared/rate-limit.ts";

// Defined here: the pinned supabase-js version has no "/cors" entry.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// Expected refusals answer 200 with an error message the screen can show.
const refuse = (error: string) => json({ error });

const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("apply"),
    tiktok: z.string().max(200).optional(),
    instagram: z.string().max(200).optional(),
    youtube: z.string().max(200).optional(),
    followers: z.number().int().min(0).max(1_000_000_000),
    niche: z.string().trim().min(1).max(80),
    note: z.string().trim().max(500).optional(),
    ukBased: z.literal(true),
  }),
  z.object({ action: z.literal("my_link") }),
  z.object({ action: z.literal("submit_video"), url: z.string().trim().min(1).max(500) }),
]);

/** A trial, paid or gift plan (the demo does not count). */
async function hasPlan(admin: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await admin.from("subscriptions")
    .select("current_period_end").eq("user_id", userId).eq("subscribed", true).maybeSingle();
  if (error) throw new Error(error.message);
  return !!data && (!data.current_period_end || new Date(data.current_period_end) > new Date());
}

async function createPartner(admin: SupabaseClient, fields: Record<string, unknown>) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = codeFromBytes(crypto.getRandomValues(new Uint8Array(7)));
    const { data, error } = await admin.from("partners").insert({ ...fields, code }).select("*").single();
    if (!error) return data;
    if (error.code !== "23505") throw new Error(error.message);
    const { data: mine } = await admin.from("partners").select("*").eq("user_id", fields.user_id as string).maybeSingle();
    if (mine) return mine;
  }
  throw new Error("Could not create a code");
}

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
    if (!parsed.success) return json({ error: "Please check the form and try again." }, 400);
    const body = parsed.data;

    const [live, isAdmin] = await Promise.all([
      admin.rpc("partner_programme_live"),
      admin.rpc("has_role", { _user_id: user.id, _role: "admin" }),
    ]);
    if (live.error || isAdmin.error) throw new Error("Lookup failed");
    // While the programme is off, only an admin can preview it.
    if (live.data !== true && isAdmin.data !== true) return json({ error: "Not available" }, 404);

    const { data: partner, error: partnerError } = await admin
      .from("partners").select("*").eq("user_id", user.id).maybeSingle();
    if (partnerError) throw new Error(partnerError.message);
    const name = String(user.user_metadata?.display_name || user.email);

    if (body.action === "my_link") {
      if (partner) {
        // A creator applicant who became a paying business gets its link automatically.
        if (partner.kind === "creator" && ["pending", "declined"].includes(partner.status) && await hasPlan(admin, user.id)) {
          const { data, error } = await admin.from("partners")
            .update({ kind: "business", status: "accepted" }).eq("id", partner.id).select("*").single();
          if (error) throw new Error(error.message);
          return json({ partner: data });
        }
        return json({ partner });
      }
      if (isAdmin.data !== true && !await hasPlan(admin, user.id)) {
        return refuse("Your referral link appears once your business has a plan.");
      }
      return json({ partner: await createPartner(admin, { user_id: user.id, kind: "business", status: "accepted" }) });
    }

    if (body.action === "apply") {
      if (partner) return refuse("You've already applied or have a link.");
      if (await hasPlan(admin, user.id)) return refuse("Your business already has a link. Open Refer & earn in your dashboard.");
      const handles = {
        tiktok: cleanHandle(body.tiktok),
        instagram: cleanHandle(body.instagram),
        youtube: cleanHandle(body.youtube),
      };
      if (Object.values(handles).includes(undefined)) return refuse("One of those handles doesn't look right.");
      if (!handles.tiktok && !handles.instagram && !handles.youtube) return refuse("Add at least one social handle.");
      const created = await createPartner(admin, {
        user_id: user.id, kind: "creator", status: "pending", ...handles,
        follower_count: body.followers, niche: body.niche, note: body.note || null,
        applied_at: new Date().toISOString(),
      });
      await notifyAdmin(admin, {
        eventTitle: "New partner application",
        rows: [
          { label: "Name", value: name },
          { label: "Account", value: user.email },
          { label: "Followers", value: String(body.followers) },
          { label: "Niche", value: body.niche },
        ],
        idempotencyKey: `partner-application-${created.id}`,
      });
      return json({ partner: created });
    }

    // submit_video
    if (!partner || partner.status !== "accepted") return refuse("Your partner account isn't active.");
    const platform = detectPlatform(body.url);
    if (!platform) return refuse("Paste a full TikTok, Instagram or YouTube link starting with https://");
    if (!await checkRateLimit({ bucket: "partner_video", max: 10, windowSeconds: 86400 }, partner.id, admin)) {
      return refuse("That's a lot of videos for one day. Please try again tomorrow.");
    }
    const { data: video, error } = await admin.from("partner_videos")
      .insert({ partner_id: partner.id, user_id: user.id, url: body.url, platform })
      .select("id").single();
    if (error) throw new Error(error.message);
    await notifyAdmin(admin, {
      eventTitle: "New video to review",
      rows: [
        { label: "Partner", value: `${name} (${partner.code})` },
        { label: "Platform", value: platform },
        { label: "Link", value: body.url },
      ],
      idempotencyKey: `partner-video-${video.id}`,
    });
    return json({ ok: true });
  } catch (e) {
    console.error("partner-apply error", e);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});
