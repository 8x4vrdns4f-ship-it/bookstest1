import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Gift } from "lucide-react";
import { toast } from "sonner";
import { poundsExact } from "@/lib/partnerMoneyFormat";

const GiftCodeRedeem = () => {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleRedeem = async () => {
    const trimmed = code.trim();
    if (!trimmed) return;

    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast.info("Please log in or sign up to redeem a gift code");
        navigate("/auth");
        return;
      }

      const { data, error } = await supabase.functions.invoke("gift-pack", { body: { action: "redeem", code: trimmed } });
      if (error || data?.error) {
        toast.error(data?.error ?? "Could not redeem code. Please try again.");
        return;
      }

      await Promise.allSettled([
        supabase.functions.invoke("check-subscription", { body: {} }),
        supabase.auth.refreshSession(),
      ]);
      const tier = String(data.tier).charAt(0).toUpperCase() + String(data.tier).slice(1);
      toast.success(data.applied === "credit"
        ? `Gift added as ${poundsExact(data.amountMinor)} credit. Your next bills use it first.`
        : `Gift redeemed! You now have ${data.months === 1 ? "1 month" : `${data.months} months`} of ${tier}.`);
      navigate("/dashboard");
    } catch (e: any) {
      toast.error(e.message || "Could not redeem code");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="max-w-2xl mx-auto bg-secondary/60 border-border">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-foreground">
          <Gift className="text-primary" size={20} />
          Got a gift code?
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground mb-4">
          Enter your code to add your gift months.
        </p>
        <div className="flex flex-col sm:flex-row gap-3">
          <Input
            placeholder="GIFT-XXXXXX"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            className="bg-background uppercase tracking-wider"
            maxLength={40}
          />
          <Button
            onClick={handleRedeem}
            disabled={loading || !code.trim()}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {loading ? "Redeeming…" : "Redeem"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default GiftCodeRedeem;
