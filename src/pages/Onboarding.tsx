import { publicOrigin } from "@/lib/publicUrl";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Store, Clock, Link2, Check, Copy, ArrowLeft, ArrowRight, Rocket, ExternalLink, CheckCircle2 } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import SEO from "@/components/SEO";
import BrandLogo from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  Form, FormControl, FormField, FormItem, FormLabel, FormMessage,
} from "@/components/ui/form";
import {
  onboardingBusinessSchema, type OnboardingBusinessForm,
} from "@/lib/formSchemas";

const HOUR_PRESETS = [
  {
    id: "mf-9-5",
    label: "Weekdays · 9am – 5pm",
    hours: {
      mon: { open: "09:00", close: "17:00", closed: false },
      tue: { open: "09:00", close: "17:00", closed: false },
      wed: { open: "09:00", close: "17:00", closed: false },
      thu: { open: "09:00", close: "17:00", closed: false },
      fri: { open: "09:00", close: "17:00", closed: false },
      sat: { open: "10:00", close: "16:00", closed: true },
      sun: { open: "10:00", close: "16:00", closed: true },
    },
  },
  {
    id: "ts-10-6",
    label: "Tue – Sat · 10am – 6pm",
    hours: {
      mon: { open: "10:00", close: "18:00", closed: true },
      tue: { open: "10:00", close: "18:00", closed: false },
      wed: { open: "10:00", close: "18:00", closed: false },
      thu: { open: "10:00", close: "18:00", closed: false },
      fri: { open: "10:00", close: "18:00", closed: false },
      sat: { open: "10:00", close: "18:00", closed: false },
      sun: { open: "10:00", close: "18:00", closed: true },
    },
  },
  {
    id: "everyday",
    label: "Every day · 9am – 8pm",
    hours: {
      mon: { open: "09:00", close: "20:00", closed: false },
      tue: { open: "09:00", close: "20:00", closed: false },
      wed: { open: "09:00", close: "20:00", closed: false },
      thu: { open: "09:00", close: "20:00", closed: false },
      fri: { open: "09:00", close: "20:00", closed: false },
      sat: { open: "09:00", close: "20:00", closed: false },
      sun: { open: "09:00", close: "20:00", closed: false },
    },
  },
] as const;

const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
type DayKey = (typeof DAY_KEYS)[number];

function formatDayList(days: DayKey[]) {
  const indexes = days.map((day) => DAY_KEYS.indexOf(day));
  const consecutive = indexes.every((value, index) => index === 0 || value === indexes[index - 1] + 1);
  if (days.length >= 3 && consecutive) {
    return `${DAY_LABELS[indexes[0]]}–${DAY_LABELS[indexes[indexes.length - 1]]}`;
  }
  return days.map((day) => DAY_LABELS[DAY_KEYS.indexOf(day)]).join(", ");
}

function describePresetHours(hours: Record<DayKey, { closed: boolean }>) {
  const openDays = DAY_KEYS.filter((day) => !hours[day].closed);
  const closedDays = DAY_KEYS.filter((day) => hours[day].closed);
  return [
    openDays.length ? `${formatDayList(openDays)} open` : "",
    closedDays.length ? `${formatDayList(closedDays)} closed` : "",
  ].filter(Boolean).join(" · ");
}

const STEPS = [
  { id: 1, title: "Business basics", icon: Store },
  { id: 2, title: "Your hours", icon: Clock },
  { id: 3, title: "Share your link", icon: Link2 },
  { id: 4, title: "You're all set", icon: Rocket },
] as const;


const Onboarding = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [step, setStep] = useState(1);
  const [userId, setUserId] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [savingBasics, setSavingBasics] = useState(false);
  const [savingHours, setSavingHours] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState<string>("mf-9-5");
  const [copied, setCopied] = useState(false);

  const form = useForm<OnboardingBusinessForm>({
    resolver: zodResolver(onboardingBusinessSchema),
    defaultValues: { business_name: "", business_category: "", business_phone: "" },
  });

  // Guard: only for signed-in business owners who haven't finished onboarding.
  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth", { replace: true });
        return;
      }
      const uid = session.user.id;
      setUserId(uid);
      const { data: biz } = await supabase
        .from("business_settings")
        .select("business_name, business_category, business_phone, onboarding_completed_at")
        .eq("user_id", uid)
        .maybeSingle();
      if (!biz) {
        // Employee or unusual state — send them through the normal router.
        navigate("/dashboard", { replace: true });
        return;
      }
      if ((biz as { onboarding_completed_at: string | null }).onboarding_completed_at) {
        navigate("/dashboard", { replace: true });
        return;
      }
      form.reset({
        business_name: biz.business_name ?? "",
        business_category: biz.business_category ?? "",
        business_phone: biz.business_phone ?? "",
      });
      setChecking(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const bookingUrl = useMemo(
    () => (userId ? `${publicOrigin()}/book/${userId}` : ""),
    [userId]
  );

  const markComplete = async () => {
    if (!userId) return;
    await supabase
      .from("business_settings")
      .update({ onboarding_completed_at: new Date().toISOString() })
      .eq("user_id", userId);
  };

  const saveBasics = async (values: OnboardingBusinessForm) => {
    if (!userId) return;
    setSavingBasics(true);
    const { error } = await supabase
      .from("business_settings")
      .update({
        business_name: values.business_name,
        business_category: values.business_category || null,
        business_phone: values.business_phone || null,
      })
      .eq("user_id", userId);
    setSavingBasics(false);
    if (error) {
      console.error("Onboarding basics save failed", error);
      toast({ title: "Couldn't save your details", description: "Please try again. If it keeps happening, email help@booksuite.online.", variant: "destructive" });
      return;
    }
    setStep(2);
  };

  const saveHoursAndContinue = async () => {
    if (!userId) return;
    const preset = HOUR_PRESETS.find((p) => p.id === selectedPreset) ?? HOUR_PRESETS[0];
    setSavingHours(true);
    const { error } = await supabase
      .from("business_settings")
      .update({ working_hours: preset.hours as never })
      .eq("user_id", userId);
    setSavingHours(false);
    if (error) {
      console.error("Onboarding hours save failed", error);
      toast({ title: "Couldn't save your hours", description: "Please try again. If it keeps happening, email help@booksuite.online.", variant: "destructive" });
      return;
    }
    setStep(3);
  };

  const finish = async () => {
    setFinishing(true);
    await markComplete();
    setFinishing(false);
    navigate("/dashboard", { replace: true });
  };

  const connectStripe = async () => {
    setFinishing(true);
    await markComplete();
    setFinishing(false);
    navigate("/payments");
  };

  const skip = async () => {
    setFinishing(true);
    await markComplete();
    setFinishing(false);
    toast({
      title: "No problem, you can finish later",
      description: "The 'Get set up' checklist on your dashboard has everything that's left.",
    });
    navigate("/dashboard", { replace: true });
  };


  const copyLink = async () => {
    await navigator.clipboard.writeText(bookingUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const current = STEPS[step - 1];
  const CurrentIcon = current.icon;

  if (checking) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-sm text-muted-foreground">Loading…</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <SEO title="Welcome to BookSuite" description="Set up your business in a minute." path="/onboarding" noIndex />

      <div className="mx-auto max-w-2xl px-4 py-10 md:py-16">
        <div className="mb-8">
          <div className="mb-6 flex items-center justify-between gap-4">
            <BrandLogo size="sm" />
            <button
              type="button"
              onClick={skip}
              className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              disabled={finishing}
            >
              Skip for now
            </button>
          </div>
          <ol className="grid grid-cols-4 gap-2" aria-label="Onboarding progress">
            {STEPS.map((item) => {
              const done = item.id < step;
              const active = item.id === step;
              return (
                <li
                  key={item.id}
                  aria-current={active ? "step" : undefined}
                  className="flex flex-col items-center gap-2 text-center"
                >
                  <span className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold ${
                    done
                      ? "bg-success text-success-foreground"
                      : active
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                  }`}>
                    {done ? <Check className="h-4 w-4" aria-hidden="true" /> : item.id}
                  </span>
                  <span className={`hidden text-xs font-medium sm:block ${active ? "text-foreground" : "text-muted-foreground"}`}>
                    {item.title}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-center text-xs text-muted-foreground sm:hidden">
            Step {step} of {STEPS.length} · {current.title}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm md:p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-10 w-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
              <CurrentIcon className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-semibold text-foreground">{current.title}</h1>
              <p className="text-sm text-muted-foreground">
                {step === 1 && "Tell us a bit about your business."}
                {step === 2 && "Pick a starting schedule. You can fine-tune it later."}
                {step === 3 && "Share this link anywhere to take bookings."}
                {step === 4 && "Here's where you're up to, and what's next."}
              </p>

            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.2 }}
            >
              {step === 1 && (
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(saveBasics)} className="space-y-4">
                    <FormField
                      control={form.control}
                      name="business_name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Business name</FormLabel>
                          <FormControl><Input placeholder="Acme Salon" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="business_category"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Category <span className="text-muted-foreground font-normal">(optional)</span></FormLabel>
                          <FormControl><Input placeholder="Hair salon, PT, tutor…" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="business_phone"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Phone <span className="text-muted-foreground font-normal">(optional)</span></FormLabel>
                          <FormControl><Input placeholder="+44 20 1234 5678" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <div className="flex justify-end pt-2">
                      <Button type="submit" disabled={savingBasics}>
                        {savingBasics ? "Saving…" : "Continue"}
                        <ArrowRight className="ml-1.5 h-4 w-4" />
                      </Button>
                    </div>
                  </form>
                </Form>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    {HOUR_PRESETS.map((preset) => {
                      const active = preset.id === selectedPreset;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setSelectedPreset(preset.id)}
                          className={`w-full text-left rounded-xl border p-4 transition-colors ${
                            active
                              ? "border-primary bg-primary/10"
                              : "border-border bg-background hover:border-primary/50"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <span className="block font-medium text-foreground">{preset.label}</span>
                              <span className="mt-1 block text-xs text-muted-foreground">{describePresetHours(preset.hours)}</span>
                            </div>
                            {active && <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    You can edit individual days later in Settings → Opening hours.
                  </p>
                  <div className="flex items-center justify-between pt-2">
                    <Button variant="ghost" onClick={() => setStep(1)}>
                      <ArrowLeft className="mr-1.5 h-4 w-4" /> Back
                    </Button>
                    <Button onClick={saveHoursAndContinue} disabled={savingHours}>
                      {savingHours ? "Saving…" : "Continue"}
                      <ArrowRight className="ml-1.5 h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-5">
                  <div className="space-y-2">
                    <Label>Your booking link</Label>
                    <div className="flex gap-2">
                      <Input readOnly value={bookingUrl} className="font-mono text-xs" />
                      <Button type="button" variant="secondary" onClick={copyLink}>
                        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        <span className="ml-1.5">{copied ? "Copied" : "Copy"}</span>
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Paste it in your Instagram bio, on your website, or share it directly with
                      customers. Clients can book once you've connected Stripe (next, from your
                      dashboard). Until then, your page shows that you're not taking bookings yet.
                    </p>
                  </div>

                  <Button asChild variant="outline" size="sm" className="gap-1.5">
                    <a href={bookingUrl} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="h-3.5 w-3.5" /> Preview your booking page
                    </a>
                  </Button>

                  <div className="flex items-center justify-between pt-2">
                    <Button variant="ghost" onClick={() => setStep(2)}>
                      <ArrowLeft className="mr-1.5 h-4 w-4" /> Back
                    </Button>
                    <Button onClick={() => setStep(4)}>
                      Continue
                      <ArrowRight className="ml-1.5 h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-5">
                  <div className="rounded-xl border border-border bg-background p-4 space-y-2.5">
                    <p className="text-sm font-medium text-foreground">Already done</p>
                    {[
                      "Business details saved",
                      "Opening hours set",
                      "Your booking link is ready",
                    ].map((item) => (
                      <div key={item} className="flex items-center gap-2 text-sm text-muted-foreground">
                        <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                        {item}
                      </div>
                    ))}
                  </div>

                  <div className="rounded-xl border border-border bg-background p-4 text-sm">
                    <p className="font-medium text-foreground">What's left</p>
                    <ol className="mt-3 space-y-3">
                      {[
                        { title: "Connect Stripe", detail: "Clients can't book until you do." },
                        { title: "Add your team", detail: "" },
                        { title: "Share your link", detail: "" },
                      ].map((item, index) => (
                        <li key={item.title} className="flex items-start gap-3">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                            {index + 1}
                          </span>
                          <div>
                            <p className="font-medium text-foreground">{item.title}</p>
                            {item.detail && <p className="text-muted-foreground">{item.detail}</p>}
                          </div>
                        </li>
                      ))}
                    </ol>
                    <p className="mt-4 text-xs text-muted-foreground">
                      The "Get set up" checklist on your dashboard walks you through each one.
                    </p>
                    <p className="mt-3 text-muted-foreground">
                      Under <span className="text-foreground">Settings → Booking page → Emails to your customers</span>{" "}
                      you choose how customer emails are signed: your business name, with replies going to
                      your own inbox, and can send yourself a sample first.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <Button variant="ghost" onClick={() => setStep(3)}>
                      <ArrowLeft className="mr-1.5 h-4 w-4" /> Back
                    </Button>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button variant="secondary" onClick={finish} disabled={finishing}>
                        {finishing ? "Finishing…" : "Go to dashboard"}
                        <ArrowRight className="ml-1.5 h-4 w-4" />
                      </Button>
                      <Button onClick={connectStripe} disabled={finishing}>
                        {finishing ? "Finishing…" : "Connect Stripe now"}
                        <ArrowRight className="ml-1.5 h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              )}

            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

export default Onboarding;
