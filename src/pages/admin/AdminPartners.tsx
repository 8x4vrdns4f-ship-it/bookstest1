import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import PageHeader from "@/components/app/PageHeader";
import SectionCard from "@/components/app/SectionCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import PartnerMoneyTab from "@/components/admin/PartnerMoneyTab";
import { usePartnerRoles } from "@/hooks/usePartner";
import { callPartner } from "@/lib/partnerApi";
import { PARTNER_CONFIG } from "../../../supabase/functions/_shared/partner-config";
import { canDoAction } from "../../../supabase/functions/_shared/partner-rules";

const PAGE = 50;
const KEY = "admin-partners";
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");

function useAction(success: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => callPartner<{ emailSent?: boolean }>("partner-admin", body),
    onSuccess: (data) => {
      if (data.emailSent === false) toast.warning(`${success}, but the email didn't send.`);
      else toast.success(success);
      queryClient.invalidateQueries({ queryKey: [KEY] });
      queryClient.invalidateQueries({ queryKey: ["partner-live"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

function Confirm({ trigger, title, text, action, onConfirm }: {
  trigger: React.ReactNode; title: string; text: string; action: string; onConfirm: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{text}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function LiveSwitch() {
  const action = useAction("Saved");
  const [next, setNext] = useState<boolean | null>(null);
  const live = useQuery({
    queryKey: [KEY, "live"],
    queryFn: async () => {
      const { data, error } = await supabase.from("partner_settings").select("live").maybeSingle();
      if (error) throw error;
      return data?.live === true;
    },
  });
  return (
    <SectionCard title="Partner programme live" description="While off, only admins can see the partner pages and no clicks or sign-ups are recorded.">
      <div className="flex items-center gap-3">
        <Switch checked={live.data === true} disabled={!live.isSuccess || action.isPending} onCheckedChange={setNext} aria-label="Partner programme live" />
        <span className="text-sm font-medium">{live.isError ? "Couldn't load" : live.data ? "On" : "Off"}</span>
      </div>
      <AlertDialog open={next !== null} onOpenChange={(o) => !o && setNext(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{next ? "Switch the partner programme on?" : "Switch the partner programme off?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {next ? "The partner pages, referral links and sign-up box become visible to everyone." : "Partner pages are hidden and new clicks and sign-ups stop counting."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => action.mutate({ action: "set_live", live: next })}>{next ? "Switch on" : "Switch off"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SectionCard>
  );
}

function Managers() {
  const [email, setEmail] = useState("");
  const add = useAction("Partner manager added");
  const remove = useAction("Partner manager removed");
  const managers = useQuery({
    queryKey: [KEY, "managers"],
    queryFn: async () => (await callPartner<{ managers: { user_id: string; email: string }[] }>("partner-admin", { action: "list_managers" })).managers,
  });
  return (
    <SectionCard
      title="Partner managers"
      description="They can decide applications and review videos, and see nothing else in Admin. They sign in and open booksuite.online/admin/partners."
    >
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => { e.preventDefault(); add.mutate({ action: "add_manager", email: email.trim() }, { onSuccess: () => setEmail("") }); }}
      >
        <Input type="email" required aria-label="Email of an existing BookSuite login" placeholder="Email of an existing BookSuite login" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Button type="submit" className="min-h-11" disabled={add.isPending}>Add manager</Button>
      </form>
      {managers.isError && <p role="alert" className="mt-3 text-sm text-destructive">Couldn't load managers.</p>}
      {managers.data?.length === 0 && <p className="mt-3 text-sm text-muted-foreground">No partner managers yet.</p>}
      <ul className="mt-2 divide-y divide-border">
        {managers.data?.map((m) => (
          <li key={m.user_id} className="flex items-center justify-between gap-3 py-2">
            <span className="min-w-0 break-all text-sm">{m.email}</span>
            <Confirm
              trigger={<Button variant="ghost" size="sm" className="min-h-11">Remove</Button>}
              title="Remove this partner manager?" text={`${m.email} will no longer see Partners.`} action="Remove"
              onConfirm={() => remove.mutate({ action: "remove_manager", userId: m.user_id })}
            />
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

const useList = (status: "pending" | "accepted", page: number) =>
  useQuery({
    queryKey: [KEY, status, page],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("partner_admin_list", { _status: status, _limit: PAGE, _offset: page * PAGE });
      if (error) throw error;
      return data;
    },
  });

function Pager({ page, total, onPage }: { page: number; total: number; onPage: (p: number) => void }) {
  if (total <= PAGE && page === 0) return null;
  return (
    <div className="flex items-center justify-between gap-3">
      <Button variant="outline" disabled={page === 0} onClick={() => onPage(page - 1)}>Previous</Button>
      <span className="text-sm text-muted-foreground">Page {page + 1}</span>
      <Button variant="outline" disabled={(page + 1) * PAGE >= total} onClick={() => onPage(page + 1)}>Next</Button>
    </div>
  );
}

const Status = ({ loading, error, empty }: { loading: boolean; error: boolean; empty?: string }) => (
  <>
    {loading && <p className="text-muted-foreground">Loading…</p>}
    {error && <p role="alert" className="text-destructive">Couldn't load. Please refresh.</p>}
    {empty && <SectionCard><p className="text-sm text-muted-foreground">{empty}</p></SectionCard>}
  </>
);

const PROFILE_URL = {
  tiktok: (h: string) => `https://www.tiktok.com/@${h}`,
  instagram: (h: string) => `https://www.instagram.com/${h}`,
  youtube: (h: string) => `https://www.youtube.com/@${h}`,
};
const PLATFORM_LABEL = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" };

function Applications({ page, onPage }: { page: number; onPage: (p: number) => void }) {
  const list = useList("pending", page);
  const decide = useAction("Done");
  return (
    <div className="space-y-4">
      <Status loading={list.isLoading} error={list.isError} empty={list.data?.length === 0 ? "No applications waiting." : undefined} />
      {list.data?.map((a) => (
        <SectionCard key={a.id} title={a.display_name || a.email} description={`${a.email} · applied ${day(a.applied_at)}`}>
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap gap-x-4">
              {(["tiktok", "instagram", "youtube"] as const).filter((k) => a[k]).map((k) => (
                <a key={k} href={PROFILE_URL[k](a[k])} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-brand-deep underline">
                  {PLATFORM_LABEL[k]}: @{a[k]}
                </a>
              ))}
            </div>
            <p>{Number(a.follower_count ?? 0).toLocaleString("en-GB")} followers · {a.niche}</p>
            {a.note && <p className="whitespace-pre-wrap text-muted-foreground">{a.note}</p>}
            <div className="flex flex-wrap gap-2">
              <Confirm
                trigger={<Button className="min-h-11" disabled={decide.isPending}>Accept</Button>}
                title="Accept this creator?" text={`We email them and start their ${PARTNER_CONFIG.demoDays}-day free demo.`} action="Accept"
                onConfirm={() => decide.mutate({ action: "decide", partnerId: a.id, accept: true })}
              />
              <Confirm
                trigger={<Button variant="outline" className="min-h-11" disabled={decide.isPending}>Decline</Button>}
                title="Decline this application?" text="We email them a short, polite note. This can't be undone." action="Decline"
                onConfirm={() => decide.mutate({ action: "decide", partnerId: a.id, accept: false })}
              />
            </div>
          </div>
        </SectionCard>
      ))}
      <Pager page={page} total={Number(list.data?.[0]?.total_count ?? 0)} onPage={onPage} />
    </div>
  );
}

function Videos({ page, onPage, all, onAll }: { page: number; onPage: (p: number) => void; all: boolean; onAll: (a: boolean) => void }) {
  const review = useAction("Saved");
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const list = useQuery({
    queryKey: [KEY, "videos", all, page],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("partner_admin_videos", {
        _status: all ? undefined : "waiting", _limit: PAGE, _offset: page * PAGE,
      });
      if (error) throw error;
      return data;
    },
  });
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Button size="sm" className="min-h-11" variant={all ? "outline" : "default"} onClick={() => onAll(false)}>Waiting for review</Button>
        <Button size="sm" className="min-h-11" variant={all ? "default" : "outline"} onClick={() => onAll(true)}>All videos</Button>
      </div>
      <Status loading={list.isLoading} error={list.isError} empty={list.data?.length === 0 ? "No videos here." : undefined} />
      {list.data?.map((v) => (
        <SectionCard key={v.id} title={`${v.display_name || v.email} · ${v.code}`} description={`Sent ${day(v.created_at)}`}
          actions={<Badge variant="outline">{v.status === "waiting" ? "Waiting for review" : v.status === "approved" ? "Approved" : "Changes needed"}</Badge>}>
          <div className="space-y-3 text-sm">
            <a href={v.url} target="_blank" rel="noopener noreferrer" className="break-all text-brand-deep underline">{v.url}</a>
            {v.admin_note && <p className="text-muted-foreground">Note: {v.admin_note}</p>}
            {noteFor === v.id ? (
              <div className="space-y-2">
                <Textarea aria-label="What needs changing" maxLength={500} placeholder="What needs changing?" value={note} onChange={(e) => setNote(e.target.value)} />
                <div className="flex gap-2">
                  <Button className="min-h-11" disabled={!note.trim() || review.isPending}
                    onClick={() => review.mutate({ action: "review_video", videoId: v.id, status: "changes", note: note.trim() }, { onSuccess: () => { setNoteFor(null); setNote(""); } })}>
                    Send
                  </Button>
                  <Button variant="ghost" className="min-h-11" onClick={() => setNoteFor(null)}>Cancel</Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button className="min-h-11" disabled={review.isPending || v.status === "approved"}
                  onClick={() => review.mutate({ action: "review_video", videoId: v.id, status: "approved" })}>
                  Approve
                </Button>
                <Button variant="outline" className="min-h-11" onClick={() => { setNoteFor(v.id); setNote(""); }}>Request changes</Button>
              </div>
            )}
          </div>
        </SectionCard>
      ))}
      <Pager page={page} total={Number(list.data?.[0]?.total_count ?? 0)} onPage={onPage} />
    </div>
  );
}

function PartnerList({ page, onPage }: { page: number; onPage: (p: number) => void }) {
  const list = useList("accepted", page);
  return (
    <div className="space-y-4">
      <Status loading={list.isLoading} error={list.isError} empty={list.data?.length === 0 ? "No partners yet." : undefined} />
      {!!list.data?.length && (
        <SectionCard>
          <ul className="divide-y divide-border">
            {list.data.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 py-3 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <p className="font-medium">{p.display_name || p.email}</p>
                  <p className="break-all text-sm text-muted-foreground">
                    {p.email} · {p.kind === "creator" ? "Creator" : "Business"} · <span className="font-mono">{p.code}</span>
                    {p.demo_ends_at ? ` · demo ${new Date(p.demo_ends_at) > new Date() ? "ends" : "ended"} ${day(p.demo_ends_at)}` : ""}
                  </p>
                </div>
                <p className="shrink-0 text-sm">{Number(p.clicks)} clicks · {Number(p.signups)} sign-ups</p>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}
      <Pager page={page} total={Number(list.data?.[0]?.total_count ?? 0)} onPage={onPage} />
    </div>
  );
}

const TABS = [["applications", "Applications"], ["videos", "Videos"], ["partners", "Partners"]] as const;

export default function AdminPartners() {
  const { isAdmin, isManager } = usePartnerRoles();
  const seesMoney = canDoAction("view_money", { isAdmin, isManager });
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") ?? "applications";
  const page = Math.max(0, Number(params.get("page")) || 0);
  const all = params.get("all") === "1";
  const set = (next: Record<string, string>) => setParams(next, { replace: true });
  const onPage = (p: number) => set({ tab, ...(all ? { all: "1" } : {}), page: String(p) });

  return (
    <div className="space-y-6">
      <PageHeader title="Partners" description="Creator applications, videos and partner sign-ups." />
      {isAdmin && (
        <>
          <LiveSwitch />
          <Managers />
        </>
      )}
      <div className="flex gap-2 overflow-x-auto">
        {[...TABS, ...(seesMoney ? [["money", "Money"] as const] : [])].map(([value, label]) => (
          <Button key={value} className="min-h-11" variant={tab === value ? "default" : "outline"} aria-pressed={tab === value} onClick={() => set({ tab: value })}>
            {label}
          </Button>
        ))}
      </div>
      {tab === "money" && seesMoney ? (
        <PartnerMoneyTab page={page} onPage={onPage} />
      ) : tab === "videos" ? (
        <Videos page={page} onPage={onPage} all={all} onAll={(a) => set({ tab: "videos", ...(a ? { all: "1" } : {}) })} />
      ) : tab === "partners" ? (
        <PartnerList page={page} onPage={onPage} />
      ) : (
        <Applications page={page} onPage={onPage} />
      )}
    </div>
  );
}
