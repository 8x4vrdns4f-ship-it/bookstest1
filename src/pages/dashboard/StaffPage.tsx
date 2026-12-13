import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarClock } from "lucide-react";
import { useDashboardContext } from "@/hooks/useDashboardContext";
import StaffList from "@/components/dashboard/StaffList";
import TimeOffRequestsCard from "@/components/dashboard/TimeOffRequestsCard";
import AddEmployeeDialog from "@/components/dashboard/AddEmployeeDialog";
import PageHeader from "@/components/app/PageHeader";
import SEO from "@/components/SEO";
import { Button } from "@/components/ui/button";

export default function StaffPage() {
  const ctx = useDashboardContext();
  const [pendingTimeOff, setPendingTimeOff] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  if (!ctx) return null;

  return (
    <>
      <SEO title="Staff — BookSuite" description="Manage your team." path="/dashboard/staff" noIndex />
      <PageHeader
        title="Staff"
        description="Your team, availability and time off in one place."
        actions={
          <>
            {ctx.isOwner && (
              <AddEmployeeDialog
                userId={ctx.user.id}
                triggerLabel="Add team member"
                onEmployeeAdded={() => setRefreshKey((key) => key + 1)}
              />
            )}
            <Button asChild variant="outline" className="gap-2">
              <Link to="/dashboard/shifts"><CalendarClock size={16} /> Edit shifts</Link>
            </Button>
          </>
        }
      />
      <StaffList
        userId={ctx.businessUserId}
        canAdd={ctx.isOwner}
        refreshKey={refreshKey}
        pendingTimeOff={pendingTimeOff}
        onPendingTimeOffClick={() => document.getElementById("time-off-requests")?.scrollIntoView({ behavior: "smooth", block: "start" })}
        timeOffRequests={
          <TimeOffRequestsCard
            userId={ctx.businessUserId}
            onPendingCountChange={setPendingTimeOff}
          />
        }
      />
    </>
  );
}
