import { useEffect, useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { currentReferral, pendingReferral, referralConsent, referralVersion, subscribeReferral } from "@/lib/referral";

/** Is the partner programme switched on? */
export function usePartnerLive(enabled = true) {
  return useQuery({
    queryKey: ["partner-live"],
    enabled,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("partner_programme_live");
      if (error) throw error;
      return data === true;
    },
  });
}

export type PartnerRoles = { loading: boolean; userId: string | null; isAdmin: boolean; isManager: boolean };

/** Roles read from the database (never from browser storage). */
export function usePartnerRoles(): PartnerRoles {
  const [state, setState] = useState<PartnerRoles>({ loading: true, userId: null, isAdmin: false, isManager: false });
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const userId = session?.user.id ?? null;
      let roles: string[] = [];
      if (userId) {
        const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId);
        roles = (data ?? []).map((r) => r.role);
      }
      if (!cancelled) {
        setState({ loading: false, userId, isAdmin: roles.includes("admin"), isManager: roles.includes("partner_manager") });
      }
    };
    load();
    const { data: sub } = supabase.auth.onAuthStateChange(() => { setTimeout(load, 0); });
    return () => { cancelled = true; sub.subscription.unsubscribe(); };
  }, []);
  return state;
}

/** Partner screens show when the switch is on, or to an admin previewing. */
export function usePartnerVisible() {
  const live = usePartnerLive();
  const roles = usePartnerRoles();
  return {
    loading: live.isLoading || roles.loading,
    visible: live.data === true || roles.isAdmin,
    isManager: roles.isManager,
  };
}

export function useReferral() {
  useSyncExternalStore(subscribeReferral, referralVersion);
  return { pending: pendingReferral(), current: currentReferral(), consent: referralConsent() };
}
