import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, Users } from "lucide-react";
import SectionCard from "@/components/app/SectionCard";
import EmptyState from "@/components/app/EmptyState";
import ImportClientsDialog from "@/components/dashboard/ImportClientsDialog";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { format } from "date-fns";
import { useIsMobile } from "@/hooks/use-mobile";
import { clientVisits, type ClientBooking } from "@/lib/clientVisits";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";

const dateLabel = (date?: string, pattern = "d MMM") => date ? format(new Date(`${date}T12:00:00`), pattern) : "—";
const statusTone = (status: string) => status === "pending" ? "bg-warning/10 text-warning" : ["cancelled", "declined"].includes(status) ? "bg-muted text-muted-foreground" : "bg-success/10 text-success";

type Client = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
};

const ClientList = ({ userId }: { userId: string }) => {
  const [clients, setClients] = useState<Client[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const [params, setParams] = useSearchParams();
  const search = params.get("search") || "";
  const sort = params.get("sort") || "name";
  const setFilter = (key: string, value: string) => setParams(previous => { const next = new URLSearchParams(previous); next.set(key, value); return next; }, { replace: true });
  const [selected, setSelected] = useState<Client | null>(null);
  const [deleting, setDeleting] = useState<Client | null>(null);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ name: "", email: "", phone: "", notes: "" });
  const isMobile = useIsMobile();
  const today = format(new Date(), "yyyy-MM-dd");
  const { data: bookings = [], isPending: visitsLoading, error: visitsError } = useQuery({
    queryKey: ["client-booking-history", userId],
    queryFn: async () => {
      const rows: ClientBooking[] = [];
      // Fetch once for the page, continuing past the Data API response cap.
      for (;;) {
        const { data, error } = await supabase.from("bookings")
          .select("client_email, client_name, booking_date, booking_time, status, service")
          .eq("user_id", userId).order("id").range(rows.length, rows.length + 999);
        if (error) throw error;
        if (!data?.length) break;
        rows.push(...data);
      }
      return rows;
    },
  });
  const enriched = useMemo(() => clients.map(client => ({ ...client, stats: clientVisits(client, bookings, today) })), [clients, bookings, today]);
  const visible = enriched.filter(c => [c.name, c.email, c.phone].some(value => value?.toLowerCase().includes(search.toLowerCase())))
    .sort((a, b) => (sort === "visits" ? b.stats.visits - a.stats.visits : sort === "last" ? (b.stats.last || "").localeCompare(a.stats.last || "") : 0) || a.name.localeCompare(b.name));
  const selectedStats = selected ? clientVisits(selected, bookings, today) : null;
  const showClient = (client: Client) => { setSelected(client); setEditing(false); setDraft({ name: client.name, email: client.email || "", phone: client.phone || "", notes: client.notes || "" }); };

  const [form, setForm] = useState({ name: "", email: "", phone: "", notes: "" });

  const fetchClients = async () => {
    const { data } = await supabase.from("clients").select("*").order("name");
    if (data) setClients(data);
  };

  useEffect(() => { fetchClients(); }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.from("clients").insert({
      name: form.name,
      email: form.email || null,
      phone: form.phone || null,
      notes: form.notes || null,
      user_id: userId,
    });
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Client added!" });
      setOpen(false);
      setForm({ name: "", email: "", phone: "", notes: "" });
      fetchClients();
    }
    setLoading(false);
  };

  const handleDelete = async (id: string) => {
    setSaving(true);
    try {
      const { error } = await supabase.from("clients").delete().eq("id", id);
      if (error) throw error;
      toast({ title: "Client deleted" });
      setDeleting(null);
      if (selected?.id === id) setSelected(null);
      await fetchClients();
    } catch (error) {
      toast({ title: "Could not delete client", description: error && typeof error === "object" && "message" in error ? String(error.message) : "Please try again.", variant: "destructive" });
    } finally { setSaving(false); }
  };

  const handleEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    const values = { name: draft.name.trim(), email: draft.email || null, phone: draft.phone || null, notes: draft.notes || null };
    try {
      const { error } = await supabase.from("clients").update(values).eq("id", selected.id);
      if (error) throw error;
      setSelected({ ...selected, ...values });
      setEditing(false);
      toast({ title: "Client updated" });
      await fetchClients();
    } catch (error) {
      toast({ title: "Could not update client", description: error && typeof error === "object" && "message" in error ? String(error.message) : "Please try again.", variant: "destructive" });
    } finally { setSaving(false); }
  };

  return (
    <>
    <SectionCard
      className="[&>div:first-child]:flex-col sm:[&>div:first-child]:flex-row"
      icon={<Users size={18} />}
      title="Clients"
      description="Your customer contact list."
      actions={
        <div className="flex items-center gap-2">
        <ImportClientsDialog userId={userId} onImported={fetchClients} />
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" variant="premium" className="gap-1">
              <Plus size={14} /> Add Client
            </Button>
          </DialogTrigger>
          <DialogContent className="bg-card border-border text-foreground">
            <DialogHeader>
              <DialogTitle>New Client</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleAdd} className="space-y-3">
              <div className="space-y-1">
                <Label>Name</Label>
                <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="bg-secondary border-border" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Email</Label>
                  <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="bg-secondary border-border" />
                </div>
                <div className="space-y-1">
                  <Label>Phone</Label>
                  <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="bg-secondary border-border" />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Notes</Label>
                <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="bg-secondary border-border" rows={2} />
              </div>
              <Button type="submit" disabled={loading} variant="premium" className="w-full">
                {loading ? "Adding..." : "Add Client"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
        </div>
      }
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center mb-4">
        <Input aria-label="Search clients" placeholder="Search name, email or phone" value={search} onChange={e => setFilter("search", e.target.value)} className="sm:flex-1" />
        <Select value={sort} onValueChange={value => setFilter("sort", value)}>
          <SelectTrigger aria-label="Sort clients" className="sm:w-44"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="name">Name A–Z</SelectItem><SelectItem value="visits">Most visits</SelectItem><SelectItem value="last">Last visit</SelectItem></SelectContent>
        </Select>
      </div>
      <p className="text-sm text-muted-foreground mb-3">{visible.length} clients</p>
      {visitsError && <p role="alert" className="text-sm text-destructive mb-3">Could not load visit history. Please reload to try again.</p>}
      {clients.length === 0 ? <EmptyState icon={<Users size={20} />} title="No clients yet" description="Add clients manually or they'll appear here automatically when they book." /> : visible.length === 0 ? <p className="py-8 text-center text-muted-foreground">No clients match your search.</p> : (
        <div className="space-y-2">
          <div className="hidden md:grid grid-cols-[1.4fr_1.5fr_.6fr_.8fr_.9fr_auto] gap-3 px-3 text-xs font-semibold text-muted-foreground pb-2" aria-hidden="true">
            <span>Name</span><span>Contact</span><span>Visits</span><span>Last visit</span><span>Next</span><span>Actions</span>
          </div>
          {visible.map(c => (
            <div key={c.id} className="grid md:grid-cols-[1.4fr_1.5fr_.6fr_.8fr_.9fr_auto] gap-3 items-center p-3 rounded-xl border border-border hover:bg-muted/30 cursor-pointer" onClick={() => showClient(c)}>
              <button className="flex gap-3 items-center min-w-0 text-left rounded focus-visible:ring-2 focus-visible:ring-ring" onClick={e => { e.stopPropagation(); showClient(c); }} aria-label={`View ${c.name}`}>
                <span className="w-9 h-9 shrink-0 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-semibold">{c.name.trim().split(/\s+/).map(part => part[0]).slice(0, 2).join("").toUpperCase()}</span>
                <span className="font-semibold text-sm truncate">{c.name}</span>
              </button>
              <div className="text-xs text-muted-foreground min-w-0 break-words"><p>{c.email || "No email"}</p><p>{c.phone || "No phone"}</p></div>
              <span className="hidden md:block text-sm">{visitsLoading || visitsError ? "—" : c.stats.visits}</span>
              <span className="hidden md:block text-sm">{visitsLoading || visitsError ? "—" : dateLabel(c.stats.last)}</span>
              <span className="hidden md:block text-sm">{visitsLoading || visitsError ? "—" : dateLabel(c.stats.next, "EEE d MMM")}</span>
              <div className="md:hidden text-xs text-muted-foreground">{visitsLoading ? "Loading visits…" : visitsError ? "Visit history unavailable" : <><p>{c.stats.visits} visits · last visit {dateLabel(c.stats.last)}</p>{c.stats.next && <p>Next: {dateLabel(c.stats.next, "EEE d MMM")}</p>}</>}</div>
              <div className="flex gap-2" onClick={e => e.stopPropagation()}>
                <Button variant="outline" className="min-h-11 md:min-h-0 md:h-8 flex-1 md:hidden" onClick={() => showClient(c)}>View</Button>
                <Button aria-label="Delete client" variant="ghost" size="icon" className="min-h-11 min-w-11 md:min-h-0 md:min-w-0 md:h-8 md:w-8 text-muted-foreground hover:text-destructive" onClick={() => setDeleting(c)}><Trash2 size={16} /></Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
    <AlertDialog open={!!deleting} onOpenChange={value => !value && !saving && setDeleting(null)}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle><AlertDialogDescription>Their past bookings stay.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={saving}>Cancel</AlertDialogCancel><Button variant="destructive" disabled={saving} onClick={() => deleting && handleDelete(deleting.id)}>{saving ? "Deleting…" : "Delete"}</Button></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    <Sheet open={!!selected} onOpenChange={value => !value && setSelected(null)}>
      <SheetContent side={isMobile ? "bottom" : "right"} className={isMobile ? "max-h-[90dvh] overflow-y-auto rounded-t-xl" : "w-full sm:max-w-lg overflow-y-auto"}>
        <SheetHeader><SheetTitle>{selected?.name}</SheetTitle><SheetDescription>Contact details and booking history</SheetDescription></SheetHeader>
        {selected && <div className="space-y-5 mt-5">
          {editing ? <form onSubmit={handleEdit} className="space-y-3">
            {(["name", "email", "phone", "notes"] as const).map(key => <div key={key} className="space-y-1"><Label htmlFor={`client-${key}`} className="capitalize">{key}</Label>{key === "notes" ? <Textarea id={`client-${key}`} value={draft[key]} onChange={e => setDraft({ ...draft, [key]: e.target.value })} /> : <Input id={`client-${key}`} required={key === "name"} type={key === "email" ? "email" : "text"} value={draft[key]} onChange={e => setDraft({ ...draft, [key]: e.target.value })} />}</div>)}
            <div className="flex gap-2"><Button type="submit" disabled={saving} className="min-h-11">{saving ? "Saving…" : "Save changes"}</Button><Button type="button" variant="outline" onClick={() => setEditing(false)} className="min-h-11">Cancel</Button></div>
          </form> : <div className="space-y-2 text-sm break-words">
            {selected.email && <a className="block text-primary underline" href={`mailto:${selected.email}`}>{selected.email}</a>}
            {selected.phone && <a className="block text-primary underline" href={`tel:${selected.phone}`}>{selected.phone}</a>}
            <p className="whitespace-pre-wrap text-muted-foreground">{selected.notes || "No notes"}</p>
            <Button variant="outline" onClick={() => setEditing(true)} className="min-h-11">Edit</Button>
          </div>}
          {visitsLoading ? <p>Loading visits…</p> : visitsError ? <p className="text-destructive">Visit history unavailable</p> : <>
            <div className="rounded-lg bg-muted/40 p-3 text-sm"><p>{selectedStats?.visits} visits · last visit {dateLabel(selectedStats?.last)}</p>{selectedStats?.next && <p>Next: {dateLabel(selectedStats.next, "EEE d MMM")}</p>}</div>
            <h3 className="font-semibold">Booking history</h3>
            {!selectedStats?.history.length && <p className="text-sm text-muted-foreground">No bookings yet.</p>}
            <div className="space-y-2">{selectedStats?.history.slice(0, 20).map((b, index) => <div key={index} className="border border-border rounded-lg p-3 text-sm space-y-1"><p className="font-medium">{dateLabel(b.booking_date, "EEE d MMM yyyy")}{b.booking_time && ` · ${b.booking_time.slice(0, 5)}`}</p><div className="flex flex-wrap items-center justify-between gap-2"><span>{b.service}</span><span className={`rounded-full px-2 py-1 text-xs capitalize ${statusTone(b.status)}`}>{b.status}</span></div></div>)}</div>
          </>}
        </div>}
      </SheetContent>
    </Sheet>
    </>
  );
};

export default ClientList;
