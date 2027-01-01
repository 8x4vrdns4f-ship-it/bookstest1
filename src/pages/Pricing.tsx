import SEO from "@/components/SEO";
import JsonLd from "@/components/JsonLd";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Check } from "lucide-react";
import TierComparison from "@/components/TierComparison";
import HomeFaq from "@/components/landing/HomeFaq";
import Container from "@/components/landing/ui/Container";
import Section from "@/components/landing/ui/Section";
import CtaCard from "@/components/landing/ui/CtaCard";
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
      popular: true,
    },
    {
      name: "Platinum", tier: "platinum" as const, gbp: 199, gbpYear: 1990,
      features: [
        t("pricing.f.unlimited_bookings"),
        t("pricing.f.unlimited_staff"),
        "Unlimited services & bookable resources",
        "Everything in Gold, plus CSV export",
        'No "Powered by BookSuite" on your widget',
        t("pricing.f.api"),
        t("pricing.f.advanced_analytics"),
        t("pricing.f.priority_support_1h"),
        "No booking fees",
      ],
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
      if (data?.error) {
        toast.error(data.error);
        setLoading(null);
        return;
      }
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
        <header className="relative overflow-hidden">
          <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-0 h-80 w-[56rem] max-w-full -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/15 blur-3xl" />
          <Container className="relative pb-12 pt-14 text-center md:pb-16 md:pt-24">
            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-brand-deep">Pricing</p>
            <h1 className="text-balance-safe mx-auto max-w-3xl text-[2.25rem] font-extrabold leading-[1.08] tracking-[-0.035em] text-foreground md:text-[3.5rem]">
              {t("pricing.title1")} {t("pricing.title2")}
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-muted-foreground md:text-lg">{t("pricing.sub")}</p>
            <p className="mx-auto mt-3 max-w-xl text-sm font-medium text-brand-deep">{t("pricing.trial")}</p>
            <div className="mt-8 flex justify-center">
              <div className="grid w-full max-w-sm gap-1 rounded-2xl border border-border bg-card p-1 sm:inline-flex sm:w-auto sm:max-w-none sm:rounded-full" role="group" aria-label="Billing period">
                <button
                  type="button"
                  onClick={() => setBilling("monthly")}
                  aria-pressed={billing === "monthly"}
                  className={`min-h-11 rounded-full px-5 text-sm font-medium transition-colors ${billing === "monthly" ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBilling("yearly")}
                  aria-pressed={billing === "yearly"}
                  className={`min-h-11 rounded-full px-5 text-sm font-medium transition-colors ${billing === "yearly" ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}
                >
                  Annual · 12 months for the price of 10
                </button>
              </div>
            </div>
            {signedIn && (
              <div className="mt-6">
                <Button asChild variant="ghost" className="min-h-11 gap-2 text-muted-foreground hover:text-foreground">
                  <Link to="/dashboard">Back to your dashboard</Link>
                </Button>
              </div>
            )}
          </Container>
        </header>

        <Container className="pb-[72px] md:pb-28">
          <div className="grid gap-5 lg:grid-cols-3">
            {tiers.map((tier) => (
              <article
                key={tier.name}
                className={`flex flex-col rounded-[18px] bg-card p-6 md:p-8 ${tier.popular ? "border-2 border-primary shadow-[0_20px_48px_-24px_hsl(var(--primary)/0.6)]" : "border border-border shadow-[var(--shadow-soft)]"}`}
              >
                <div className="flex min-h-6 items-center justify-between gap-3">
                  <h2 className="text-xl font-semibold text-foreground">{tier.name}</h2>
                  {tier.popular && <span className="rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground">{t("pricing.popular")}</span>}
                </div>
                <p className="mt-6 text-5xl font-extrabold tracking-tight text-foreground">
                  {formatPrice(billing === "yearly" ? tier.gbpYear : tier.gbp)}
                  <span className="ml-1 text-base font-normal text-muted-foreground">{billing === "yearly" ? "/yr" : t("pricing.per_month")}</span>
                </p>
                <ul className="mt-7 flex-1 space-y-3 text-sm leading-6 text-muted-foreground">
                  {tier.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5">
                      <Check className="mt-1 h-4 w-4 shrink-0 text-brand-deep" strokeWidth={2} aria-hidden="true" />{f}
                    </li>
                  ))}
                </ul>
                <div className="mt-8 flex flex-col gap-2">
                  <Button
                    onClick={() => handleSubscribe(tier.tier, "paid")}
                    disabled={loading !== null}
                    variant={tier.popular ? "default" : "outline"}
                    className="h-12 w-full rounded-xl font-semibold"
                  >
                    {loading === `${tier.tier}-paid` ? t("pricing.loading") : t("pricing.get")}
                  </Button>
                  <Button
                    onClick={() => handleSubscribe(tier.tier, "trial")}
                    disabled={loading !== null}
                    variant="ghost"
                    className="h-12 w-full rounded-xl font-medium text-muted-foreground hover:text-foreground"
                  >
                    {loading === `${tier.tier}-trial` ? t("pricing.loading") : t("pricing.start_trial")}
                  </Button>
                </div>
              </article>
            ))}
          </div>

          <div className="mx-auto mt-10 max-w-2xl space-y-2 text-center">
            <p className="text-base font-semibold text-foreground">No commission on your clients. Just 30p a booking, never more than £25 a month.</p>
            <p className="text-sm text-muted-foreground">The 30p applies only to bookings paid online through BookSuite. Platinum has no booking fees.</p>
            <p className="text-sm text-muted-foreground">No contract. Your clients stay yours.</p>
            <p className="text-xs text-muted-foreground">{t("pricing.note", { currency })}</p>
            <p className="text-xs text-muted-foreground">Card processing fees are charged by Stripe and deducted from each payment.</p>
          </div>
        </Container>

        <section className="border-y border-border bg-secondary py-[72px] md:py-28">
          <Container>
            <TierComparison billing={billing === "yearly" ? "annual" : "monthly"} embedded />
          </Container>
        </section>

        <Container className="py-[72px] md:py-28">
          <div className="mx-auto max-w-xl">
            <GiftCodeRedeem />
          </div>
        </Container>

        <HomeFaq />

        <Section>
          <CtaCard title={t("cta.title")} />
        </Section>
      </main>
      <Footer />
    </div>
  );
};

export default Pricing;
