import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Share2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import SectionCard from "@/components/app/SectionCard";
import StatCard from "@/components/app/StatCard";
import ProgrammeRules from "./ProgrammeRules";
import { callPartner } from "@/lib/partnerApi";
import { detectPlatform } from "../../../supabase/functions/_shared/partner-rules";

const PLATFORM_LABEL: Record<string, string> = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" };
const STATUS_LABEL: Record<string, string> = { waiting: "Waiting for review", approved: "Approved", changes: "Changes needed" };

export default function PartnerPanel({ code, userId }: { code: string; userId: string }) {
  const link = `https://booksuite.online/?ref=${code}`;
  const queryClient = useQueryClient();
  const [url, setUrl] = useState("");
  const platform = detectPlatform(url);

  const stats = useQuery({
    queryKey: ["partner-stats", userId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("partner_stats");
      if (error) throw error;
      return data?.[0] ?? { clicks: 0, signups: 0 };
    },
  });
  const videos = useQuery({
    queryKey: ["partner-videos", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("partner_videos")
        .select("id, url, platform, status, admin_note, created_at")
        .eq("user_id", userId).order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return data;
    },
  });
  const submit = useMutation({
    mutationFn: () => callPartner("partner-apply", { action: "submit_video", url: url.trim() }),
    onSuccess: () => {
      toast.success("Video sent for review");
      setUrl("");
      queryClient.invalidateQueries({ queryKey: ["partner-videos", userId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} copied`);
    } catch {
      toast.error("Couldn't copy. Select the text and copy it instead.");
    }
  };
  const share = async () => {
    if (!navigator.share) return copy(link, "Link");
    try { await navigator.share({ title: "BookSuite", url: link }); } catch { /* share sheet closed */ }
  };

  return (
    <div className="space-y-6">
      <SectionCard title="Your link and code">
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input readOnly value={link} aria-label="Your referral link" onFocus={(e) => e.target.select()} />
            <div className="flex gap-2">
              <Button className="min-h-11 flex-1" onClick={() => copy(link, "Link")}><Copy size={16} /> Copy link</Button>
              <Button className="min-h-11 flex-1" variant="outline" onClick={share}><Share2 size={16} /> Share</Button>
            </div>
          </div>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            Code people can type at sign-up: <span className="font-mono text-base font-semibold text-foreground">{code}</span>
            <Button variant="ghost" size="sm" className="min-h-11" onClick={() => copy(code, "Code")}>Copy code</Button>
          </p>
        </div>
      </SectionCard>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Clicks" value={stats.data ? Number(stats.data.clicks) : "—"} />
        <StatCard label="Sign-ups" value={stats.data ? Number(stats.data.signups) : "—"} />
      </div>
      {stats.isError && <p role="alert" className="text-sm text-destructive">Couldn't load your numbers.</p>}

      <div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {["Earned", "Pending", "Cleared", "Paid"].map((label) => <StatCard key={label} label={label} value="£0.00" />)}
        </div>
        <p className="mt-2 text-sm text-muted-foreground">Earnings aren't being calculated yet, so these show £0.00.</p>
      </div>

      <SectionCard title="Submit a video" description="Paste the link to your TikTok, Instagram or YouTube video.">
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); submit.mutate(); }}>
          <Label htmlFor="video-url">Video link</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input id="video-url" inputMode="url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
            <Button type="submit" className="min-h-11" disabled={!platform || submit.isPending}>
              {submit.isPending ? "Sending…" : "Send for review"}
            </Button>
          </div>
          {url && (
            <p className="text-sm text-muted-foreground">
              {platform ? `${PLATFORM_LABEL[platform]} video` : "Paste a full TikTok, Instagram or YouTube link."}
            </p>
          )}
        </form>
        {videos.isError && <p role="alert" className="mt-4 text-sm text-destructive">Couldn't load your videos.</p>}
        {videos.data?.length === 0 && <p className="mt-4 text-sm text-muted-foreground">No videos yet.</p>}
        <ul className="mt-4 divide-y divide-border">
          {videos.data?.map((v) => (
            <li key={v.id} className="py-3">
              <div className="flex items-start justify-between gap-3">
                <a href={v.url} target="_blank" rel="noopener noreferrer" className="min-w-0 break-all text-sm text-brand-deep underline">{v.url}</a>
                <Badge variant="outline" className="shrink-0">{STATUS_LABEL[v.status] ?? v.status}</Badge>
              </div>
              {v.admin_note && <p className="mt-1 text-sm text-muted-foreground">Note: {v.admin_note}</p>}
            </li>
          ))}
        </ul>
      </SectionCard>

      <SectionCard title="How it works">
        <ProgrammeRules />
      </SectionCard>
      <SectionCard title="Terms and brief">
        <Link to="/partners/terms" className="inline-flex min-h-11 items-center text-sm text-brand-deep underline">
          Read the partner terms and brief
        </Link>
      </SectionCard>
    </div>
  );
}
