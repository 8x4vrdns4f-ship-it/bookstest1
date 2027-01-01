import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import SectionCard from "@/components/app/SectionCard";
import StatCard from "@/components/app/StatCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { longDate, monthName, poundsExact } from "@/lib/partnerMoneyFormat";

const PAGE = 50;
const STATUS: Record<string, string> = {
  pending: "Pending", cleared: "Cleared", paid: "Paid", reversed: "Reversed", processing: "Processing", failed: "Failed",
};

/** Commissions and payouts. Full admins only: the database refuses anyone else. */
export default function PartnerMoneyTab({ page, onPage }: { page: number; onPage: (p: number) => void }) {
  const totals = useQuery({
    queryKey: ["admin-partners", "money-totals"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("partner_admin_money_totals");
      if (error) throw error;
      return data[0];
    },
  });
  const commissions = useQuery({
    queryKey: ["admin-partners", "commissions", page],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("partner_admin_commissions", { _limit: PAGE, _offset: page * PAGE });
      if (error) throw error;
      return data;
    },
  });
  const payouts = useQuery({
    queryKey: ["admin-partners", "payouts", page],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("partner_admin_payouts", { _limit: PAGE, _offset: page * PAGE });
      if (error) throw error;
      return data;
    },
  });
  const t = totals.data;
  const amount = (v: number | undefined) => (v === undefined ? "—" : poundsExact(Number(v)));
  const total = Math.max(Number(commissions.data?.[0]?.total_count ?? 0), Number(payouts.data?.[0]?.total_count ?? 0));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Pending" value={amount(t?.pending)} />
        <StatCard label="Cleared, unpaid" value={amount(t?.cleared)} />
        <StatCard label="Paid" value={amount(t?.paid)} />
        <StatCard label="Reversed" value={amount(t?.reversed)} />
      </div>
      {(totals.isError || commissions.isError || payouts.isError) && (
        <p role="alert" className="text-destructive">Couldn't load. Please refresh.</p>
      )}
      {!!t?.failed_payouts && <p className="text-sm text-destructive">Failed payouts so far: {Number(t.failed_payouts)}</p>}

      <SectionCard title="Payouts">
        {payouts.data?.length === 0 && <p className="text-sm text-muted-foreground">No payouts here.</p>}
        <ul className="divide-y divide-border">
          {payouts.data?.map((p) => (
            <li key={p.id} className="flex items-start justify-between gap-3 py-3 text-sm">
              <div className="min-w-0">
                <p className="break-all font-medium">{p.partner_email ?? "Deleted account"} · <span className="font-mono">{p.code}</span></p>
                <p className="text-muted-foreground">{monthName(p.period)} · {poundsExact(p.amount_minor)}</p>
                {p.error && <p className="text-destructive">{p.error}</p>}
              </div>
              <Badge variant="outline" className="shrink-0">{STATUS[p.status] ?? p.status}</Badge>
            </li>
          ))}
        </ul>
      </SectionCard>

      <SectionCard title="Commissions">
        {commissions.data?.length === 0 && <p className="text-sm text-muted-foreground">No commissions here.</p>}
        <ul className="divide-y divide-border">
          {commissions.data?.map((c) => (
            <li key={c.id} className="flex items-start justify-between gap-3 py-3 text-sm">
              <div className="min-w-0">
                <p className="break-all font-medium">
                  {poundsExact(c.amount_minor)} to {c.partner_email ?? "deleted account"} · <span className="font-mono">{c.code}</span>
                </p>
                <p className="text-muted-foreground">
                  From {c.business_name ?? "a deleted or unnamed business"}: {poundsExact(c.base_minor)} paid on {longDate(c.paid_at)}
                  {c.status === "pending" ? ` · clears ${longDate(c.clears_at)}` : ""}
                </p>
                {c.reversed_reason && <p className="text-muted-foreground">{c.reversed_reason}</p>}
              </div>
              <Badge variant="outline" className="shrink-0">{STATUS[c.status] ?? c.status}</Badge>
            </li>
          ))}
        </ul>
      </SectionCard>

      {(total > PAGE || page > 0) && (
        <div className="flex items-center justify-between gap-3">
          <Button variant="outline" disabled={page === 0} onClick={() => onPage(page - 1)}>Previous</Button>
          <span className="text-sm text-muted-foreground">Page {page + 1}</span>
          <Button variant="outline" disabled={(page + 1) * PAGE >= total} onClick={() => onPage(page + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
