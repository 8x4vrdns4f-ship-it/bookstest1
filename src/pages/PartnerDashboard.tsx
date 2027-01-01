import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import BrandLogo from "@/components/BrandLogo";
import SEO from "@/components/SEO";
import PageHeader from "@/components/app/PageHeader";
import SectionCard from "@/components/app/SectionCard";
import PartnerPanel from "@/components/partner/PartnerPanel";
import { Button } from "@/components/ui/button";
import { demoActive } from "../../supabase/functions/_shared/partner-rules";

const loading = <div className="min-h-screen grid place-items-center text-muted-foreground">Loading…</div>;

export default function PartnerDashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
  }, []);

  const partner = useQuery({
    queryKey: ["partner-own", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("partners")
        .select("kind, status, code, demo_ends_at").eq("user_id", user!.id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  if (user === undefined) return loading;
  if (user === null) return <Navigate to="/auth?next=/partners/dashboard" replace />;
  if (!user.email_confirmed_at) return <Navigate to="/verify-email" replace />;
  if (partner.isLoading) return loading;
  if (partner.isSuccess && !partner.data) return <Navigate to="/partners" replace />;
  if (partner.data?.kind === "business") return <Navigate to="/dashboard/refer" replace />;

  const p = partner.data;
  const demo = demoActive(p?.demo_ends_at);
  const signOut = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SEO title="Partner dashboard — BookSuite" description="Your BookSuite partner dashboard." path="/partners/dashboard" noIndex />
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4">
          <BrandLogo size="sm" />
          <div className="flex gap-2">
            {demo && <Button asChild size="sm" variant="outline" className="min-h-11"><Link to="/dashboard">Open BookSuite</Link></Button>}
            <Button size="sm" variant="ghost" className="min-h-11" onClick={signOut}>Sign out</Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        <PageHeader title="Partner dashboard" />
        {partner.isError && <p role="alert" className="text-destructive">Couldn't load your dashboard. Please refresh.</p>}
        {p?.status === "pending" && (
          <SectionCard title="Waiting for review"><p className="text-sm text-muted-foreground">We have your application and will email you.</p></SectionCard>
        )}
        {p && (p.status === "declined" || p.status === "closed") && (
          <SectionCard title="Not active"><p className="text-sm text-muted-foreground">Your application wasn't taken forward.</p></SectionCard>
        )}
        {p?.status === "accepted" && (
          <>
            {p.demo_ends_at && (
              <SectionCard title={demo ? "Your free Platinum demo" : "Your free demo has ended"}>
                <p className="text-sm text-muted-foreground">
                  {demo
                    ? `It ends by itself on ${new Date(p.demo_ends_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}. No card needed.`
                    : "Your link keeps working. You can choose a plan any time."}
                </p>
                {!demo && <Button asChild variant="outline" className="mt-3 min-h-11"><Link to="/pricing">View plans</Link></Button>}
              </SectionCard>
            )}
            <PartnerPanel code={p.code} userId={user.id} />
          </>
        )}
      </main>
    </div>
  );
}
