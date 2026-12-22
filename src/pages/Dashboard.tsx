import { Link, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CalendarDays, Users, Clock, Code2, Plus, ArrowUpRight, Inbox } from "lucide-react";
import StatCard from "@/components/app/StatCard";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSubscription } from "@/hooks/useSubscription";
import { TIER_LIMITS } from "@/lib/tierLimits";
import { useDashboardContext } from "@/hooks/useDashboardContext";

import AddEmployeeDialog from "@/components/dashboard/AddEmployeeDialog";
import EmbedWidgetDialog from "@/components/dashboard/EmbedWidgetDialog";
import PaymentsCard from "@/components/dashboard/PaymentsCard";
import BookingsList from "@/components/dashboard/BookingsList";
import BookingRequestsCard from "@/components/dashboard/BookingRequestsCard";
import DashboardCharts from "@/components/dashboard/DashboardCharts";
import UsageBanner from "@/components/dashboard/UsageBanner";
import SubscriptionWidget from "@/components/dashboard/SubscriptionWidget";
import LockedFeature from "@/components/LockedFeature";
import JoinRequestsCard from "@/components/dashboard/JoinRequestsCard";
import GiftCodesCard from "@/components/dashboard/GiftCodesCard";
import OnboardingChecklist from "@/components/dashboard/OnboardingChecklist";
import BookingLinkCard from "@/components/dashboard/BookingLinkCard";
import ShareKitCard from "@/components/dashboard/ShareKitCard";
import { StatsSkeleton } from "@/components/app/ListSkeleton";

import ReceptionistView from "@/components/dashboard/ReceptionistView";
import PageHeader from "@/components/app/PageHeader";
import SEO from "@/components/SEO";

type StatCard = {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  hint?: string;
  to: string;
};

export default function Dashboard() {
  const ctx = useDashboardContext();
  const navigate = useNavigate();
  const { tier } = useSubscription();
  const canSeeAdvanced = tier ? TIER_LIMITS[tier].advancedAnalytics : false;
  const [stats, setStats] = useState({ todayBookings: 0, totalClients: 0, upcoming: 0, pending: 0 });
  const [statsLoading, setStatsLoading] = useState(true);
  const [hasAnyActivity, setHasAnyActivity] = useState(true);

  useEffect(() => {
    if (!ctx) return;
    const today = new Date().toISOString().split("T")[0];
    setStatsLoading(true);
    Promise.all([
      supabase.from("bookings").select("id", { count: "exact", head: true }).eq("booking_date", today),
      supabase.from("clients").select("id", { count: "exact", head: true }),
      supabase.from("bookings").select("id", { count: "exact", head: true }).gte("booking_date", today).in("status", ["pending", "confirmed"]),
      supabase.from("bookings").select("id", { count: "exact", head: true }),
      supabase.from("pending_bookings").select("id", { count: "exact", head: true }).eq("user_id", businessUserId).in("status", ["awaiting_owner", "charging", "charge_failed"]),
    ]).then(([t, c, u, all, pend]) => {
      setStats({
        todayBookings: t.count || 0,
        totalClients: c.count || 0,
        upcoming: u.count || 0,
        pending: pend.count || 0,
      });
      setHasAnyActivity((all.count || 0) > 0 || (c.count || 0) > 0);
      setStatsLoading(false);
    });
  }, [ctx]);


  if (!ctx) return null;

  const { user, businessUserId, displayName, role, isOwner } = ctx;
  const isReceptionist = role.name === "receptionist";

  const statCards: StatCard[] = [
    { label: "Bookings today", value: String(stats.todayBookings), icon: CalendarDays, hint: "Confirmed & pending", to: "/dashboard/bookings" },
    { label: "Upcoming", value: String(stats.upcoming), icon: Clock, hint: "From today onwards", to: "/dashboard/bookings" },
    { label: "Total clients", value: String(stats.totalClients), icon: Users, hint: "Lifetime", to: "/dashboard/clients" },
    { label: "Requests waiting", value: String(stats.pending), icon: Inbox, hint: "Booking requests", to: "/dashboard/bookings" },
  ];

  return (
    <>
      <SEO
        title="Dashboard — BookSuite"
        description="Your BookSuite dashboard: today's bookings, upcoming appointments, clients, and staff at a glance."
        path="/dashboard"
        noIndex
      />

      <PageHeader
        title={`Welcome back, ${displayName.split(" ")[0] || "there"}`}
        description={isOwner ? "Here's what's happening with your business today." : `Signed in as ${role.name}.`}
        actions={
          isOwner ? (
            <>
              <EmbedWidgetDialog
                userId={user.id}
                trigger={
                  <Button variant="outline" className="gap-2">
                    <Code2 className="h-4 w-4" /> Embed widget
                  </Button>
                }
              />
              <Button
                className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90 shadow-[var(--shadow-glow)]"
                onClick={() => navigate("/dashboard/bookings")}
              >
                <Plus className="h-4 w-4" /> New booking
              </Button>
            </>
          ) : null
        }
      />

      {isReceptionist ? (
        <ReceptionistView businessUserId={businessUserId} />
      ) : (
        <div className="space-y-6 md:space-y-8">
          {/* Needs you: hidden by CSS while none of its cards render anything */}
          <section
            aria-label="Needs you"
            className="space-y-3 [&:not(:has([data-needs]>*))]:hidden"
          >
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Needs you</h2>
            <div data-needs className="space-y-4 [&>*]:!mb-0">
              <BookingRequestsCard userId={businessUserId} hideWhenEmpty />
              {role.canApprove && <JoinRequestsCard businessUserId={businessUserId} hideWhenEmpty />}
              {isOwner && <OnboardingChecklist userId={user.id} />}
            </div>
          </section>

          {/* Stats */}
          {statsLoading ? (
            <StatsSkeleton count={4} className="grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5" />
          ) : hasAnyActivity ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5">
              {statCards.map((stat) => (
                <StatCard
                  key={stat.label}
                  label={stat.label}
                  value={stat.value}
                  hint={stat.hint}
                  icon={<stat.icon className="h-[18px] w-[18px]" />}
                  onClick={() => navigate(stat.to)}
                  className="p-4 md:p-5"
                />
              ))}
            </div>
          ) : null}

          <div className="grid gap-6 md:gap-8 lg:grid-cols-3 lg:grid-rows-[auto_1fr] items-start">
            {/* Upcoming bookings */}
            <Card className={`surface-card min-w-0 ${isOwner ? "lg:col-span-2" : "lg:col-span-3"}`}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                <CardTitle className="text-base font-semibold">Upcoming bookings</CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate("/dashboard/bookings")}
                  className="text-primary hover:text-primary hover:bg-primary/10 gap-1"
                >
                  View all <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </CardHeader>
              <CardContent className="pt-0">
                <BookingsList userId={businessUserId} compact />
              </CardContent>
            </Card>

            {/* Side column (owner only): money, plan, sharing, team */}
            {isOwner && (
              <div className="min-w-0 space-y-6 lg:col-start-3 lg:row-start-1 lg:row-span-2 [&>*]:!mb-0 [&>div>div.justify-between]:flex-wrap">
                <PaymentsCard userId={user.id} />
                <SubscriptionWidget />
                <UsageBanner userId={businessUserId} />
                {/* Zero state: no bookings and no clients at all */}
                {!statsLoading && !hasAnyActivity && <BookingLinkCard userId={user.id} />}
                <ShareKitCard userId={user.id} />
                {tier && TIER_LIMITS[tier].giftCodes && <GiftCodesCard />}
                <Card className="surface-card">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base font-semibold">Your team</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0 space-y-3">
                    <p className="text-sm text-muted-foreground">Add people so bookings can be assigned to them.</p>
                    <div className="flex flex-wrap items-center gap-3">
                      <AddEmployeeDialog userId={user.id} triggerLabel="Add team member" />
                      <Link
                        to="/dashboard/staff"
                        className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                      >
                        Manage staff <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Charts */}
            {hasAnyActivity && (
              <div className={`min-w-0 ${isOwner ? "lg:col-span-2" : "lg:col-span-3"}`}>
                {canSeeAdvanced ? (
                  <DashboardCharts userId={businessUserId} />
                ) : (
                  <div className="relative min-h-[260px]">
                    <LockedFeature
                      requiredTier="gold"
                      title="Advanced Analytics"
                      description="Charts, trends and revenue insights are available on Gold and Platinum."
                    >
                      <DashboardCharts userId={businessUserId} />
                    </LockedFeature>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
