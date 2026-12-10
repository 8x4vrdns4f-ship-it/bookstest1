import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TIER_LIMITS, type Tier } from "@/lib/tierLimits";
import Section from "./ui/Section";
import SectionHeading from "./ui/SectionHeading";

/**
 * Wording only. Every number on the card comes from TIER_LIMITS so the teaser
 * can never drift from the real plans. Silver's copy has no "Up to" prefix.
 */
const STAFF_PREFIX: Record<Tier, string> = { silver: "", gold: "Up to ", platinum: "" };

const capacityLines = (tier: Tier) => {
  const { bookingsPerMonth, staff } = TIER_LIMITS[tier];
  return [
    bookingsPerMonth === null ? "Unlimited bookings" : `Up to ${bookingsPerMonth} bookings/mo`,
    staff === null
      ? "Unlimited staff members"
      : `${STAFF_PREFIX[tier]}${staff} staff member${staff === 1 ? "" : "s"}`,
  ];
};

const plans: { tier: Tier; popular?: boolean; extras: string[] }[] = [
  { tier: "silver", extras: ["Unlimited services", "Basic analytics"] },
  { tier: "gold", popular: true, extras: ["Reviews, waitlist & email campaigns", "Advanced analytics"] },
  { tier: "platinum", extras: ["No BookSuite booking fees", "API access"] },
];

export default function PricingTeaser() {
  const [billing, setBilling] = useState<"monthly" | "annual">("monthly");

  return (
    <Section className="bg-secondary">
      <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
        <SectionHeading eyebrow="Pricing" title="Simple plans that grow with you" description="Start with a 30-day free trial, then choose the capacity and tools your business needs." />
        <div className="inline-flex w-fit rounded-full border border-border bg-card p-1" aria-label="Billing frequency">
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

      <div className="mt-12 grid gap-5 lg:grid-cols-3">
        {plans.map(({ tier, popular, extras }) => {
          const limits = TIER_LIMITS[tier];
          const features = [...capacityLines(tier), ...extras];
          const price = billing === "monthly" ? limits.monthlyPriceGbp : limits.yearlyPriceGbp;
          return (
            <article key={tier} className={`flex flex-col rounded-[18px] bg-card p-6 md:p-8 ${popular ? "border-2 border-primary shadow-[0_20px_48px_-24px_hsl(var(--primary)/0.6)]" : "border border-border shadow-[var(--shadow-soft)]"}`}>
              <div className="flex min-h-6 items-center justify-between gap-3">
                <h3 className="text-xl font-semibold text-foreground">{limits.name}</h3>
                {popular && <span className="rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground">Most popular</span>}
              </div>
              <p className="mt-6 text-5xl font-extrabold tracking-tight text-foreground">
                £{price.toLocaleString("en-GB")}
                <span className="ml-1 text-base font-normal text-muted-foreground">/{billing === "monthly" ? "mo" : "yr"}</span>
              </p>
              <p className="mt-2 text-sm text-muted-foreground">{billing === "monthly" ? "Billed monthly" : "12 months for the price of 10"}</p>
              <ul className="mt-7 flex-1 space-y-3 text-sm leading-6 text-muted-foreground">
                {features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5">
                    <Check className="mt-1 h-4 w-4 shrink-0 text-brand-deep" strokeWidth={2} aria-hidden="true" />{feature}
                  </li>
                ))}
              </ul>
              <Button asChild variant={popular ? "default" : "outline"} className="mt-8 h-12 w-full rounded-xl font-semibold">
                <Link to="/auth?mode=signup">Start 30-day free trial</Link>
              </Button>
            </article>
          );
        })}
      </div>

      <p className="mt-8 max-w-[75ch] text-sm leading-6 text-muted-foreground">
        No commission on your clients. Just 30p a booking, never more than £25 a month, plus Stripe card fees. The 30p applies only to bookings paid online through BookSuite. Platinum has no booking fees.
      </p>
      <Link to="/pricing" className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary hover:underline">
        Compare every feature <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
      </Link>
    </Section>
  );
}
