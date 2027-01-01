// Admin and partner-manager actions. The role is checked here for every action;
// managers can only decide applications and review videos.
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { z } from "npm:zod@3.23.8";
import { PARTNER_CONFIG } from "../_shared/partner-config.ts";
import { canDoAction, normaliseEmail } from "../_shared/partner-rules.ts";
import { sendTemplateEmail } from "../_shared/transactional-email-templates/send-email.ts";

// Defined here: the pinned supabase-js version has no "/cors" entry.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("decide"), partnerId: z.string().uuid(), accept: z.boolean() }),
  z.object({
    action: z.literal("review_video"), videoId: z.string().uuid(),
    status: z.enum(["approved", "changes"]), note: z.string().trim().max(500).optional(),
  }),
  z.object({ action: z.literal("set_live"), live: z.boolean() }),
  z.object({ action: z.literal("list_managers") }),
  z.object({ action: z.literal("add_manager"), email: z.string().trim().email().max(255) }),
  z.object({ action: z.literal("remove_manager"), userId: z.string().uuid() }),
]);

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Unauthorized" }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: userData } = await caller.auth.getUser(authHeader.replace("Bearer ", ""));
    const user = userData.user;
    if (!user) return json({ error: "Unauthorized" }, 401);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid request" }, 400);
    const body = parsed.data;

    // Checked with the caller's own session, before any privileged client.
    const [adminRole, managerRole] = await Promise.all([
      caller.rpc("has_role", { _user_id: user.id, _role: "admin" }),
      caller.rpc("has_role", { _user_id: user.id, _role: "partner_manager" }),
    ]);
    if (adminRole.error || managerRole.error) throw new Error("Role check failed");
    if (!canDoAction(body.action, { isAdmin: adminRole.data === true, isManager: managerRole.data === true })) {
      return json({ error: "Forbidden" }, 403);
    }

    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    if (body.action === "set_live") {
      const { error } = await admin.from("partner_settings")
        .update({ live: body.live, updated_by: user.id, updated_at: new Date().toISOString() }).eq("id", true);
      if (error) throw new Error(error.message);
      return json({ ok: true });
    }

    if (body.action === "list_managers") {
      const { data, error } = await admin.rpc("list_partner_managers");
      if (error) throw new Error(error.message);
      return json({ managers: data ?? [] });
    }

    if (body.action === "add_manager") {
      const { data: userId, error } = await admin.rpc("find_user_id_by_email", { _email: body.email });
      if (error) throw new Error(error.message);
      if (!userId) return json({ error: "No BookSuite login uses that email." });
      const { error: roleError } = await admin.from("user_roles")
        .upsert({ user_id: userId, role: "partner_manager" }, { onConflict: "user_id,role", ignoreDuplicates: true });
      if (roleError) throw new Error(roleError.message);
      return json({ ok: true });
    }

    if (body.action === "remove_manager") {
      const { error } = await admin.from("user_roles").delete().eq("user_id", body.userId).eq("role", "partner_manager");
      if (error) throw new Error(error.message);
      return json({ ok: true });
    }

    if (body.action === "review_video") {
      if (body.status === "changes" && !body.note) return json({ error: "Add a note saying what to change." });
      const { error } = await admin.from("partner_videos").update({
        status: body.status, admin_note: body.note || null,
        reviewed_at: new Date().toISOString(), reviewed_by: user.id,
      }).eq("id", body.videoId);
      if (error) throw new Error(error.message);
      return json({ ok: true });
    }

    // decide
    const { data: partner, error: partnerError } = await admin
      .from("partners").select("id, user_id, code").eq("id", body.partnerId).maybeSingle();
    if (partnerError) throw new Error(partnerError.message);
    if (!partner) return json({ error: "Application not found" });
    const { data: applicant } = await admin.auth.admin.getUserById(partner.user_id);
    const email = applicant.user?.email;
    if (!email) return json({ error: "This applicant's account no longer exists." });

    const { data: demoEnd, error } = await admin.rpc("decide_partner_application", {
      _partner_id: partner.id,
      _accept: body.accept,
      _decided_by: user.id,
      _email_hash: await sha256(normaliseEmail(email)),
      _demo_days: PARTNER_CONFIG.demoDays,
    });
    if (error) {
      if (error.message.includes("NOT_PENDING")) return json({ error: "This application was already decided." });
      throw new Error(error.message);
    }

    let emailSent = false;
    try {
      const result = await sendTemplateEmail(body.accept ? "partner-accepted" : "partner-declined", email, {
        templateData: {
          name: applicant.user?.user_metadata?.display_name,
          ...(body.accept ? { code: partner.code, demoDays: demoEnd ? PARTNER_CONFIG.demoDays : 0 } : {}),
        },
        idempotencyKey: `partner-${body.accept ? "accepted" : "declined"}-${partner.id}`,
      });
      emailSent = result.sent;
    } catch (e) {
      console.error("partner decision email failed", e instanceof Error ? e.message : String(e));
    }
    return json({ ok: true, emailSent, demoGranted: !!demoEnd });
  } catch (e) {
    console.error("partner-admin error", e);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});
