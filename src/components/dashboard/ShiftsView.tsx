import { useEffect, useMemo, useState } from "react";
import { addDays, format, isSameDay, parseISO, startOfWeek } from "date-fns";
import { AlertTriangle, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Copy, Clock3, Info, Pencil, Printer, Repeat } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import SectionCard from "@/components/app/SectionCard";
import EmptyState from "@/components/app/EmptyState";
import ListSkeleton from "@/components/app/ListSkeleton";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { bookingCoverageReason, countsForCoverage, DAY_KEYS, formatHours, netShiftHours, onApprovedLeave, teamHoursForDate, wageEstimate, wageForHours, ymd, type BookingLike, type DayHours, type ShiftLike, type TimeOffLike, type ShiftType } from "@/lib/shiftsMath";
import { money } from "@/lib/bookingCancel";
import AddEmployeeDialog from "./AddEmployeeDialog";
import WeeklyScheduleEditor, { Schedule, WEEKDAYS } from "./WeeklyScheduleEditor";
import ShiftCellDialog, { type ShiftEmployee } from "./shifts/ShiftCellDialog";
import CopyWeekDialog from "./shifts/CopyWeekDialog";
import ShiftTypesDialog from "./shifts/ShiftTypesDialog";

const todayStr = () => ymd(new Date());
const short = (time: string) => time.slice(0, 5).replace(/^0/, "").replace(":00", "");

export const describeUsualWeek = (schedule?: Schedule | null) => {
  if (!schedule || !schedule.weekdays.length) return "No usual week set";
  const days = WEEKDAYS.filter((day) => schedule.weekdays.includes(day.v)).map((day) => day.l).join(", ");
  const weekly = netShiftHours(schedule.start_time, schedule.end_time, schedule.break_minutes) * schedule.weekdays.length;
  return `${days} · ${schedule.start_time.slice(0, 5)}–${schedule.end_time.slice(0, 5)} · ${formatHours(weekly)}/week`;
};

const ShiftsView = ({ userId, canViewPay = false }: { userId: string; canViewPay?: boolean }) => {
  const { toast } = useToast();
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
  const [employees, setEmployees] = useState<ShiftEmployee[]>([]);
  const [shifts, setShifts] = useState<ShiftLike[]>([]);
  const [schedules, setSchedules] = useState<Record<string, Schedule>>({});
  const [timeOff, setTimeOff] = useState<TimeOffLike[]>([]);
  const [bookings, setBookings] = useState<BookingLike[]>([]);
  const [pay, setPay] = useState<Record<string, number>>({});
  const [currency, setCurrency] = useState("GBP");
  const [hours, setHours] = useState<Record<string, DayHours> | null>(null);
  const [closedDates, setClosedDates] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [usualFor, setUsualFor] = useState<ShiftEmployee | null>(null);
  const [cell, setCell] = useState<{ emp: ShiftEmployee; date: string } | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);
  const [shiftTypesOpen, setShiftTypesOpen] = useState(false);
  const [shiftTypes, setShiftTypes] = useState<ShiftType[]>([]);
  const [coverageDate, setCoverageDate] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [showExplainer, setShowExplainer] = useState(false);

  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)), [weekStart]);
  const from = ymd(days[0]);
  const to = ymd(days[6]);

  useEffect(() => {
    (async () => {
      await supabase.rpc("extend_business_schedules", { _user_id: userId });
      setReady(true);
    })();
  }, [userId]);

  const load = async () => {
    setLoading(true);
    const [emp, sh, sc, leave, bs, ov, bk, st] = await Promise.all([
      supabase.from("employees").select("id, name, position").eq("user_id", userId).order("name"),
      supabase.from("employee_shifts").select("id, employee_id, shift_date, start_time, end_time, break_minutes, is_override").eq("user_id", userId).gte("shift_date", from).lte("shift_date", to),
      supabase.from("employee_schedules").select("id, employee_id, weekdays, start_time, end_time, break_minutes, effective_from").eq("user_id", userId),
      supabase.from("time_off_requests").select("employee_id, start_date, end_date").eq("user_id", userId).eq("status", "approved").lte("start_date", to).gte("end_date", from),
      supabase.from("business_settings").select("working_hours, currency").eq("user_id", userId).maybeSingle(),
      supabase.from("date_overrides").select("override_date, closed").eq("user_id", userId).gte("override_date", from).lte("override_date", to),
      supabase.from("bookings").select("id, booking_date, booking_time, duration_minutes, assigned_employee_id, client_name, service, status").eq("user_id", userId).gte("booking_date", from).lte("booking_date", to).not("status", "in", "(cancelled,declined,expired)").order("booking_time"),
      supabase.from("shift_types").select("id, name, start_time, end_time, break_minutes").eq("user_id", userId).order("created_at"),
    ]);
    const payRows = canViewPay
      ? (await supabase.from("employee_pay").select("employee_id, hourly_rate").eq("user_id", userId)).data || []
      : [];
    setEmployees((emp.data as ShiftEmployee[]) || []);
    setShifts((sh.data as ShiftLike[]) || []);
    const scheduleMap: Record<string, Schedule> = {};
    (sc.data || []).forEach((schedule) => { scheduleMap[schedule.employee_id] = schedule as Schedule; });
    setSchedules(scheduleMap);
    setTimeOff((leave.data as TimeOffLike[]) || []);
    setBookings((bk.data as BookingLike[]) || []);
    setShiftTypes((st.data as ShiftType[]) || []);
    setPay(Object.fromEntries(payRows.map((row) => [row.employee_id, Number(row.hourly_rate)])));
    setCurrency(bs.data?.currency || "GBP");
    setHours((bs.data?.working_hours as unknown as Record<string, DayHours>) || null);
    setClosedDates(new Set((ov.data || []).filter((row) => row.closed).map((row) => row.override_date)));
    setLoading(false);
  };

  useEffect(() => { if (ready) load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [ready, from, userId, canViewPay]);
  useEffect(() => {
    if (selectedDate < from || selectedDate > to) setSelectedDate(from);
  }, [from, to, selectedDate]);

  const isClosed = (date: Date) => closedDates.has(ymd(date)) || !!hours?.[DAY_KEYS[date.getDay()]]?.closed;
  const shiftFor = (employeeId: string, date: string) => shifts.find((shift) => shift.employee_id === employeeId && shift.shift_date === date);
  const onLeave = (employeeId: string, date: string) => onApprovedLeave(timeOff, employeeId, date);
  const activeBookings = useMemo(() => bookings.filter((booking) => countsForCoverage(booking.status)), [bookings]);
  const uncovered = useMemo(() => activeBookings.flatMap((booking) => {
    const reason = bookingCoverageReason(booking, shifts, timeOff);
    return reason ? [{ booking, reason }] : [];
  }), [activeBookings, shifts, timeOff]);
  const bookingsFor = (date: string) => activeBookings.filter((booking) => booking.booking_date === date);
  const uncoveredFor = (date: string) => uncovered.filter((row) => row.booking.booking_date === date);
  const workingFor = (date: string) => employees.filter((employee) => shiftFor(employee.id, date) && !onLeave(employee.id, date)).length;
  const weekTeamHours = days.reduce((total, day) => total + teamHoursForDate(ymd(day), shifts, timeOff), 0);
  const weekWages = useMemo(() => wageEstimate(shifts, timeOff, pay), [shifts, timeOff, pay]);
  const wagesFor = (date: string) => wageEstimate(shifts.filter((shift) => shift.shift_date === date), timeOff, pay);
  const employeeWeekHours = (employeeId: string) => shifts
    .filter((shift) => shift.employee_id === employeeId && !onLeave(employeeId, shift.shift_date))
    .reduce((total, shift) => total + netShiftHours(shift.start_time, shift.end_time, shift.break_minutes), 0);

  const noSchedules = employees.length > 0 && Object.keys(schedules).length === 0;
  const hasSchedules = Object.keys(schedules).length > 0;
  const weekLabel = `${format(days[0], "d MMM")} – ${format(days[6], "d MMM yyyy")}`;
  const isThisWeek = isSameDay(weekStart, startOfWeek(new Date(), { weekStartsOn: 1 }));

  const moveMobileDay = (amount: number) => {
    const next = addDays(parseISO(selectedDate), amount);
    setSelectedDate(ymd(next));
    setWeekStart(startOfWeek(next, { weekStartsOn: 1 }));
  };

  const explainerCards = (
    <div className="grid gap-2 sm:grid-cols-3">
      {[
        { n: 1, t: "Set usual week", d: "Press “Set usual week” by a name, pick their days and hours, then Save." },
        { n: 2, t: "It repeats every week", d: "Their shifts fill in automatically, with no end date." },
        { n: 3, t: "Change just one day", d: "Click any day in the grid for a one-off change. Their usual week stays the same." },
      ].map((step) => (
        <div key={step.n} className="flex gap-3 rounded-lg border border-border bg-card p-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">{step.n}</span>
          <div><p className="text-sm font-medium text-foreground">{step.t}</p><p className="text-xs text-muted-foreground">{step.d}</p></div>
        </div>
      ))}
    </div>
  );

  const coverageButton = (date: string, compact = false) => {
    const count = uncoveredFor(date).length;
    if (!count) return <span className={cn("text-xs text-muted-foreground", compact && "text-sm")}>0 not covered</span>;
    return (
      <button type="button" onClick={() => setCoverageDate(date)} className={cn("inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-2.5 text-xs font-medium text-warning", compact && "px-3 text-sm")}>
        <AlertTriangle size={13} /> {count} not covered
      </button>
    );
  };

  return (
    <div className="space-y-5">
      {noSchedules && (
        <SectionCard bodyClassName="p-4">
          <div className="flex gap-3">
            <Info size={18} className="mt-0.5 shrink-0 text-primary" />
            <div className="space-y-2 text-sm">
              <p className="font-semibold text-foreground">How shifts work</p>
              <ol className="list-decimal space-y-1 pl-4 text-muted-foreground">
                <li>Give each person a <span className="text-foreground">usual week</span>, the days and hours they normally work.</li>
                <li>We fill in their shifts automatically, about 12 weeks ahead.</li>
                <li>Need a one-off change? Click any day in the grid below to change just that day.</li>
              </ol>
              <Button size="sm" onClick={() => setUsualFor(employees[0])} className="mt-1 min-h-10 gap-1.5">
                <Repeat size={14} /> Set up {employees[0].name}'s usual week
              </Button>
            </div>
          </div>
        </SectionCard>
      )}

      {hasSchedules ? (
        <div>
          <button type="button" onClick={() => setShowExplainer((value) => !value)} aria-expanded={showExplainer} className="flex min-h-11 items-center gap-2 text-sm font-medium text-foreground">
            <Info size={15} className="text-primary" /> How shifts work <ChevronDown size={14} className={cn("transition-transform", showExplainer && "rotate-180")} />
          </button>
          {showExplainer && <div className="mt-2">{explainerCards}</div>}
        </div>
      ) : explainerCards}

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" onClick={() => setWeekStart(addDays(weekStart, -7))} aria-label="Previous week" className="min-h-11 min-w-11"><ChevronLeft size={16} /></Button>
        <Button variant={isThisWeek ? "default" : "outline"} size="sm" onClick={() => setWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }))} className="min-h-11">This week</Button>
        <Button variant="outline" size="icon" onClick={() => setWeekStart(addDays(weekStart, 7))} aria-label="Next week" className="min-h-11 min-w-11"><ChevronRight size={16} /></Button>
        <span className="ml-1 text-sm font-medium text-foreground">{weekLabel}</span>
        <div className="flex flex-wrap gap-2 md:ml-auto">
          <Button variant="outline" size="sm" onClick={() => setShiftTypesOpen(true)} className="min-h-11 gap-1.5"><Clock3 size={14} /> Shift types</Button>
          <Button variant="outline" size="sm" onClick={() => setCopyOpen(true)} disabled={!employees.length} className="min-h-11 gap-1.5"><Copy size={14} /> Copy week</Button>
          <Button variant="outline" size="sm" onClick={() => window.print()} disabled={!employees.length} className="min-h-11 gap-1.5"><Printer size={14} /> Print</Button>
          <AddEmployeeDialog userId={userId} onEmployeeAdded={load} />
        </div>
      </div>

      {!ready || (loading && employees.length === 0) ? (
        <ListSkeleton rows={4} />
      ) : employees.length === 0 ? (
        <EmptyState
          icon={<CalendarDays size={24} />}
          title="No staff yet"
          description="Add your first team member, then give them a usual week."
          action={<AddEmployeeDialog userId={userId} onEmployeeAdded={load} />}
        />
      ) : (
        <>
          <SectionCard className="shifts-print hidden md:block print:block" bodyClassName="p-0">
            <div className="hidden p-4 print:block">
              <h2 className="text-xl font-bold text-foreground">Shifts · {weekLabel}</h2>
            </div>
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full min-w-[900px] border-collapse text-sm print:min-w-0 print:text-[10px]">
                <thead>
                  <tr className="text-xs text-muted-foreground">
                    <th className="sticky left-0 z-10 w-52 bg-card p-3 text-left font-medium print:static print:w-40">Team member</th>
                    {days.map((day) => {
                      const today = ymd(day) === todayStr();
                      return (
                        <th key={ymd(day)} className={cn("p-2 text-center font-medium", today && "text-primary")}>
                          <div>{format(day, "EEE")}</div>
                          <div className={cn("text-sm text-foreground print:text-[10px]", today && "text-primary")}>{format(day, "d MMM")}</div>
                          {isClosed(day) && <div className="text-[10px] text-muted-foreground">Closed</div>}
                        </th>
                      );
                    })}
                    <th className="p-2 pr-3 text-right font-medium">Week</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((employee) => {
                    let total = 0;
                    return (
                      <tr key={employee.id} className="border-t border-border">
                        <td className="sticky left-0 z-10 bg-card p-3 align-top print:static">
                          <p className="truncate font-medium text-foreground">{employee.name}</p>
                          <p className="text-[11px] leading-snug text-muted-foreground">{describeUsualWeek(schedules[employee.id])}</p>
                          {schedules[employee.id] && <p className="text-[11px] leading-snug text-primary/80 print:hidden">Repeats weekly from {format(parseISO(schedules[employee.id].effective_from), "d MMM")}</p>}
                          <button type="button" onClick={() => setUsualFor(employee)} className="mt-1 inline-flex min-h-10 items-center gap-1 text-[11px] text-primary hover:underline print:hidden">
                            <Repeat size={11} /> {schedules[employee.id] ? "Change usual week" : "Set usual week"}
                          </button>
                        </td>
                        {days.map((day) => {
                          const date = ymd(day);
                          const shift = shiftFor(employee.id, date);
                          const leave = onLeave(employee.id, date);
                          if (shift && !leave) total += netShiftHours(shift.start_time, shift.end_time, shift.break_minutes);
                          return (
                            <td key={date} className="p-1.5">
                              <button
                                type="button"
                                onClick={() => setCell({ emp: employee, date })}
                                title={shift?.is_override ? "One-off change" : undefined}
                                className={cn(
                                  "group relative min-h-[52px] w-full rounded-md border px-1 py-1.5 text-xs transition-colors print:min-h-9",
                                  leave ? "border-warning/40 bg-warning/10 text-warning"
                                    : shift ? "border-primary/40 bg-primary/10 text-foreground hover:bg-primary/20"
                                      : "border-dashed border-border text-muted-foreground hover:bg-secondary/60",
                                )}
                              >
                                {leave ? "Holiday" : shift ? (
                                  <>
                                    <span className="font-semibold">{short(shift.start_time)}–{short(shift.end_time)}</span>
                                    {shift.is_override && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-warning" />}
                                  </>
                                ) : <span>Off</span>}
                                <Pencil size={10} className="absolute bottom-1 right-1 opacity-0 group-hover:opacity-60 print:hidden" />
                              </button>
                            </td>
                          );
                        })}
                        <td className="p-2 pr-3 text-right font-medium text-foreground">
                          {formatHours(total)}
                          {canViewPay && pay[employee.id] !== undefined && <span className="text-xs font-normal text-muted-foreground print:hidden"> · {money(wageForHours(total, pay[employee.id]), currency)} est.</span>}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="border-t border-border text-xs text-muted-foreground">
                    <td className="sticky left-0 z-10 bg-card p-3 print:static">People working</td>
                    {days.map((day) => {
                      const date = ymd(day);
                      const count = workingFor(date);
                      return <td key={date} className={cn("p-2 text-center", count === 0 && !isClosed(day) && "text-warning")}>{count}</td>;
                    })}
                    <td />
                  </tr>
                  <tr className="border-t border-border text-xs text-muted-foreground">
                    <td className="sticky left-0 z-10 bg-card p-3 print:static">Bookings</td>
                    {days.map((day) => {
                      const date = ymd(day);
                      return (
                        <td key={date} className="p-1.5 text-center align-top">
                          <div className="font-medium text-foreground">{bookingsFor(date).length}</div>
                          <div className="mt-1 flex justify-center print:hidden">{coverageButton(date)}</div>
                        </td>
                      );
                    })}
                    <td />
                  </tr>
                  <tr className="border-t border-border text-xs text-muted-foreground">
                    <td className="sticky left-0 z-10 bg-card p-3 font-medium text-foreground print:static">
                      Total hours
                      {canViewPay && <span className="mt-1 block text-[10px] font-normal text-muted-foreground print:hidden">Wage estimate</span>}
                    </td>
                    {days.map((day) => {
                      const date = ymd(day);
                      return <td key={date} className="p-2 text-center font-medium text-foreground">
                        {formatHours(teamHoursForDate(date, shifts, timeOff))}
                        {canViewPay && <span className="mt-1 block text-[10px] font-normal text-muted-foreground print:hidden">{money(wagesFor(date).total, currency)}</span>}
                      </td>;
                    })}
                    <td className="p-2 pr-3 text-right font-semibold text-foreground">
                      {formatHours(weekTeamHours)}
                      {canViewPay && <span className="mt-1 block text-[10px] font-normal text-muted-foreground print:hidden">{money(weekWages.total, currency)}</span>}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap gap-4 border-t border-border px-3 py-2 text-[11px] text-muted-foreground print:hidden">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded bg-primary/40" /> Working</span>
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-warning" /> One-off change</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded bg-warning/30" /> Holiday</span>
              <span>Click any day to change it.</span>
              {canViewPay && weekWages.missingPay > 0 && <span>Wage estimate: pay not set for {weekWages.missingPay} {weekWages.missingPay === 1 ? "person" : "people"}.</span>}
            </div>
          </SectionCard>

          <div className="space-y-4 md:hidden print:hidden">
            <SectionCard bodyClassName="p-3">
              <div className="mb-3 flex items-center justify-between gap-2">
                <Button variant="outline" size="icon" onClick={() => moveMobileDay(-1)} aria-label="Previous day" className="min-h-11 min-w-11"><ChevronLeft size={16} /></Button>
                <p className="text-center text-sm font-semibold text-foreground">{format(parseISO(selectedDate), "EEE d MMM yyyy")}</p>
                <Button variant="outline" size="icon" onClick={() => moveMobileDay(1)} aria-label="Next day" className="min-h-11 min-w-11"><ChevronRight size={16} /></Button>
              </div>
              <div className="grid grid-cols-7 gap-1">
                {days.map((day) => {
                  const date = ymd(day);
                  return (
                    <button key={date} type="button" onClick={() => setSelectedDate(date)} aria-pressed={selectedDate === date} className={cn("flex min-h-11 flex-col items-center justify-center rounded-lg border text-[11px]", selectedDate === date ? "border-primary bg-primary text-primary-foreground" : "border-border bg-secondary text-muted-foreground")}>
                      <span>{format(day, "EEEEE")}</span><span className="font-semibold">{format(day, "d")}</span>
                    </button>
                  );
                })}
              </div>
            </SectionCard>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-border bg-card p-3 text-center"><p className="text-lg font-bold text-foreground">{workingFor(selectedDate)}</p><p className="text-[11px] text-muted-foreground">People working</p></div>
              <div className="rounded-xl border border-border bg-card p-3 text-center"><p className="text-lg font-bold text-foreground">{bookingsFor(selectedDate).length}</p><p className="text-[11px] text-muted-foreground">Bookings</p></div>
              <div className="flex min-h-[76px] items-center justify-center rounded-xl border border-border bg-card p-1 text-center">{coverageButton(selectedDate, true)}</div>
            </div>

            <SectionCard title="Team" description={`${formatHours(teamHoursForDate(selectedDate, shifts, timeOff))} of working hours${canViewPay ? ` · Wage estimate ${money(wagesFor(selectedDate).total, currency)}` : ""}`} bodyClassName="p-3 pt-0">
              <div className="space-y-2">
                {employees.map((employee) => {
                  const shift = shiftFor(employee.id, selectedDate);
                  const leave = onLeave(employee.id, selectedDate);
                  const weekHours = employeeWeekHours(employee.id);
                  const rate = pay[employee.id];
                  return (
                    <button key={employee.id} type="button" onClick={() => setCell({ emp: employee, date: selectedDate })} className={cn("flex min-h-[64px] w-full items-center justify-between gap-3 rounded-xl border p-3 text-left", leave ? "border-warning/40 bg-warning/10" : shift ? "border-primary/30 bg-primary/10" : "border-dashed border-border bg-secondary/50")}>
                      <span className="min-w-0"><span className="block truncate text-sm font-medium text-foreground">{employee.name}</span><span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{describeUsualWeek(schedules[employee.id])}</span></span>
                      <span className="shrink-0 text-right">
                        <span className={cn("flex items-center justify-end gap-1.5 text-sm font-medium", leave ? "text-warning" : shift ? "text-foreground" : "text-muted-foreground")}>
                          {shift?.is_override && !leave && <span className="h-1.5 w-1.5 rounded-full bg-warning" />}
                          {leave ? "Holiday" : shift ? `${short(shift.start_time)}–${short(shift.end_time)}` : "Off"}<Pencil size={13} className="text-muted-foreground" />
                        </span>
                        <span className="mt-1 block text-[11px] text-muted-foreground">{formatHours(weekHours)} this week{canViewPay && rate !== undefined ? ` · ${money(wageForHours(weekHours, rate), currency)} est.` : ""}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              {canViewPay && wagesFor(selectedDate).missingPay > 0 && <p className="mt-3 text-[11px] text-muted-foreground">Wage estimate: pay not set for {wagesFor(selectedDate).missingPay} {wagesFor(selectedDate).missingPay === 1 ? "person" : "people"}.</p>}
            </SectionCard>
          </div>
        </>
      )}

      <Dialog open={!!usualFor} onOpenChange={(open) => !open && setUsualFor(null)}>
        <DialogContent className="max-w-md border-border bg-card">
          <DialogHeader>
            <DialogTitle>{usualFor?.name}'s usual week</DialogTitle>
            <DialogDescription>The days and hours they normally work. We'll fill in their shifts for you.</DialogDescription>
          </DialogHeader>
          {usualFor && <WeeklyScheduleEditor userId={userId} employeeId={usualFor.id} canViewPay={canViewPay} currency={currency} onSaved={() => { setUsualFor(null); load(); }} />}
        </DialogContent>
      </Dialog>

      {cell && (
        <ShiftCellDialog
          userId={userId}
          emp={cell.emp}
          date={cell.date}
          shift={shiftFor(cell.emp.id, cell.date)}
          schedule={schedules[cell.emp.id]}
          dayHours={hours?.[DAY_KEYS[parseISO(cell.date).getDay()]]}
          weekShifts={shifts}
          shiftTypes={shiftTypes}
          onClose={() => setCell(null)}
          onSaved={(dayCount) => { setCell(null); load(); toast({ title: dayCount > 1 ? `${dayCount} days saved` : "Shift updated" }); }}
        />
      )}

      {copyOpen && <CopyWeekDialog userId={userId} sourceWeekStart={from} employees={employees} hours={hours} onClose={() => setCopyOpen(false)} onSaved={() => { setCopyOpen(false); load(); }} />}

      {shiftTypesOpen && <ShiftTypesDialog userId={userId} types={shiftTypes} onClose={() => setShiftTypesOpen(false)} onChanged={load} />}

      <Dialog open={!!coverageDate} onOpenChange={(open) => !open && setCoverageDate(null)}>
        <DialogContent className="max-w-md border-border bg-card">
          <DialogHeader>
            <DialogTitle>Bookings not covered</DialogTitle>
            <DialogDescription>{coverageDate ? format(parseISO(coverageDate), "EEEE d MMMM yyyy") : ""}. The whole booking must fit inside a working shift.</DialogDescription>
          </DialogHeader>
          <div className="max-h-[55vh] space-y-2 overflow-y-auto">
            {coverageDate && uncoveredFor(coverageDate).map(({ booking, reason }) => (
              <div key={booking.id} className="rounded-lg border border-warning/30 bg-warning/5 p-3">
                <p className="text-sm font-medium text-foreground">{booking.booking_time.slice(0, 5)} · {booking.client_name.trim().split(/\s+/)[0] || "Client"} · {booking.service}</p>
                <p className="mt-1 text-xs leading-relaxed text-warning">{reason}</p>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ShiftsView;
