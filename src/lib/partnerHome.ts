import { supabase } from "@/integrations/supabase/client";
import { demoActive } from "../../supabase/functions/_shared/partner-rules";

/**
 * Where to send a signed-in person who has no plan of their own: partner
 * managers to Partners, creators to their partner dashboard. Null otherwise.
 */
export async function partnerHome(userId: string): Promise<string | null> {
  try {
    const [role, partner] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", userId).eq("role", "partner_manager").maybeSingle(),
      supabase.from("partners").select("kind, status, demo_ends_at").eq("user_id", userId).maybeSingle(),
    ]);
    if (role.data) return "/admin/partners";
    const p = partner.data;
    if (!p || p.kind !== "creator" || !["pending", "accepted"].includes(p.status) || demoActive(p.demo_ends_at)) return null;
    const { data: live } = await supabase.rpc("partner_programme_live");
    return live === true ? "/partners/dashboard" : null;
  } catch {
    return null;
  }
}
