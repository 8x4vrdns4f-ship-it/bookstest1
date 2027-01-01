// Public: counts one click on a referral link. Stores a daily total only, and
// always answers the same way so it reveals nothing about codes.
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { z } from "npm:zod@3.23.8";
import { normaliseCode } from "../_shared/partner-rules.ts";
import { checkRateLimitStrict, getClientIp } from "../_shared/rate-limit.ts";

// Defined here: the pinned supabase-js version has no "/cors" entry.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const Body = z.object({ code: z.string().min(1).max(20) });

async function hash(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const code = normaliseCode(parsed.data.code);
  if (!code) return json({ ok: true });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const allowed = await checkRateLimitStrict(
    { bucket: "partner_click", max: 3, windowSeconds: 3600 },
    `${code}:${await hash(getClientIp(req))}`,
    admin,
  );
  if (allowed) {
    const { error } = await admin.rpc("increment_partner_click", { _code: code });
    if (error) console.error("partner click failed", error.message);
  }
  return json({ ok: true });
});
