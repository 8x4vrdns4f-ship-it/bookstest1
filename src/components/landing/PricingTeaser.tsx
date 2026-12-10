import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import Section from "./ui/Section";
import SectionHeading from "./ui/SectionHeading";

const plans = [
  { name: "Silver", monthly: 25, features: ["Up to 100 bookings/mo", "3 staff members", "Unlimited services", "Basic analytics"] },
  { name: "Gold", monthly: 59, popular: true, features: ["Up to 500 bookings/mo", "Up to 10 staff members", "Reviews, waitlist & email campaigns", "Advanced analytics"] },
  { name: "Platinum", monthly: 199, features: ["Unlimited bookings", "Unlimited staff members", "No BookSuite booking fees", "API access"] },
];

export default function PricingTeaser() {
  const [billing, setBilling] = useState<"monthly" | "annual">("monthly");

  return (
    <Section className="border-t border-border">
      <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
        <SectionHeading title="Simple plans that grow with you" description="Start with a 30-day free trial, then choose the capacity and tools your business needs." />
        <div className="inline-flex w-fit rounded-xl border border-border bg-card/40 p-1" aria-label="Billing frequency">
          {(["monthly", "annual"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={billing === option}
              onClick={() => setBilling(option)}
              className={`min-h-11 rounded-lg px-4 text-sm font-medium capitalize transition-colors ${billing === option ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {option}{option === "annual" && <span className="ml-2 text-xs opacity-80">2 months free</span>}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-12 grid gap-5 lg:grid-cols-3">
        {plans.map((plan) => (
          <article key={plan.name} className={`flex flex-col rounded-2xl border bg-card/40 p-6 md:p-8 ${plan.popular ? "border-primary/50" : "border-border"}`}>
            <div className="flex min-h-6 items-center justify-between gap-3">
              <h3 className="text-xl font-semibold text-foreground">{plan.name}</h3>
              {plan.popular && <span className="text-xs font-semibold text-primary">Most popular</span>}
            </div>
            <p className="mt-6 text-4xl font-semibold tracking-tight text-foreground">
              £{(billing === "monthly" ? plan.monthly : plan.monthly * 10).toLocaleString("en-GB")}
              <span className="ml-1 text-base font-normal text-muted-foreground">/{billing === "monthly" ? "mo" : "yr"}</span>
            </p>
            <p className="mt-2 text-sm text-muted-foreground">{billing === "monthly" ? "Billed monthly" : "12 months for the price of 10"}</p>
            <ul className="mt-7 flex-1 space-y-3 text-sm leading-6 text-muted-foreground">
              {plan.features.map((feature) => <li key={feature}>{feature}</li>)}
            </ul>
            <Button asChild variant={plan.popular ? "default" : "outline"} className="mt-8 h-11 w-full">
              <Link to="/auth?mode=signup">Start 30-day free trial</Link>
            </Button>
          </article>
        ))}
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
