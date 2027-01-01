import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { captureFromSearch, currentReferral } from "@/lib/referral";
import { PARTNER_CONFIG } from "../../../supabase/functions/_shared/partner-config";

const clicked = new Set<string>();
const claimed = new Set<string>();

async function tryClaim(session: Session | null) {
  const user = session?.user;
  if (!user?.email_confirmed_at || claimed.has(user.id)) return;
  if (Date.now() - new Date(user.created_at).getTime() > PARTNER_CONFIG.newAccountDays * 24 * 60 * 60 * 1000) return;
  const referral = currentReferral();
  if (!referral && !user.user_metadata?.referral_code) return;
  claimed.add(user.id);
  const { data, error } = await supabase.functions.invoke("partner-claim", {
    body: referral ? { code: referral.code, clickedAt: referral.at, source: referral.source } : {},
  });
  if (error || data?.reason === "try_later") claimed.delete(user.id);
}

/** Notices ?ref= on any page and claims the referral after sign-in. Renders nothing. */
export default function ReferralTracker() {
  const { search } = useLocation();

  useEffect(() => {
    const found = captureFromSearch(search);
    if (!found || clicked.has(found.referral.code)) return;
    clicked.add(found.referral.code);
    // The server ignores clicks while the programme is off.
    if (!found.counted) supabase.functions.invoke("partner-click", { body: { code: found.referral.code } });
  }, [search]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => tryClaim(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      // Deferred: calling the backend inside this callback can deadlock.
      setTimeout(() => tryClaim(session), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return null;
}
