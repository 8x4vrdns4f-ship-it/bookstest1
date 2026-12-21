import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import PaymentsCard from "@/components/dashboard/PaymentsCard";
import PageHeader from "@/components/app/PageHeader";
import SEO from "@/components/SEO";
import { useSubscription } from "@/hooks/useSubscription";
import { TIER_LIMITS } from "@/lib/tierLimits";
import BookingFeesThisMonth from "@/components/dashboard/BookingFeesThisMonth";

const Payments = () => {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const { tier, isTrialing } = useSubscription();
  const feeTerms = !tier || isTrialing ? TIER_LIMITS.silver : TIER_LIMITS[tier];

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) { navigate("/auth"); return; }
      setUserId(data.user.id);
    });
  }, [navigate]);

  if (!userId) return null;

  return (
    <>
      <SEO title="Payments — BookSuite" description="Connect Stripe and manage payouts." path="/payments" noIndex />
      <div className="min-w-0">
        <PageHeader
          title="Payments"
          description="Connect your Stripe account to start collecting booking deposits."
        />

        <div className="grid gap-6 lg:grid-cols-3 lg:items-start">
          <div className="min-w-0 space-y-6 lg:col-span-2">
            <PaymentsCard userId={userId} />

            <Card className="surface-card">
              <CardHeader>
                <CardTitle className="text-foreground text-lg">This month</CardTitle>
              </CardHeader>
              <CardContent>
                <BookingFeesThisMonth userId={userId} tier={tier} isTrialing={isTrialing} />
              </CardContent>
            </Card>
          </div>

          <Card className="surface-card min-w-0">
            <CardHeader>
              <CardTitle className="text-foreground text-lg">How it works</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="space-y-4">
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">1</span>
                  <p className="text-sm text-muted-foreground">Connect Stripe — takes ~3 minutes (name, bank details, ID check).</p>
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">2</span>
                  <p className="text-sm text-muted-foreground">Clients save a card when they book. The deposit you set in Settings (or the full price) is charged when you accept the booking.</p>
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">3</span>
                  <p className="text-sm text-muted-foreground">Money lands in your Stripe balance and pays out to your bank weekly, every Monday.</p>
                </li>
              </ol>
            </CardContent>
          </Card>
        </div>

        <Card className="surface-card mt-6">
          <CardHeader>
            <CardTitle className="text-foreground text-lg">Fees, payouts and refunds</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-x-8 gap-y-5 md:grid-cols-2">
              <div>
                <dt className="text-sm font-medium text-foreground">Payouts:</dt>
                <dd className="mt-1 text-sm text-muted-foreground">your earnings are paid to your bank weekly, every Monday (after Stripe's standard processing delay).</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-foreground">BookSuite's booking fee:</dt>
                <dd className="mt-1 text-sm text-muted-foreground">{feeTerms.bookingFeeCapMinor === 0 ? "none on the Platinum plan." : "30p per booking paid online through BookSuite (deposit or full payment), charged once per booking and capped at £25 per calendar month — the most you'll pay is £25 a month, plus Stripe card fees. The cap resets on the 1st of each month. Bookings with no online payment have no fee, and Platinum has no booking fees."}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-foreground">Stripe's card fee:</dt>
                <dd className="mt-1 text-sm text-muted-foreground">from 1.5% + 20p for UK cards (more for premium, EU and international cards) is deducted from each payment.</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-foreground">Refunds:</dt>
                <dd className="mt-1 text-sm text-muted-foreground">when a booking is refunded, you return what you received for it. The card fees and BookSuite's booking fee aren't returned.</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-foreground">Chargebacks:</dt>
                <dd className="mt-1 text-sm text-muted-foreground">if a client disputes a payment with their bank, the disputed amount and Stripe's dispute fee (currently £20) are your responsibility.</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-foreground">Anything you owe</dt>
                <dd className="mt-1 text-sm text-muted-foreground">is taken from your future booking payments or added to your next subscription invoice. You'll see it in the "Owed to BookSuite" box above whenever there's a balance.</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>
    </>
  );
};

export default Payments;
