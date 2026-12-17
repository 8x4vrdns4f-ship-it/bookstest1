import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDashboardContext } from "@/hooks/useDashboardContext";
import BookingsList from "@/components/dashboard/BookingsList";
import BookingRequestsCard from "@/components/dashboard/BookingRequestsCard";
import WaitlistCard from "@/components/dashboard/WaitlistCard";
import PageHeader from "@/components/app/PageHeader";
import SEO from "@/components/SEO";
import { useSubscription } from "@/hooks/useSubscription";
import { TIER_LIMITS } from "@/lib/tierLimits";

export default function BookingsPage() {
  const ctx = useDashboardContext();
  const { tier } = useSubscription();
  const [addOpen, setAddOpen] = useState(false);
  const canWaitlist = tier ? TIER_LIMITS[tier].waitlist : false;
  if (!ctx) return null;
  return (
    <>
      <SEO title="Bookings — BookSuite" description="Manage every booking in one place." path="/dashboard/bookings" noIndex />
      <PageHeader title="Bookings" description="Every appointment, past and upcoming."
        actions={
          <Button variant="premium" className="gap-1.5" onClick={() => setAddOpen(true)}>
            <Plus size={16} /> Add booking
          </Button>
        }
      />
      <div className="space-y-4">
        <BookingRequestsCard userId={ctx.businessUserId} />
        {canWaitlist && <WaitlistCard userId={ctx.businessUserId} />}
        <BookingsList userId={ctx.businessUserId} addOpen={addOpen} onAddOpenChange={setAddOpen} />
      </div>
    </>
  );
}

