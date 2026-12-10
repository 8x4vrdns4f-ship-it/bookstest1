import SEO from "@/components/SEO";
import JsonLd from "@/components/JsonLd";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import GiftCodeRedeem from "@/components/GiftCodeRedeem";
import { useLocale } from "@/contexts/LocaleContext";

const Pricing = () => {
  const [loading, setLoading] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const navigate = useNavigate();
  const { t, formatPrice, currency } = useLocale();
  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setLoading(null);
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setSignedIn(!!session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) =>
      setSignedIn(!!session)
    );
    return () => subscription.unsubscribe();
  }, []);

  const tiers = [
    {
      name: "Silver", tier: "silver" as const, gbp: 25, gbpYear: 250,
      features: [
        t("pricing.f.silver_bookings"),
        t("pricing.f.silver_staff"),
        "Unlimited services",
        t("pricing.f.email_support"),
        t("pricing.f.basic_analytics"),
        "30p per booking paid online, max £25 a month plus Stripe card fees",
      ],
      badge: "bg-zinc-400/20 text-zinc-300",
    },
    {
      name: "Gold", tier: "gold" as const, gbp: 59, gbpYear: 590,
      features: [
        t("pricing.f.gold_bookings"),
        t("pricing.f.gold_staff"),
        "Unlimited services + up to 10 bookable resources",
        "Reviews & waitlist",
        "Email campaigns",
        "Day & rental bookings",
        t("pricing.f.advanced_analytics"),
        t("pricing.f.custom_branding"),
        t("pricing.f.priority_support_24h"),
        "30p per booking paid online, max £25 a month plus Stripe card fees",
      ],
      badge: "bg-yellow-500/20 text-yellow-300", popular: true,
    },
    {
      name: "Platinum", tier: "platinum" as const, gbp: 199, gbpYear: 1990,
      features: [
        t("pricing.f.unlimited_bookings"),
        t("pricing.f.unlimited_staff"),
        "Unlimited services & bookable resources",
        "Everything in Gold, plus CSV export",
        "Gift codes for clients & partners",
        'No "Powered by BookSuite" on your widget',
        t("pricing.f.api"),
        t("pricing.f.advanced_analytics"),
        t("pricing.f.priority_support_1h"),
        "No booking fees",
      ],
      badge: "bg-cyan-400/20 text-cyan-200",
    },
  ];


  const handleSubscribe = async (tier: "silver" | "gold" | "platinum", mode: "paid" | "trial") => {
    const key = `${tier}-${mode}`;
    setLoading(key);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast.info("Please sign up or log in to subscribe");
        setLoading(null);
        navigate("/auth?mode=signup");
        return;
      }
      const { data, error } = await supabase.functions.invoke("create-checkout", { body: { tier, mode, billing } });
      if (error) throw error;
      if (data?.url) window.location.assign(data.url);
      else throw new Error("No checkout URL returned");
    } catch (e) {
      console.error(e);
      toast.error("Couldn't open checkout. Please try again.");
      setLoading(null);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <SEO
        title="Pricing | BookSuite"
        description="BookSuite pricing plans for service businesses. Silver, Gold, and Platinum tiers with a flat booking fee capped each month, and annual billing."
        path="/pricing"
      />
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "Product",
        name: "BookSuite",
        description: "All-in-one booking platform for small service businesses.",
        brand: { "@type": "Brand", name: "BookSuite" },
        offers: tiers.map((t) => ({
          "@type": "Offer", name: t.name, price: t.gbp, priceCurrency: "GBP",
          url: "https://booksuite.online/pricing", availability: "https://schema.org/InStock",
        })),
      }} />
      <Navbar />
      <main>
        <section className="px-8 md:px-16 pt-32 pb-24">
          <h1 className="text-3xl md:text-4xl font-bold text-center mb-4">
            <span className="text-primary">{t("pricing.title1")}</span>{" "}
            <span className="text-foreground">{t("pricing.title2")}</span>
          </h1>
          <p className="text-muted-foreground text-center mb-4 max-w-lg mx-auto">{t("pricing.sub")}</p>
          <p className="text-center text-sm text-primary mb-4">{t("pricing.trial")}</p>
          <p className="text-center text-xs text-muted-foreground mb-8 max-w-xl mx-auto">
            {t("pricing.note", { currency })}
          </p>
          <p className="text-center text-xs text-muted-foreground mb-8 max-w-xl mx-auto -mt-6">
            Card processing fees are charged by Stripe and deducted from each payment.
          </p>
          <p className="text-center text-base font-semibold text-foreground mb-2 max-w-xl mx-auto">
            No commission on your clients. Just 30p a booking, never more than £25 a month.
          </p>
          <p className="text-center text-sm text-muted-foreground mb-2 max-w-xl mx-auto">
            The 30p applies only to bookings paid online through BookSuite. Platinum has no booking fees.
          </p>
          <p className="text-center text-sm text-muted-foreground mb-8 max-w-xl mx-auto">
            No contract. Your clients stay yours.
          </p>
          <div className="flex justify-center mb-10">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-border bg-card/60" role="group" aria-label="Billing period">
              <button
                type="button"
                onClick={() => setBilling("monthly")}
                aria-pressed={billing === "monthly"}
                className={`text-sm font-medium px-4 min-h-10 rounded-lg transition-colors ${billing === "monthly" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBilling("yearly")}
                aria-pressed={billing === "yearly"}
                className={`text-sm font-medium px-4 min-h-10 rounded-lg transition-colors ${billing === "yearly" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                Annual · 12 months for the price of 10
              </button>
            </div>
          </div>
          {signedIn && (
            <div className="text-center mb-10">
              <Button
                asChild
                variant="ghost"
                className="text-muted-foreground hover:text-foreground gap-2"
              >
                <Link to="/dashboard">Back to your dashboard</Link>
              </Button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            {tiers.map((tier) => (
              <Card
                key={tier.name}
                className={`relative bg-secondary/60 border-border hover:border-primary/40 transition-all duration-300 hover:-translate-y-1 ${tier.popular ? "ring-1 ring-primary/50" : ""}`}
              >
                {tier.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <Badge className="bg-primary text-primary-foreground text-xs px-3">{t("pricing.popular")}</Badge>
                  </div>
                )}
                <CardHeader className="text-center pb-2">
                  <div className={`inline-block mx-auto mb-3 px-4 py-1 rounded-full text-xs font-semibold ${tier.badge}`}>
                    {tier.name}
                  </div>
                  <CardTitle className="text-4xl font-bold text-foreground">
                    {formatPrice(billing === "yearly" ? tier.gbpYear : tier.gbp)}
                    <span className="text-sm font-normal text-muted-foreground">{billing === "yearly" ? "/yr" : t("pricing.per_month")}</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-4">
                  <ul className="space-y-3">
                    {tier.features.map((f) => (
                      <li key={f} className="flex items-center gap-2 text-sm text-muted-foreground">
                        <span className="text-primary">✓</span> {f}
                      </li>
                    ))}
                  </ul>
                </CardContent>
                <CardFooter className="flex flex-col gap-2">
                  <Button
                    onClick={() => handleSubscribe(tier.tier, "paid")}
                    disabled={loading !== null}
                    className="w-full bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg"
                  >
                    {loading === `${tier.tier}-paid` ? t("pricing.loading") : t("pricing.get")}
                  </Button>
                  <Button
                    onClick={() => handleSubscribe(tier.tier, "trial")}
                    disabled={loading !== null}
                    variant="outline"
                    className="w-full rounded-lg border-border bg-secondary/40 text-muted-foreground hover:text-foreground hover:bg-secondary"
                  >
                    {loading === `${tier.tier}-trial` ? t("pricing.loading") : t("pricing.start_trial")}
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>

          <div className="mt-20">
            <GiftCodeRedeem />
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
};

export default Pricing;
