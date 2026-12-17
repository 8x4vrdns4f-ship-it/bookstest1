import { DateField, NumberField, TimeField } from "@/components/ui/date-time-fields";
import { PUBLIC_SITE_URL } from "@/lib/publicUrl";
import { useEffect, useState, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { BOOKING_TABS, type BookingsTab, dayHeading, groupByDay, isUnassigned, tabBookings, tabCounts } from "@/lib/bookingsView";
import { ymd } from "@/lib/shiftsMath";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, Check, X, Search, UserCheck, ChevronRight, Calendar } from "lucide-react";
import BookingDetailDialog from "./BookingDetailDialog";
import { handleTierError } from "@/lib/tierError";
import { sendEmail, formatDate, formatTime } from "@/lib/sendEmail";
import { cancelBookingAsOwner, cancelToastText, hasPaymentRecord, chargedAmount, money, type PaymentFields } from "@/lib/bookingCancel";
import SectionCard from "@/components/app/SectionCard";
import EmptyState from "@/components/app/EmptyState";


type Booking = {
  id: string;
  client_name: string;
  client_email: string | null;
  service: string;
  booking_date: string;
  booking_time: string;
  duration_minutes: number;
  status: string;
  notes: string | null;
  confirmation_code: string | null;
  assigned_employee_id: string | null;
  refund_error?: string | null;
} & PaymentFields;

const statusStyle: Record<string, { pill: string; dot: string; label: string }> = {
  pending:    { pill: "text-warning bg-warning/10 border-warning/25",           dot: "bg-warning",     label: "Pending" },
  confirmed:  { pill: "text-success bg-success/10 border-success/25",           dot: "bg-success",     label: "Confirmed" },
  in_progress:{ pill: "text-primary bg-primary/10 border-primary/25",           dot: "bg-primary",     label: "In progress" },
  cancelled:  { pill: "text-destructive bg-destructive/10 border-destructive/25", dot: "bg-destructive", label: "Cancelled" },
  completed:  { pill: "text-muted-foreground bg-secondary/60 border-border",    dot: "bg-muted-foreground", label: "Completed" },
};

type Props = {
  userId: string;
  /** Dashboard home: upcoming only, 5 rows, no tabs. */
  compact?: boolean;
  /** Lets a page header open the "Add booking" dialog. */
  addOpen?: boolean;
  onAddOpenChange?: (open: boolean) => void;
};

const PAGE_SIZE = 30;

const BookingsList = ({ userId, compact, addOpen, onAddOpenChange }: Props) => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [employeesMap, setEmployeesMap] = useState<Record<string, string>>({});
  const [employeesList, setEmployeesList] = useState<{ id: string; name: string }[]>([]);
  const [businessName, setBusinessName] = useState<string>("");
  const [companyCode, setCompanyCode] = useState<string>("");
  const [currency, setCurrency] = useState<string>("GBP");
  const [retrying, setRetrying] = useState<string | null>(null);
  const [busyBookings, setBusyBookings] = useState<Set<string>>(new Set());
  const busyBookingsRef = useRef(new Set<string>());
  const [ownOpen, setOwnOpen] = useState(false);
  const open = addOpen ?? ownOpen;
  const setOpen = (v: boolean) => (onAddOpenChange ? onAddOpenChange(v) : setOwnOpen(v));
  const [params, setParams] = useSearchParams();
  const urlTab = params.get("view") as BookingsTab | null;
  const tab: BookingsTab = !compact && BOOKING_TABS.some((t) => t.id === urlTab) ? urlTab! : "upcoming";
  const [statusFilter, setStatusFilter] = useState("all");
  const [shown, setShown] = useState(PAGE_SIZE);
  const setTab = (t: BookingsTab) => {
    setShown(PAGE_SIZE);
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (t === "upcoming") next.delete("view"); else next.set("view", t);
      return next;
    }, { replace: true });
  };
  const today = ymd(new Date());
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [onlyUnassigned, setOnlyUnassigned] = useState(false);
  const [shiftsAll, setShiftsAll] = useState<{ employee_id: string; shift_date: string; start_time: string; end_time: string }[]>([]);
  const [leaves, setLeaves] = useState<{ employee_id: string; start_date: string; end_date: string }[]>([]);
  const [detail, setDetail] = useState<Booking | null>(null);
  const { toast } = useToast();

  const [form, setForm] = useState({
    client_name: "",
    client_email: "",
    service: "",
    booking_date: "",
    booking_time: "",
    duration_minutes: 60,
    notes: "",
  });

  const fetchBookings = async () => {
    const { data } = await supabase
      .from("bookings")
      .select("*")
      .order("booking_date", { ascending: true })
      .order("booking_time", { ascending: true });
    if (data) setBookings(data as Booking[]);
  };

  const fetchEmployees = async () => {
    const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    const [{ data }, sh, to] = await Promise.all([
      supabase.from("employees").select("id, name").eq("user_id", userId),
      supabase.from("employee_shifts").select("employee_id, shift_date, start_time, end_time").eq("user_id", userId).gte("shift_date", since).limit(5000),
      supabase.from("time_off_requests").select("employee_id, start_date, end_date").eq("user_id", userId).eq("status", "approved").gte("end_date", since),
    ]);
    const map: Record<string, string> = {};
    (data || []).forEach((e) => { map[e.id] = e.name; });
    setEmployeesMap(map);
    setEmployeesList((data || []).map((e) => ({ id: e.id, name: e.name })));
    setShiftsAll(sh.data || []);
    setLeaves(to.data || []);
  };

  useEffect(() => {
    fetchBookings();
    fetchEmployees();
    supabase.from("business_settings").select("business_name, company_code, currency").eq("user_id", userId).maybeSingle()
      .then(({ data }) => {
        if (data) { setBusinessName(data.business_name || ""); setCompanyCode(data.company_code || ""); setCurrency((data.currency || "GBP").toUpperCase()); }
      });

    const channel = supabase
      .channel(`bookings-list-changes-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, () => {
        fetchBookings();
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Keep open detail in sync with realtime updates
  useEffect(() => {
    if (!detail) return;
    const fresh = bookings.find((b) => b.id === detail.id);
    if (fresh && fresh !== detail) setDetail(fresh);
  }, [bookings, detail]);

  const hasStaff = employeesList.length > 0;
  const hasStatusFilter = tab === "past" || tab === "all";
  const counts = useMemo(() => tabCounts(bookings, today, hasStaff), [bookings, today, hasStaff]);
  const filtered = useMemo(() => {
    const q = search.trim().toUpperCase();
    let base = tabBookings(bookings, tab, today, hasStaff);
    if (onlyUnassigned) base = base.filter(isUnassigned);
    if (hasStatusFilter && statusFilter !== "all") base = base.filter((b) => b.status === statusFilter);
    if (!q) return base;
    return base.filter((b) =>
      (b.confirmation_code || "").toUpperCase().includes(q) ||
      b.client_name.toUpperCase().includes(q) ||
      (b.client_email || "").toUpperCase().includes(q)
    );
  }, [bookings, search, onlyUnassigned, tab, today, hasStaff, hasStatusFilter, statusFilter]);
  const visible = filtered.slice(0, compact ? 5 : shown);
  const dayTotals = useMemo(() => {
    const m: Record<string, number> = {};
    filtered.forEach((b) => { m[b.booking_date] = (m[b.booking_date] || 0) + 1; });
    return m;
  }, [filtered]);

  const availability = (empId: string, b: Booking) => {
    if (leaves.some((t) => t.employee_id === empId && t.start_date <= b.booking_date && t.end_date >= b.booking_date)) return "On holiday";
    const t = b.booking_time.slice(0, 5);
    const ok = shiftsAll.some((s) => s.employee_id === empId && s.shift_date === b.booking_date && s.start_time.slice(0, 5) <= t && s.end_time.slice(0, 5) > t);
    return ok ? "" : "Off";
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.from("bookings").insert({
      ...form,
      user_id: userId,
      client_email: form.client_email || null,
      notes: form.notes || null,
    });
    if (error) {
      if (!handleTierError(error)) toast({ title: "Error", description: error.message, variant: "destructive" });

    } else {
      toast({ title: "Booking added!" });
      setOpen(false);
      setForm({ client_name: "", client_email: "", service: "", booking_date: "", booking_time: "", duration_minutes: 60, notes: "" });
      fetchBookings();
    }
    setLoading(false);
  };

  const handleAssign = async (id: string, employeeId: string) => {
    const value = employeeId === "none" ? null : employeeId;
    const { error } = await supabase.from("bookings").update({ assigned_employee_id: value }).eq("id", id);
    if (error) toast({ title: "Could not assign", description: error.message, variant: "destructive" });
    else toast({ title: value ? "Staff assigned" : "Staff unassigned" });
  };

  const handleStatusChange = async (id: string, status: string) => {
    if (status === "cancelled") {
      const b = bookings.find((x) => x.id === id);
      if (!b) return;
      const r = await cancelBookingAsOwner(b, { currency });
      if (r.cancelledByUser) return;
      const t = cancelToastText(r, currency);
      toast({ title: t.title, description: t.description, variant: t.destructive ? "destructive" : undefined });
      fetchBookings();
      return;
    }
    const { error } = await supabase.from("bookings").update({ status }).eq("id", id);
    if (error) toast({ title: "Couldn't update", description: error.message, variant: "destructive" });
  };

  const handleRetryRefund = async (b: Booking) => {
    setRetrying(b.id);
    const { data, error } = await supabase.functions.invoke("refund-booking-deposit", { body: { booking_id: b.id } });
    setRetrying(null);
    if (error || !data?.ok) {
      toast({ title: "Refund failed again", description: "Please refund the client manually from your payments account.", variant: "destructive" });
    } else {
      toast({ title: "Refund sent", description: `${money(Number(data.amount ?? chargedAmount(b)), currency)} refunded.` });
    }
    fetchBookings();
  };

  const handleAccept = async (b: Booking) => {
    if (busyBookingsRef.current.has(b.id)) return;
    busyBookingsRef.current.add(b.id);
    setBusyBookings(new Set(busyBookingsRef.current));
    try {
    const { data: codeData, error: codeErr } = await supabase.rpc("generate_booking_code");
    if (codeErr || !codeData) {
      toast({ title: "Could not generate code", description: codeErr?.message, variant: "destructive" });
      return;
    }
    const { data: updated, error } = await supabase
      .from("bookings")
      .update({ status: "confirmed", confirmation_code: codeData })
      .eq("id", b.id)
      .eq("status", "pending")
      .select("id");
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      return;
    }
    if (!updated?.length) return;
    if (b.client_email) {
      const { data: checkInSettings } = await supabase.from("business_settings")
        .select("self_checkin_enabled, company_code").eq("user_id", userId).maybeSingle();
      const checkInUrl = checkInSettings?.company_code
        ? `${PUBLIC_SITE_URL}/kiosk/${checkInSettings.company_code}?code=${codeData}`
        : undefined;
      await sendEmail("booking-confirmed", b.client_email, `booking-confirm-${b.id}`, {
        businessName, clientName: b.client_name, service: b.service,
        date: formatDate(b.booking_date), time: formatTime(b.booking_time),
        confirmationCode: codeData, checkInUrl,
        selfCheckIn: !!checkInSettings?.self_checkin_enabled,
      }, userId);
    }
    toast({ title: `Accepted — code ${codeData}`, description: `Share with ${b.client_name}` });
    } finally {
      busyBookingsRef.current.delete(b.id);
      setBusyBookings(new Set(busyBookingsRef.current));
    }
  };

  const handleDecline = async (b: Booking) => {
    if (busyBookingsRef.current.has(b.id)) return;
    busyBookingsRef.current.add(b.id);
    setBusyBookings(new Set(busyBookingsRef.current));
    try {
    const r = await cancelBookingAsOwner(b, { mode: "decline", reason: "Declined by business", currency });
    if (r.cancelledByUser) return;
    const t = cancelToastText(r, currency);
    toast({ title: r.ok && !r.refunded && !r.refund_failed ? "Booking declined" : t.title, description: t.description, variant: t.destructive ? "destructive" : undefined });
    fetchBookings();
    } finally {
      busyBookingsRef.current.delete(b.id);
      setBusyBookings(new Set(busyBookingsRef.current));
    }
  };

  const handleDelete = async (b: Booking) => {
    if (hasPaymentRecord(b)) return;
    if (!window.confirm(`Are you sure? This permanently deletes ${b.client_name}'s booking.`)) return;
    const { error } = await supabase.from("bookings").delete().eq("id", b.id);
    if (error) toast({ title: "Couldn't delete", description: error.message, variant: "destructive" });
    else { toast({ title: "Booking deleted" }); fetchBookings(); }
  };

  return (
    <SectionCard
      icon={<Calendar size={18} />}
      title="Bookings"
      description="Manage incoming requests and confirmed sessions."
      actions={
        <Dialog open={open} onOpenChange={setOpen}>
          {!onAddOpenChange && (
            <DialogTrigger asChild>
              <Button size="sm" variant="premium" className="gap-1">
                <Plus size={14} /> Add Booking
              </Button>
            </DialogTrigger>
          )}
          <DialogContent className="bg-card border-border text-foreground">
            <DialogHeader>
              <DialogTitle>New Booking</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleAdd} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Client Name</Label>
                  <Input required value={form.client_name} onChange={(e) => setForm({ ...form, client_name: e.target.value })} className="bg-secondary border-border" />
                </div>
                <div className="space-y-1">
                  <Label>Email</Label>
                  <Input type="email" value={form.client_email} onChange={(e) => setForm({ ...form, client_email: e.target.value })} className="bg-secondary border-border" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label>Service</Label>
                  <Input required value={form.service} onChange={(e) => setForm({ ...form, service: e.target.value })} className="bg-secondary border-border" />
                </div>
                <div className="space-y-1">
                  <Label>Date</Label>
                  <DateField required value={form.booking_date} onChange={(e) => setForm({ ...form, booking_date: e.target.value })} className="bg-secondary border-border" />
                </div>
                <div className="space-y-1">
                  <Label>Time</Label>
                  <TimeField required value={form.booking_time} onChange={(e) => setForm({ ...form, booking_time: e.target.value })} className="bg-secondary border-border" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Duration (min)</Label>
                  <NumberField min={15} value={form.duration_minutes} onChange={(e) => setForm({ ...form, duration_minutes: Number(e.target.value) })} className="bg-secondary border-border" />
                </div>
                <div className="space-y-1">
                  <Label>Notes</Label>
                  <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="bg-secondary border-border" rows={1} />
                </div>
              </div>
              <Button type="submit" disabled={loading} variant="premium" className="w-full">
                {loading ? "Adding..." : "Add Booking"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      }
    >
      {!compact && (
        <div role="tablist" aria-label="Booking views" className="flex gap-1.5 overflow-x-auto pb-1 mb-3 -mx-1 px-1">
          {BOOKING_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3.5 min-h-11 sm:min-h-0 sm:h-9 text-sm font-medium transition-colors ${
                tab === t.id
                  ? "bg-primary/10 border-primary/30 text-primary"
                  : "bg-transparent border-border text-muted-foreground hover:text-foreground hover:bg-secondary/60"
              }`}
            >
              {t.label}
              <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${
                t.id === "action" && counts.action > 0 ? "bg-warning/15 text-warning" : "bg-secondary text-muted-foreground"
              }`}>{counts[t.id]}</span>
            </button>
          ))}
        </div>
      )}

      {/* Search and filters */}
      <div className="flex flex-wrap gap-2 mb-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by code, name, or email…"
            className="pl-9 bg-secondary border-border h-9 text-sm"
          />
        </div>
        {hasStatusFilter && (
          <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setShown(PAGE_SIZE); }}>
            <SelectTrigger aria-label="Filter by status" className="w-[150px] h-9 text-sm bg-secondary border-border">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-card border-border">
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="confirmed">Confirmed</SelectItem>
              <SelectItem value="in_progress">In progress</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
              <SelectItem value="declined">Declined</SelectItem>
            </SelectContent>
          </Select>
        )}
        {hasStaff && (
          <Button type="button" size="sm" variant={onlyUnassigned ? "default" : "outline"} className="h-9" onClick={() => setOnlyUnassigned((v) => !v)}>
            Unassigned ({bookings.filter(isUnassigned).length})
          </Button>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Calendar size={20} />}
          title={search ? "No bookings match your search" : bookings.length === 0 ? "No bookings yet" : tab === "upcoming" ? "Nothing coming up" : tab === "today" ? "No bookings today" : tab === "action" ? "Nothing needs you right now" : "No bookings here"}
          description={search ? "Try a different code, name, or email." : bookings.length === 0 ? "Add one manually or share your calendar widget to start receiving bookings." : "Bookings will show here as they come in."}
        />
      ) : (
        <div className="space-y-5">
          {groupByDay(visible).map((group) => (
            <section key={group.date} aria-label={dayHeading(group.date, today)}>
              <div className="flex items-baseline gap-2 mb-2 px-0.5">
                <h3 className="text-[13px] font-semibold text-foreground">{dayHeading(group.date, today)}</h3>
                <span className="text-[12px] text-muted-foreground">
                  {dayTotals[group.date]} {dayTotals[group.date] === 1 ? "booking" : "bookings"}
                </span>
              </div>
              <div className="space-y-1.5">
                {group.items.map((b) => {
                  const st = statusStyle[b.status] || statusStyle.pending;
                  return (
            <div
              key={b.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-2 p-3.5 rounded-xl bg-secondary/30 border border-border/70 hover:border-primary/40 hover:bg-secondary/50 transition-colors cursor-pointer"
              onClick={() => setDetail(b)}
            >
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-semibold text-foreground tracking-tight mb-1">
                  <span className="tabular-nums">{b.booking_time.slice(0, 5)}</span> · {b.service} · {b.duration_minutes} min
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[13px] text-foreground">{b.client_name}</span>
                  <span className={`status-pill ${st.pill}`}>
                    <span className={`status-dot ${st.dot}`} />
                    {st.label}
                  </span>
                  {b.confirmation_code && (
                    <Badge variant="outline" className="bg-primary/10 text-primary border-primary/25 font-mono text-[10px] tracking-wider">
                      {b.confirmation_code}
                    </Badge>
                  )}
                  {b.payment_status === "refund_failed" && (
                    <Badge variant="outline" className="bg-destructive/15 text-destructive border-destructive/40 text-[10px]" title={b.refund_error || undefined}>
                      Refund failed
                    </Badge>
                  )}
                  {(b.payment_status === "disputed" || b.payment_status === "dispute_lost") && (
                    <Badge variant="outline" className="bg-destructive/15 text-destructive border-destructive/40 text-[10px]">
                      {b.payment_status === "disputed" ? "Disputed" : "Chargeback lost"}
                    </Badge>
                  )}
                  {b.payment_status === "refund_processing" && (
                    <Badge variant="outline" className="bg-primary/10 text-primary border-primary/25 text-[10px]">
                      Refund processing…
                    </Badge>
                  )}
                  {b.assigned_employee_id && employeesMap[b.assigned_employee_id] && (
                    <Badge variant="outline" className="bg-secondary/60 text-muted-foreground border-border gap-1 text-[10px]">
                      <UserCheck size={10} /> {employeesMap[b.assigned_employee_id]}
                    </Badge>
                  )}
                </div>
                {b.client_email && <p className="text-[12px] text-muted-foreground mt-1 truncate">{b.client_email}</p>}
              </div>
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-1 w-full sm:w-auto" onClick={(e) => e.stopPropagation()}>
                {b.status === "pending" ? (
                  <>
                    <Button size="sm" disabled={busyBookings.has(b.id)} onClick={() => handleAccept(b)} className="h-11 sm:h-8 flex-1 sm:flex-none gap-1 bg-success text-success-foreground hover:bg-success/90">
                      <Check size={14} /> Accept
                    </Button>
                    <Button size="sm" variant="outline" disabled={busyBookings.has(b.id)} onClick={() => handleDecline(b)} className="h-11 sm:h-8 flex-1 sm:flex-none gap-1 border-destructive/40 text-destructive hover:bg-destructive/10">
                      <X size={14} /> Decline
                    </Button>
                  </>
                ) : (
                  <Select value={b.status} onValueChange={(val) => handleStatusChange(b.id, val)}>
                    <SelectTrigger className="flex-1 min-w-[100px] sm:flex-none sm:w-[120px] h-11 sm:h-8 text-xs bg-secondary border-border">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-card border-border">
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="confirmed">Confirmed</SelectItem>
                      <SelectItem value="in_progress">In Progress</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                      <SelectItem value="cancelled">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                )}
                {employeesList.length > 0 && (
                  <Select value={b.assigned_employee_id || "none"} onValueChange={(val) => handleAssign(b.id, val)}>
                    <SelectTrigger className={`flex-1 min-w-[110px] sm:flex-none sm:w-[150px] h-11 sm:h-8 text-xs bg-secondary border-border ${!b.assigned_employee_id ? "text-warning border-warning/40" : ""}`}>
                      <SelectValue placeholder="Assign staff" />
                    </SelectTrigger>
                    <SelectContent className="bg-card border-border">
                      <SelectItem value="none">Unassigned</SelectItem>
                      {[...employeesList]
                        .map((e) => ({ e, s: availability(e.id, b) }))
                        .sort((x, y) => Number(y.s === "") - Number(x.s === ""))
                        .map(({ e, s }) => (
                          <SelectItem key={e.id} value={e.id}>{e.name}{s ? ` · ${s}` : " · Working"}</SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                )}
                {b.payment_status === "refund_failed" && (
                  <Button size="sm" variant="outline" disabled={retrying === b.id} onClick={() => handleRetryRefund(b)} className="h-11 sm:h-8 flex-1 sm:flex-none border-destructive/40 text-destructive hover:bg-destructive/10">
                    {retrying === b.id ? "Retrying…" : "Retry refund"}
                  </Button>
                )}
                {!hasPaymentRecord(b) && (
                  <Button variant="ghost" size="icon" aria-label="Delete booking" className="h-11 w-11 sm:h-8 sm:w-8 shrink-0 text-muted-foreground hover:text-destructive" onClick={() => handleDelete(b)}>
                    <Trash2 size={14} />
                  </Button>
                )}
                <ChevronRight size={14} className="text-muted-foreground hidden sm:block" />
              </div>
            </div>
                  );
                })}
              </div>
            </section>
          ))}
          {!compact && filtered.length > visible.length && (
            <Button type="button" variant="outline" className="w-full min-h-11 sm:min-h-0" onClick={() => setShown((n) => n + PAGE_SIZE)}>
              Show more ({filtered.length - visible.length} more)
            </Button>
          )}
        </div>
      )}

      <BookingDetailDialog
        booking={detail}
        open={!!detail}
        onOpenChange={(o) => !o && setDetail(null)}
        ownerId={userId}
        currency={currency}
        onChanged={() => { fetchBookings(); setDetail(null); }}
      />
    </SectionCard>
  );
};

export default BookingsList;
