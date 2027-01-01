import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SEO from "@/components/SEO";
import PageHeader from "@/components/landing/ui/PageHeader";
import ProgrammeRules from "@/components/partner/ProgrammeRules";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { NumberField } from "@/components/ui/date-time-fields";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { callPartner } from "@/lib/partnerApi";
import { PARTNER_CONFIG } from "../../supabase/functions/_shared/partner-config";

const schema = z
  .object({
    tiktok: z.string().trim().max(200),
    instagram: z.string().trim().max(200),
    youtube: z.string().trim().max(200),
    followers: z.string().regex(/^\d{1,9}$/, "Enter your follower count"),
    niche: z.string().trim().min(1, "Tell us your niche").max(80),
    note: z.string().trim().max(500),
    ukBased: z.boolean().refine(Boolean, "We only accept UK-based creators for now"),
  })
  .refine((v) => v.tiktok || v.instagram || v.youtube, { path: ["tiktok"], message: "Add at least one handle" });
type Values = z.infer<typeof schema>;

function ApplyForm({ onSent }: { onSent: () => void }) {
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { tiktok: "", instagram: "", youtube: "", followers: "", niche: "", note: "", ukBased: false },
  });
  const apply = useMutation({
    mutationFn: (v: Values) => callPartner("partner-apply", { action: "apply", ...v, followers: Number(v.followers) }),
    onSuccess: () => { toast.success("Application sent"); onSent(); },
    onError: (e: Error) => toast.error(e.message),
  });

  const handleField = (name: "tiktok" | "instagram" | "youtube", label: string) => (
    <FormField control={form.control} name={name} render={({ field }) => (
      <FormItem>
        <FormLabel>{label}</FormLabel>
        <FormControl><Input placeholder="@yourname" {...field} /></FormControl>
        <FormMessage />
      </FormItem>
    )} />
  );

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((v) => apply.mutate(v))} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          {handleField("tiktok", "TikTok handle")}
          {handleField("instagram", "Instagram handle")}
          {handleField("youtube", "YouTube handle")}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField control={form.control} name="followers" render={({ field }) => (
            <FormItem>
              <FormLabel>Follower count</FormLabel>
              <FormControl><NumberField optional min={0} {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="niche" render={({ field }) => (
            <FormItem>
              <FormLabel>Niche</FormLabel>
              <FormControl><Input placeholder="e.g. barbering, small business tips" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
        </div>
        <FormField control={form.control} name="note" render={({ field }) => (
          <FormItem>
            <FormLabel>Short note (optional)</FormLabel>
            <FormControl><Textarea maxLength={500} rows={4} {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
        <FormField control={form.control} name="ukBased" render={({ field }) => (
          <FormItem>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <FormControl><Checkbox checked={field.value} onCheckedChange={(c) => field.onChange(c === true)} /></FormControl>
              I'm based in the UK
            </label>
            <FormMessage />
          </FormItem>
        )} />
        <Button type="submit" className="min-h-11" disabled={apply.isPending}>
          {apply.isPending ? "Sending…" : "Apply"}
        </Button>
      </form>
    </Form>
  );
}

function Applicant({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const state = useQuery({
    queryKey: ["partner-apply-state", user.id],
    queryFn: async () => {
      const [partner, sub] = await Promise.all([
        supabase.from("partners").select("kind, status").eq("user_id", user.id).maybeSingle(),
        supabase.from("subscriptions").select("subscribed, current_period_end").eq("user_id", user.id).maybeSingle(),
      ]);
      if (partner.error) throw partner.error;
      const hasPlan = !!sub.data?.subscribed && (!sub.data.current_period_end || new Date(sub.data.current_period_end) > new Date());
      return { partner: partner.data, hasPlan };
    },
  });

  if (state.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (state.isError || !state.data) return <p role="alert" className="text-destructive">Couldn't load. Please refresh.</p>;
  const { partner, hasPlan } = state.data;
  const message = (text: string, to?: string, label?: string) => (
    <div className="space-y-3">
      <p className="text-sm">{text}</p>
      {to && <Button asChild className="min-h-11"><Link to={to}>{label}</Link></Button>}
    </div>
  );

  if (hasPlan || partner?.kind === "business") return message("Your business already has a partner link.", "/dashboard/refer", "Open Refer & earn");
  if (partner?.status === "accepted") return message("You're in.", "/partners/dashboard", "Open partner dashboard");
  if (partner?.status === "pending") return message("Thanks, your application is waiting for review. We'll email you.", "/partners/dashboard", "View status");
  if (partner) return message("We're not taking your application forward.");
  return <ApplyForm onSent={() => queryClient.invalidateQueries({ queryKey: ["partner-apply-state", user.id] })} />;
}

export default function Partners() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
  }, []);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SEO title="BookSuite partner programme" description="Share BookSuite and earn commission when businesses pay." path="/partners" noIndex />
      <Navbar />
      <main className="flex-1 text-foreground">
        <PageHeader eyebrow="Partners" title="BookSuite partner programme" description="Share BookSuite with service businesses and earn when they pay." />
        <div className="mx-auto w-full max-w-3xl space-y-10 px-4 py-12 sm:px-6">
          <section className="space-y-4">
            <h2 className="text-2xl font-semibold">How it works</h2>
            <ProgrammeRules />
            <p className="text-sm text-muted-foreground">
              Every BookSuite business already has a link. Creators without a business apply below. Accepted creators get
              Platinum free for {PARTNER_CONFIG.demoDays} days, once, with no card. For now we accept UK-based creators.
            </p>
            <Link to="/partners/terms" className="inline-flex min-h-11 items-center text-sm text-brand-deep underline">Partner terms</Link>
          </section>
          <section className="space-y-4 rounded-[20px] border border-border bg-card p-5 sm:p-8">
            <h2 className="text-xl font-semibold">Apply as a creator</h2>
            {user === undefined && <p className="text-muted-foreground">Loading…</p>}
            {user === null && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">You need a BookSuite login to apply.</p>
                <div className="flex flex-wrap gap-2">
                  <Button asChild className="min-h-11"><Link to="/auth?mode=signup&next=/partners">Sign up</Link></Button>
                  <Button asChild variant="outline" className="min-h-11"><Link to="/auth?next=/partners">Log in</Link></Button>
                </div>
              </div>
            )}
            {user && <Applicant user={user} />}
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
