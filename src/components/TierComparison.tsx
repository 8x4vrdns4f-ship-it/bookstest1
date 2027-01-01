import { useState } from "react";
import { Check, X } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/contexts/LocaleContext";
import { TIER_LIMITS, type Tier } from "@/lib/tierLimits";

type FeatureValue = boolean | string;

interface Feature {
  name: string;
  silver: FeatureValue;
  gold: FeatureValue;
  platinum: FeatureValue;
}

const features: Feature[] = [
  { name: "Monthly bookings", silver: "Up to 100", gold: "Up to 500", platinum: "Unlimited" },
  { name: "Team members", silver: "3", gold: "Up to 10", platinum: "Unlimited" },
  { name: "Services", silver: "Unlimited", gold: "Unlimited", platinum: "Unlimited" },
  { name: "Bookable resources", silver: false, gold: "Up to 10", platinum: "Unlimited" },
  { name: "Booking fee", silver: "30p, max £25/mo + Stripe fees", gold: "30p, max £25/mo + Stripe fees", platinum: "None" },
  { name: "Automated reminders", silver: "Email", gold: "Email", platinum: "Email" },
  { name: "Reviews & ratings", silver: false, gold: true, platinum: true },
  { name: "Waitlist", silver: false, gold: true, platinum: true },
  { name: "Email campaigns", silver: false, gold: true, platinum: true },
  { name: "Day & rental bookings", silver: false, gold: true, platinum: true },
  { name: "Analytics & reports", silver: "Basic", gold: "Advanced", platinum: "Advanced" },
  { name: "Custom branding", silver: false, gold: true, platinum: true },
  { name: "CSV export", silver: false, gold: false, platinum: true },
  { name: "Buy gift months", silver: true, gold: true, platinum: true },
  { name: "API access", silver: false, gold: false, platinum: true },
  { name: "Remove BookSuite badge", silver: false, gold: false, platinum: true },
  { name: "Data history", silver: "6 months", gold: "2 years", platinum: "Unlimited" },
  { name: "Support", silver: "Email", gold: "Priority, 24h response", platinum: "Priority, 1h response" },
];


const tiers: { key: Tier; name: string; popular: boolean }[] = [
  { key: "silver",   name: "Silver",   popular: false },
  { key: "gold",     name: "Gold",     popular: true  },
  { key: "platinum", name: "Platinum", popular: false },
];

const renderValue = (value: FeatureValue, strong = false) => {
  if (value === true) return <Check size={18} className="mx-auto text-brand-deep" aria-label="Included" />;
  if (value === false) return <X size={18} className="mx-auto text-muted-foreground/40" aria-label="Not included" />;
  return <span className={`text-xs md:text-sm ${strong ? "font-semibold text-foreground" : "text-foreground"}`}>{value}</span>;
};

/** Plan comparison table. `embedded` is the Pricing page version: billing comes from the page and no extra buttons. */
const TierComparison = ({ billing: billingProp, embedded = false }: { billing?: "monthly" | "annual"; embedded?: boolean }) => {
  const { formatPrice } = useLocale();
  const [ownBilling, setBilling] = useState<"monthly" | "annual">("monthly");
  const billing = billingProp ?? ownBilling;

  const priceFor = (tier: Tier) =>
    billing === "monthly"
      ? { primary: `${formatPrice(TIER_LIMITS[tier].monthlyPriceGbp)}/mo`, sub: "billed monthly" }
      : { primary: `${formatPrice(TIER_LIMITS[tier].yearlyPriceGbp)}/yr`, sub: "12 months for the price of 10" };

  return (
    <section className={embedded ? "" : "px-6 md:px-16 py-16"}>
      <div className={embedded ? "mb-10" : "text-center mb-8"}>
        {embedded && <p className="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-brand-deep">Compare</p>}
        <h2 className="text-balance-safe text-[1.875rem] font-bold leading-[1.12] tracking-[-0.025em] text-foreground md:text-[2.75rem]">Compare plans</h2>
        <p className="mt-4 text-base text-muted-foreground md:text-lg">Find the right plan for your business</p>
      </div>

      {!embedded && (
        <div className="flex justify-center mb-8">
          <div className="inline-flex items-center gap-1 p-1 rounded-full border border-border bg-card">
            {(["monthly", "annual"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={billing === option}
                onClick={() => setBilling(option)}
                className={`min-h-11 rounded-full px-5 text-sm font-medium capitalize transition-colors ${billing === option ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}
              >
                {option}{option === "annual" && <span className="ml-2 text-xs opacity-80">2 months free</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="lp-card w-full overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-border bg-secondary">
              <th scope="col" className="sticky left-0 z-10 min-w-[150px] bg-secondary px-4 py-4 text-sm font-medium text-muted-foreground md:px-6">
                Feature
              </th>
              {tiers.map((tier) => {
                const p = priceFor(tier.key);
                return (
                  <th key={tier.name} scope="col" className="min-w-[120px] px-3 py-4 text-center md:px-6">
                    {tier.popular && (
                      <span className="mb-1 inline-flex whitespace-nowrap rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-semibold text-primary-foreground">
                        Most popular
                      </span>
                    )}
                    <span className={`block text-base font-bold md:text-lg ${tier.popular ? "text-brand-deep" : "text-foreground"}`}>{tier.name}</span>
                    <span className="mt-0.5 block text-xs font-medium text-foreground">{p.primary}</span>
                    <span className="mt-0.5 block text-[11px] text-muted-foreground">{p.sub}</span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {features.map((feature) => (
              <tr key={feature.name} className="border-b border-border/70 last:border-0">
                <th scope="row" className="sticky left-0 z-10 bg-card px-4 py-3.5 text-sm font-medium text-foreground md:px-6">{feature.name}</th>
                <td className="px-3 py-3.5 text-center md:px-6">{renderValue(feature.silver)}</td>
                <td className="bg-accent/60 px-3 py-3.5 text-center md:px-6">{renderValue(feature.gold, true)}</td>
                <td className="px-3 py-3.5 text-center md:px-6">{renderValue(feature.platinum)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!embedded && (
        <>
          <p className="text-center text-xs text-muted-foreground mt-4 max-w-2xl mx-auto">
            No commission on your clients. Just 30p a booking, never more than £25 a month, plus Stripe card fees.
            The 30p applies only to bookings paid online through BookSuite. Platinum has no booking fees.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-8">
            <Button className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold px-8" asChild>
              <Link to="/auth?mode=signup">Start free</Link>
            </Button>
            <Button variant="outline" className="font-semibold px-8" asChild>
              <Link to="/pricing">View full pricing</Link>
            </Button>
          </div>
        </>
      )}
    </section>
  );
};

export default TierComparison;
