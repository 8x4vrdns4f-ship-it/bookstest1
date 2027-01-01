import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import SectionCard from "@/components/app/SectionCard";
import StatCard from "@/components/app/StatCard";
import { callPartner } from "@/lib/partnerApi";
import { longDate, monthName, poundsExact } from "@/lib/partnerMoneyFormat";
import { PARTNER_CONFIG } from "../../../supabase/functions/_shared/partner-config";
import { nextPayoutDate } from "../../../supabase/functions/_shared/partner-rules";

const PAYOUT_LABEL: Record<string, string> = { paid: "Paid", processing: "On its way", failed: "Not sent" };

function StripeStatus({ userId }: { userId: string }) {
  const [leaving, setLeaving] = useState(false);
  const status = useQuery({
    queryKey: ["partner-stripe", userId],
    retry: false,
    queryFn: () => callPartner<{ state: "none" | "incomplete" | "ready"; via: "partner" | "payments" }>("partner-connect", { action: "status" }),
  });
  const start = useMutation({
    mutationFn: () => callPartner<{ url: string }>("partner-connect", { action: "start", origin: window.location.origin }),
    onSuccess: ({ url }) => { setLeaving(true); window.location.assign(url); },
    onError: (e: Error) => toast.error(e.message),
  });
  const s = status.data;

  return (
    <SectionCard title="Connect Stripe" description="Payouts are sent to your Stripe account.">
      {status.isLoading && <p className="text-sm text-muted-foreground">Checking…</p>}
      {status.isError && <p role="alert" className="text-sm text-destructive">Couldn't check your Stripe connection.</p>}
      {s && (
        <div className="flex flex-col items-start gap-3">
          <Badge variant="outline">{s.state === "ready" ? "Connected" : s.state === "incomplete" ? "Setup not finished" : "Not connected"}</Badge>
          {s.via === "payments" ? (
            s.state !== "ready" && (
              <Button asChild className="min-h-11"><Link to="/payments">{s.state === "none" ? "Connect on the Payments page" : "Finish on the Payments page"}</Link></Button>
            )
          ) : (
            <Button className="min-h-11" variant={s.state === "ready" ? "outline" : "default"} disabled={start.isPending || leaving} onClick={() => start.mutate()}>
              {s.state === "ready" ? "Open Stripe" : s.state === "incomplete" ? "Finish Stripe setup" : "Connect Stripe"}
            </Button>
          )}
        </div>
      )}
    </SectionCard>
  );
}

export default function PartnerEarnings({ userId }: { userId: string }) {
  const money = useQuery({
    queryKey: ["partner-money", userId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("partner_money");
      if (error) throw error;
      return data?.[0] ?? { earned: 0, pending: 0, cleared: 0, paid: 0, paying_businesses: 0 };
    },
  });
  const history = useQuery({
    queryKey: ["partner-payouts", userId],
    queryFn: async () => {
      // The policy limits this to your own payouts; admins also match by partner.
      const own = await supabase.from("partners").select("id").eq("user_id", userId).maybeSingle();
      if (own.error) throw own.error;
      if (!own.data) return [];
      const { data, error } = await supabase.from("partner_payouts")
        .select("id, period, amount_minor, status, paid_at")
        .eq("partner_id", own.data.id).order("period", { ascending: false }).limit(60);
      if (error) throw error;
      return data;
    },
  });
  const m = money.data;
  const amount = (value: number | undefined) => (value === undefined ? "—" : poundsExact(Number(value)));

  return (
    <div className="space-y-6">
      <div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Earned" value={amount(m?.earned)} />
          <StatCard label="Pending" value={amount(m?.pending)} />
          <StatCard label="Cleared" value={amount(m?.cleared)} />
          <StatCard label="Paid" value={amount(m?.paid)} />
        </div>
        {money.isError && <p role="alert" className="mt-2 text-sm text-destructive">Couldn't load your earnings.</p>}
        <p className="mt-2 text-sm text-muted-foreground">
          {m && `${Number(m.paying_businesses)} paying ${Number(m.paying_businesses) === 1 ? "business" : "businesses"}. `}
          Next payout date: {longDate(nextPayoutDate(new Date()))}. Cleared money under {poundsExact(PARTNER_CONFIG.minPayoutMinor)} carries over.
        </p>
      </div>

      <StripeStatus userId={userId} />

      <SectionCard title="Payout history">
        {history.isError && <p role="alert" className="text-sm text-destructive">Couldn't load your payouts.</p>}
        {history.data?.length === 0 && <p className="text-sm text-muted-foreground">No payouts yet.</p>}
        <ul className="divide-y divide-border">
          {history.data?.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-3 text-sm">
              <span>
                {monthName(p.period)} · <span className="font-semibold">{poundsExact(p.amount_minor)}</span>
                {p.status === "failed" && <span className="block text-muted-foreground">We'll try again next month.</span>}
              </span>
              <Badge variant="outline" className="shrink-0">{PAYOUT_LABEL[p.status] ?? p.status}</Badge>
            </li>
          ))}
        </ul>
      </SectionCard>
    </div>
  );
}
