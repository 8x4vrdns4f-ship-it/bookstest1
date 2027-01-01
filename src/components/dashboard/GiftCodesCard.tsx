import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Gift } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import SectionCard from "@/components/app/SectionCard";
import { useSubscription } from "@/hooks/useSubscription";
import { poundsExact } from "@/lib/partnerMoneyFormat";
import { GIFT_PACKS, giftStatus, packPriceMinor } from "../../../supabase/functions/_shared/gift-packs";
import type { PlanTier } from "../../../supabase/functions/_shared/plan-prices";

const TIERS: { value: PlanTier; label: string }[] = [
  { value: "silver", label: "Silver" },
  { value: "gold", label: "Gold" },
  { value: "platinum", label: "Platinum" },
];
const monthsLabel = (n: number) => (n === 1 ? "1 month" : `${n} months`);
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

async function callGift(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("gift-pack", { body });
  if (error || data?.error) throw new Error(data?.error ?? "Something went wrong. Please try again.");
  return data;
}

function Card() {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [tier, setTier] = useState<PlanTier>("gold");
  const [months, setMonths] = useState("3");
  const [leaving, setLeaving] = useState(false);

  const codes = useQuery({
    queryKey: ["gift-codes-own"],
    queryFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return [];
      const { data, error } = await supabase.from("gift_codes")
        .select("id, code, tier, months, created_at, redeemed_at, expires_at, refunded_at")
        .eq("created_by", auth.user.id).order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return data;
    },
  });

  // Turns any paid checkout into its code, including the one just finished.
  useEffect(() => {
    const returned = params.get("gift") === "paid";
    callGift({ action: "sync" })
      .then(() => queryClient.invalidateQueries({ queryKey: ["gift-codes-own"] }))
      .catch(() => { if (returned) toast.error("Your payment is being checked. Refresh in a minute to see your code."); });
    if (returned) {
      toast.success("Payment received. Your gift code is in Gift months.");
      setParams((prev) => { const next = new URLSearchParams(prev); next.delete("gift"); return next; }, { replace: true });
    }
    // Once per visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const buy = useMutation({
    mutationFn: () => callGift({ action: "buy", tier, months: Number(months) }),
    onSuccess: (data) => { setLeaving(true); window.location.assign(data.url); },
    onError: (e: Error) => toast.error(e.message),
  });

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Code copied");
    } catch {
      toast.error("Couldn't copy. Select the code and copy it instead.");
    }
  };

  return (
    <SectionCard icon={<Gift size={18} />} title="Gift months" description="Buy someone time on BookSuite. Codes last 12 months.">
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="gift-tier">Plan</Label>
          <Select value={tier} onValueChange={(v) => setTier(v as PlanTier)}>
            <SelectTrigger id="gift-tier" className="min-h-11"><SelectValue /></SelectTrigger>
            <SelectContent>{TIERS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="gift-pack">Length</Label>
          <Select value={months} onValueChange={setMonths}>
            <SelectTrigger id="gift-pack" className="min-h-11"><SelectValue /></SelectTrigger>
            <SelectContent>
              {GIFT_PACKS.map((p) => (
                <SelectItem key={p.months} value={String(p.months)}>
                  {monthsLabel(p.months)}: {poundsExact(packPriceMinor(tier, p.months))}{p.discountPercent ? ` (${p.discountPercent}% off)` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button className="min-h-11 w-full" disabled={buy.isPending || leaving} onClick={() => buy.mutate()}>
          {buy.isPending || leaving ? "Opening checkout…" : `Buy for ${poundsExact(packPriceMinor(tier, Number(months)))}`}
        </Button>
      </div>

      {codes.isError && <p role="alert" className="mt-4 text-sm text-destructive">Couldn't load your codes.</p>}
      {!!codes.data?.length && (
        <ul className="mt-4 divide-y divide-border">
          {codes.data.map((c) => {
            const status = giftStatus(c);
            return (
              <li key={c.id} className="flex items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <code className="break-all font-mono text-sm text-foreground">{c.code}</code>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <Badge variant="outline">{status}</Badge>
                    <span>
                      <span className="capitalize">{c.tier}</span>, {monthsLabel(c.months)}
                      {status === "Active" && c.expires_at ? ` · use by ${day(c.expires_at)}` : ""}
                    </span>
                  </p>
                </div>
                <Button size="icon" variant="ghost" className="h-11 w-11 shrink-0" aria-label={`Copy ${c.code}`} onClick={() => copy(c.code)}>
                  <Copy size={14} />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}

/** For any business on a plan; not shown during a creator demo. */
export default function GiftCodesCard() {
  const { isActive, isDemo } = useSubscription();
  return isActive && !isDemo ? <Card /> : null;
}
