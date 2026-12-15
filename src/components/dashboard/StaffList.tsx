import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Activity, CalendarDays, Clock, Copy, Link2, Mail, Phone, Search, Send, User, Users } from "lucide-react";
import { DateField } from "@/components/ui/date-time-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { buildInviteUrl, sendEmployeeInvite } from "@/lib/employeeInvite";
import AddEmployeeDialog from "./AddEmployeeDialog";
import EmployeeActionsDialog, { type StaffMember, type DerivedStatus } from "./EmployeeActionsDialog";
import EmployeeProfileDialog from "./EmployeeProfileDialog";
import EmptyState from "@/components/app/EmptyState";
import ListSkeleton from "@/components/app/ListSkeleton";

interface Employee {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  position: string | null;
  manual_status: string | null;
  manual_status_date: string | null;
  auth_user_id: string | null;
}

interface Shift {
  employee_id: string;
  start_time: string;
  end_time: string;
}

interface BookingSlot {
  assigned_employee_id: string | null;
  booking_time: string;
  duration_minutes: number;
  status: string;
}

type DisplayStatus = DerivedStatus | "off" | "invited";
type Filter = "all" | "working" | "free" | "unavailable";
type TeamRow = { employee: Employee; member: StaffMember; shift?: Shift; displayStatus: DisplayStatus };

const todayStr = () => new Date().toISOString().split("T")[0];
const statusStyles: Record<DisplayStatus, { label: string; className: string }> = {
  in_progress: { label: "In booking", className: "text-primary bg-primary/10" },
  free: { label: "Free", className: "text-success bg-success/10" },
  unavailable: { label: "Unavailable", className: "text-destructive bg-destructive/10" },
  off: { label: "Off today", className: "text-muted-foreground bg-muted/50" },
  invited: { label: "Invited", className: "text-warning bg-warning/10" },
};

const StaffList = ({
  userId,
  canAdd,
  refreshKey,
  pendingTimeOff,
  onPendingTimeOffClick,
  timeOffRequests,
}: {
  userId: string;
  canAdd: boolean;
  refreshKey: number;
  pendingTimeOff: number;
  onPendingTimeOffClick: () => void;
  timeOffRequests: ReactNode;
}) => {
  const [date, setDate] = useState<string>(todayStr());
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [bookings, setBookings] = useState<BookingSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<StaffMember | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [business, setBusiness] = useState<{ name: string; code: string } | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    const timer = setInterval(() => setTick((value) => value + 1), 60000);
    return () => clearInterval(timer);
  }, []);

  const load = async () => {
    setLoading(true);
    const [empRes, shiftRes, bkRes, bsRes] = await Promise.all([
      supabase.from("employees").select("id, name, email, phone, position, manual_status, manual_status_date, auth_user_id").eq("user_id", userId).order("name"),
      supabase.from("employee_shifts").select("employee_id, start_time, end_time").eq("user_id", userId).eq("shift_date", date),
      supabase.from("bookings").select("assigned_employee_id, booking_time, duration_minutes, status").eq("user_id", userId).eq("booking_date", date),
      supabase.from("business_settings").select("business_name, company_code").eq("user_id", userId).maybeSingle(),
    ]);
    setEmployees((empRes.data as Employee[]) || []);
    setShifts((shiftRes.data as Shift[]) || []);
    setBookings((bkRes.data as BookingSlot[]) || []);
    setBusiness(bsRes.data ? { name: bsRes.data.business_name || "", code: bsRes.data.company_code || "" } : null);
    setLoading(false);
  };

  useEffect(() => { load(); }, [userId, date, refreshKey]);

  const rows = useMemo<TeamRow[]>(() => {
    void tick;
    const isToday = date === todayStr();
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const shiftByEmp = new Map(shifts.map((shift) => [shift.employee_id, shift]));

    return employees.map((employee) => {
      const shift = shiftByEmp.get(employee.id);
      let activeNow = false;
      if (shift && isToday) {
        activeNow = bookings.some((booking) => {
          if (booking.assigned_employee_id !== employee.id || !["confirmed", "in_progress", "pending"].includes(booking.status)) return false;
          const [hours, minutes] = booking.booking_time.split(":").map(Number);
          const start = hours * 60 + minutes;
          return nowMins >= start && nowMins < start + (booking.duration_minutes || 60);
        });
      }

      const manualValid = employee.manual_status && employee.manual_status_date === date;
      const status: DerivedStatus = activeNow ? "in_progress" : manualValid ? employee.manual_status as DerivedStatus : "free";
      let displayStatus: DisplayStatus = status;
      if (!employee.auth_user_id) displayStatus = "invited";
      else if (!shift) displayStatus = "off";

      return {
        employee,
        shift,
        displayStatus,
        member: {
          id: employee.id,
          name: employee.name,
          email: employee.email,
          phone: employee.phone,
          position: employee.position,
          manual_status: manualValid ? employee.manual_status : null,
          status,
        },
      };
    });
  }, [employees, shifts, bookings, date, tick]);

  const visibleRows = useMemo(() => rows.filter((row) => {
    if (filter === "working" && !row.shift) return false;
    if (filter === "free" && row.displayStatus !== "free") return false;
    if (filter === "unavailable" && row.displayStatus !== "unavailable") return false;
    const search = query.trim().toLowerCase();
    return !search || [row.employee.name, row.employee.email, row.employee.position].some((value) => (value || "").toLowerCase().includes(search));
  }), [rows, filter, query]);

  const resend = async (employee: Employee) => {
    if (!business?.code) return;
    setBusyId(employee.id);
    try {
      await sendEmployeeInvite({ employeeId: employee.id, name: employee.name, email: employee.email, businessName: business.name, companyCode: business.code });
      toast({ title: "Invite resent", description: `Sent to ${employee.email}.` });
    } catch {
      toast({ title: "Couldn't resend", description: "Please try again.", variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const copyInvite = async (employee: Employee) => {
    if (!business?.code) return;
    try {
      await navigator.clipboard.writeText(buildInviteUrl(business.code, employee.email));
      toast({ title: "Invite link copied" });
    } catch {
      toast({ title: "Couldn't copy link", variant: "destructive" });
    }
  };

  const copyCode = async () => {
    if (!business?.code) return;
    try {
      await navigator.clipboard.writeText(business.code);
      toast({ title: "Company code copied" });
    } catch {
      toast({ title: "Couldn't copy code", variant: "destructive" });
    }
  };

  const contact = (employee: Employee) => (
    <div className="space-y-1 text-xs text-muted-foreground">
      {employee.email && <p className="flex items-center gap-1.5 break-all"><Mail size={12} className="shrink-0" /> {employee.email}</p>}
      {employee.phone && <p className="flex items-center gap-1.5"><Phone size={12} className="shrink-0" /> {employee.phone}</p>}
      {!employee.auth_user_id && business?.code && (
        <div className="flex flex-wrap gap-3 pt-1">
          <button type="button" onClick={() => copyInvite(employee)} className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><Link2 size={12} /> Copy invite</button>
          <button type="button" disabled={busyId === employee.id} onClick={() => resend(employee)} className="inline-flex items-center gap-1 font-medium text-primary hover:underline disabled:opacity-50"><Send size={12} /> Resend</button>
        </div>
      )}
    </div>
  );

  const actions = (row: TeamRow, mobile = false) => (
    <div className={mobile ? "grid grid-cols-2 gap-2" : "flex justify-end gap-2"}>
      <Button type="button" variant="outline" size="sm" onClick={() => setSelected(row.member)} className={mobile ? "min-h-11 w-full" : ""}>Assign booking</Button>
      <Button type="button" variant="ghost" size="sm" onClick={() => setProfileId(row.employee.id)} className={mobile ? "min-h-11 w-full" : ""}>View</Button>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-card p-4"><Users size={16} className="mb-3 text-primary" /><p className="text-2xl font-semibold tabular-nums text-foreground">{employees.length}</p><p className="mt-1 text-xs text-muted-foreground">Team members</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><CalendarDays size={16} className="mb-3 text-success" /><p className="text-2xl font-semibold tabular-nums text-foreground">{rows.filter((row) => row.shift).length}</p><p className="mt-1 text-xs text-muted-foreground">{date === todayStr() ? "Working today" : "Working"}</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><Activity size={16} className="mb-3 text-primary" /><p className="text-2xl font-semibold tabular-nums text-foreground">{date === todayStr() ? rows.filter((row) => row.displayStatus === "in_progress").length : "—"}</p><p className="mt-1 text-xs text-muted-foreground">In a booking now</p></div>
        <button type="button" onClick={onPendingTimeOffClick} disabled={pendingTimeOff === 0} aria-label="View pending time off requests" className="rounded-2xl border border-border bg-card p-4 text-left transition-colors enabled:hover:border-primary/40 disabled:cursor-default"><Clock size={16} className="mb-3 text-warning" /><p className="text-2xl font-semibold tabular-nums text-foreground">{pendingTimeOff}</p><p className="mt-1 text-xs text-muted-foreground">Pending time off</p></button>
      </div>

      <div className="flex flex-col gap-5">
        <div className={pendingTimeOff > 0 ? "order-first" : "order-last"}>{timeOffRequests}</div>
        <div className={pendingTimeOff > 0 ? "order-last" : "order-first"}>
          {loading ? <ListSkeleton rows={4} /> : employees.length === 0 ? (
            <EmptyState
              icon={<User size={20} />}
              title="No staff yet"
              description="Add your first team member to start scheduling shifts and assigning bookings."
              action={canAdd ? <AddEmployeeDialog userId={userId} triggerLabel="Add team member" onEmployeeAdded={load} /> : undefined}
            />
          ) : (
            <section className="overflow-hidden rounded-2xl border border-border bg-card">
              <div className="space-y-4 border-b border-border p-4 sm:p-5">
                <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
                  <div><h2 className="text-base font-semibold tracking-tight text-foreground">Team</h2><p className="mt-1 text-xs text-muted-foreground">{new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</p></div>
                  <div className="flex items-center gap-2"><label htmlFor="staff-date" className="sr-only">Team schedule date</label><DateField id="staff-date" value={date} onChange={(event) => setDate(event.target.value)} className="w-auto" /><Button type="button" variant="outline" onClick={() => setDate(todayStr())}>Today</Button></div>
                </div>
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="flex flex-wrap gap-2">{(["all", "working", "free", "unavailable"] as Filter[]).map((value) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className={`min-h-9 rounded-full border px-3 text-xs font-medium capitalize transition-colors ${filter === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-muted-foreground hover:text-foreground"}`}>{value}</button>)}</div>
                  {employees.length > 8 && <div className="relative sm:w-64"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Search team" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search team" className="pl-9" /></div>}
                </div>
                {business?.code && <div className="flex items-center gap-2 rounded-xl bg-muted/20 px-3 py-2 text-xs text-muted-foreground"><span>Staff join with code <strong className="font-mono text-foreground">{business.code}</strong></span><Button type="button" variant="ghost" size="sm" onClick={copyCode} className="ml-auto h-7 gap-1.5 px-2 text-xs"><Copy size={12} /> Copy</Button></div>}
                {shifts.length === 0 && <p className="rounded-xl bg-muted/20 px-3 py-2 text-xs text-muted-foreground">Set usual weeks on the Shifts page.</p>}
              </div>

              {visibleRows.length === 0 ? <p className="p-6 text-center text-sm text-muted-foreground">No team members match these filters.</p> : (
                <>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[820px] text-left text-sm">
                      <thead><tr className="border-b border-border text-[11px] uppercase tracking-wide text-muted-foreground"><th className="px-5 py-3 font-medium">Name</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium">{date === todayStr() ? "Today's shift" : "Shift"}</th><th className="px-4 py-3 font-medium">Contact</th><th className="px-5 py-3 text-right font-medium">Actions</th></tr></thead>
                      <tbody className="divide-y divide-border">{visibleRows.map((row) => <tr key={row.employee.id} className="align-top transition-colors hover:bg-muted/10"><td className="px-5 py-4"><p className="font-medium text-foreground">{row.employee.name}</p>{row.employee.position && <p className="mt-0.5 text-xs text-muted-foreground">{row.employee.position}</p>}</td><td className="px-4 py-4"><span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusStyles[row.displayStatus].className}`}>{row.displayStatus === "off" && date !== todayStr() ? "Off" : statusStyles[row.displayStatus].label}</span></td><td className="whitespace-nowrap px-4 py-4 text-sm text-foreground">{row.shift ? `${row.shift.start_time.slice(0, 5)}–${row.shift.end_time.slice(0, 5)}` : "Off"}</td><td className="max-w-[240px] px-4 py-4">{contact(row.employee)}</td><td className="whitespace-nowrap px-5 py-4">{actions(row)}</td></tr>)}</tbody>
                    </table>
                  </div>
                  <div className="divide-y divide-border md:hidden">{visibleRows.map((row) => <article key={row.employee.id} className="space-y-3 p-4"><div className="flex items-start justify-between gap-3"><div><h3 className="font-medium text-foreground">{row.employee.name}</h3>{row.employee.position && <p className="mt-0.5 text-xs text-muted-foreground">{row.employee.position}</p>}</div><span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusStyles[row.displayStatus].className}`}>{row.displayStatus === "off" && date !== todayStr() ? "Off" : statusStyles[row.displayStatus].label}</span></div><p className="flex items-center gap-2 text-sm text-foreground"><Clock size={14} className="text-muted-foreground" />{row.shift ? `${row.shift.start_time.slice(0, 5)}–${row.shift.end_time.slice(0, 5)}` : "Off"}</p>{contact(row.employee)}{actions(row, true)}</article>)}</div>
                </>
              )}
            </section>
          )}
        </div>
      </div>

      <EmployeeActionsDialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)} employee={selected} userId={userId} date={date} onChanged={load} />
      <EmployeeProfileDialog open={!!profileId} onOpenChange={(open) => !open && setProfileId(null)} employeeId={profileId} userId={userId} />
    </div>
  );
};

export default StaffList;
