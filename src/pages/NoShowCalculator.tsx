import { NumberField } from "@/components/ui/date-time-fields";
import { useState } from "react";
import { Link } from "react-router-dom";
import SEO from "@/components/SEO";
import JsonLd from "@/components/JsonLd";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { noShowLoss, DEPOSIT_RECOVERY } from "@/lib/noShowCalc";

const gbp = (n: number) => n.toLocaleString("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 });

const ld = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "No-Show Cost Calculator",
  url: "https://booksuite.online/tools/no-show-calculator",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  offers: { "@type": "Offer", price: "0", priceCurrency: "GBP" },
  description: "Work out how much money missed appointments cost your salon, barbershop or studio each year.",
};

export default function NoShowCalculator() {
  const [price, setPrice] = useState(30);
  const [perWeek, setPerWeek] = useState(3);
  const r = noShowLoss(price, perWeek);

  return (
    <div className="min-h-screen bg-background">
      <SEO
        title="No-Show Cost Calculator for Salons & Barbers — BookSuite"
        description="Free calculator: see how much missed appointments cost your business each year, and how much taking deposits could win back."
        path="/tools/no-show-calculator"
      />
      <JsonLd data={ld} />
      <Navbar />
      <main className="py-14 md:py-24">
        <div className="mx-auto w-full max-w-[1000px] px-4 sm:px-6">
          <span className="inline-block mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-brand-deep">Free tool</span>
          <h1 className="text-balance-safe mb-5 text-[2.25rem] font-extrabold leading-[1.08] tracking-[-0.035em] text-foreground md:text-[3.5rem]">How much are no-shows costing you?</h1>
          <p className="mb-12 max-w-2xl text-base leading-7 text-muted-foreground md:text-lg">
            Every empty chair is money you can't get back. Enter two numbers and see what missed appointments cost your business over a year.
          </p>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="lp-card space-y-8 p-6 md:p-8">
              <div className="space-y-3">
                <Label htmlFor="price">Average appointment price (£)</Label>
                <NumberField id="price" min={0} inputMode="decimal" value={price} onChange={(e) => setPrice(Number(e.target.value))} />
              </div>
              <div className="space-y-3">
                <div className="flex justify-between"><Label>No-shows per week</Label><span className="font-semibold text-foreground">{perWeek}</span></div>
                <Slider min={0} max={20} step={1} value={[perWeek]} onValueChange={(v) => setPerWeek(v[0])} />
              </div>
              <p className="text-xs text-muted-foreground">Based on 50 working weeks a year.</p>
            </div>

            <div className="flex flex-col rounded-[18px] border-2 border-primary bg-card p-6 shadow-[0_20px_48px_-24px_hsl(var(--primary)/0.6)] md:p-8">
              <div className="text-sm text-muted-foreground">You lose about</div>
              <div className="my-1 text-5xl font-extrabold tracking-tight text-foreground tabular-nums md:text-6xl">{gbp(r.yearly)}</div>
              <div className="text-sm text-muted-foreground mb-6">a year ({gbp(r.monthly)} a month)</div>
              <div className="mb-6 rounded-xl border border-border bg-accent p-4">
                <div className="text-sm text-muted-foreground">Taking deposits could win back around</div>
                <div className="text-2xl font-bold text-brand-deep tabular-nums">{gbp(r.recovered)} / year</div>
                <div className="text-[11px] text-muted-foreground mt-1">Assumes deposits stop about {Math.round(DEPOSIT_RECOVERY * 100)}% of no-shows.</div>
              </div>
              <Button asChild size="lg" className="mt-auto h-12 rounded-xl font-semibold"><Link to="/auth?mode=signup">Start taking deposits</Link></Button>
            </div>
          </div>

          <section className="mt-20 max-w-[70ch] space-y-4 text-lg leading-8 text-muted-foreground">
            <h2 className="text-2xl font-bold text-foreground">How to cut no-shows</h2>
            <p><strong className="text-foreground">Take a deposit when they book.</strong> Customers who've paid something turn up. BookSuite lets you take a deposit or full payment online.</p>
            <p><strong className="text-foreground">Send reminders.</strong> An automatic email reminder before the appointment jogs memories and lets people reschedule instead of ghosting.</p>
            <p><strong className="text-foreground">Make rescheduling easy.</strong> If customers can move their own booking in two taps, they're far less likely to just not show.</p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
