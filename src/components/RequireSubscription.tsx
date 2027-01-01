import { ReactNode, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useSubscription } from "@/hooks/useSubscription";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { supabase } from "@/integrations/supabase/client";
import { partnerHome } from "@/lib/partnerHome";

interface Props { children: ReactNode }

/** Pricing, unless they're a creator or partner manager with somewhere to go. */
function NoPlanRedirect() {
  const [to, setTo] = useState<string | null>(null);
  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const home = data.session ? await partnerHome(data.session.user.id) : null;
      setTo(home ?? "/pricing");
    });
  }, []);
  return to ? <Navigate to={to} replace /> : null;
}

export default function RequireSubscription({ children }: Props) {
  const { loading, isActive } = useSubscription();
  const adminState = useIsAdmin();

  if (loading || adminState === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-muted-foreground">
        Checking your subscription…
      </div>
    );
  }
  // Platform admins are never paywalled.
  if (!isActive && adminState !== "admin") {
    return <NoPlanRedirect />;
  }
  return <>{children}</>;
}
