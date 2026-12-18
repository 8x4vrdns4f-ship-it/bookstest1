import { useEffect, useState } from "react";
import { useIsMobile } from "@/hooks/use-mobile";
import { supabase } from "@/integrations/supabase/client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import SectionCard from "@/components/app/SectionCard";
import DayScheduleDialog from "./DayScheduleDialog";
import DateOverrideDialog from "./DateOverrideDialog";
import BookingDetailDialog from "./BookingDetailDialog";

type Booking = {
  id: string;
  booking_date: string;
  booking_time: string;
  duration_minutes: number;
  client_name: string;
  client_email: string | null;
  service: string;
  status: string;
  notes: string | null;
  confirmation_code: string | null;
  assigned_employee_id: string | null;
  resource_id?: string | null;
};

type Override = { override_date: string; closed: boolean; open_time: string | null; close_time: string | null };

const pad = (n: number) => String(n).padStart(2, "0");
const ymdOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isActive = (b: { status: string }) => b.status !== "cancelled" && b.status !== "declined";
const statusTone = (status: string) =>
  status === "pending"
    ? "bg-warning/10 text-warning"
    : isActive({ status })
      ? "bg-success/10 text-success"
      : "bg-muted text-muted-foreground";
const shortName = (name: string) => {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Client";
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
};

const CalendarView = ({ userId }: { userId: string }) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [overrides, setOverrides] = useState<Override[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [overrideDate, setOverrideDate] = useState<Date | null>(null);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [bookingDetail, setBookingDetail] = useState<Booking | null>(null);
  const [pickedDate, setPickedDate] = useState(() => ymdOf(new Date()));
  const isMobile = useIsMobile();

  const [defaultHours, setDefaultHours] = useState({ start: 9, end: 18 });
  const [employeeNames, setEmployeeNames] = useState<Record<string, string>>({});
  const [resourceNames, setResourceNames] = useState<Record<string, string>>({});

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  // Weeks start on Monday
  const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthName = currentDate.toLocaleString("default", { month: "long", year: "numeric" });

  const fetchAll = async () => {
    const startDate = `${year}-${String(month + 1).padStart(2, "0")}-01`;
    const endDate = `${year}-${String(month + 1).padStart(2, "0")}-${daysInMonth}`;
    const [bk, ov, st] = await Promise.all([
      supabase.from("bookings").select("*").gte("booking_date", startDate).lte("booking_date", endDate),
      supabase.from("date_overrides").select("override_date, closed, open_time, close_time").eq("user_id", userId).gte("override_date", startDate).lte("override_date", endDate),
      supabase.from("business_settings").select("day_start_hour, day_end_hour").eq("user_id", userId).maybeSingle(),
    ]);
    if (bk.data) setBookings(bk.data as Booking[]);
    if (ov.data) setOverrides(ov.data as Override[]);
    if (st.data) setDefaultHours({ start: st.data.day_start_hour ?? 9, end: st.data.day_end_hour ?? 18 });
  };

  useEffect(() => {
    (async () => {
      const [emp, res] = await Promise.all([
        supabase.from("employees").select("id, name").eq("user_id", userId),
        supabase.from("resources").select("id, name").eq("user_id", userId),
      ]);
      const em: Record<string, string> = {}; (emp.data || []).forEach((e) => { em[e.id] = e.name; });
      const rm: Record<string, string> = {}; (res.data || []).forEach((r) => { rm[r.id] = r.name; });
      setEmployeeNames(em); setResourceNames(rm);
    })();
  }, [userId]);

  useEffect(() => {
    fetchAll();
    const ch = supabase
      .channel(`calendar-bookings-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, fetchAll)
      .on("postgres_changes", { event: "*", schema: "public", table: "date_overrides" }, fetchAll)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month, daysInMonth, userId]);

  const dateStrFor = (day: number) => `${year}-${pad(month + 1)}-${pad(day)}`;

  const byTime = (a: Booking, b: Booking) => (a.booking_time || "").localeCompare(b.booking_time || "");
  const getBookingsForDay = (day: number) =>
    bookings.filter((b) => b.booking_date === dateStrFor(day) && isActive(b)).sort(byTime);
  const getOverrideForDay = (day: number) => overrides.find((o) => o.override_date === dateStrFor(day));

  const days: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) days.push(null);
  for (let i = 1; i <= daysInMonth; i++) days.push(i);

  const today = new Date();
  const isToday = (day: number) =>
    day === today.getDate() && month === today.getMonth() && year === today.getFullYear();

  const goToMonth = (d: Date) => {
    setCurrentDate(d);
    const now = new Date();
    const sameMonth = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    setPickedDate(sameMonth ? ymdOf(now) : ymdOf(new Date(d.getFullYear(), d.getMonth(), 1)));
  };

  const openDay = (d: Date) => {
    setSelectedDate(d);
    setDialogOpen(true);
  };

  const handleDayClick = (day: number) => {
    if (isMobile) setPickedDate(dateStrFor(day));
    else openDay(new Date(year, month, day));
  };

  const pickedDateObj = new Date(`${pickedDate}T00:00:00`);
  const pickedBookings = bookings.filter((b) => b.booking_date === pickedDate).sort(byTime);
  const pickedOverride = overrides.find((o) => o.override_date === pickedDate);

  // Compute hours for the open day (override beats defaults)
  const hoursForSelected = (() => {
    if (!selectedDate) return defaultHours;
    const ds = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, "0")}-${String(selectedDate.getDate()).padStart(2, "0")}`;
    const ov = overrides.find((o) => o.override_date === ds);
    if (ov && !ov.closed && ov.open_time && ov.close_time) {
      return { start: parseInt(ov.open_time.slice(0, 2)), end: parseInt(ov.close_time.slice(0, 2)) || defaultHours.end };
    }
    return defaultHours;
  })();

  const selectedClosed = (() => {
    if (!selectedDate) return false;
    const ds = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, "0")}-${String(selectedDate.getDate()).padStart(2, "0")}`;
    return !!overrides.find((o) => o.override_date === ds)?.closed;
  })();

  return (
    <>
      <SectionCard
        title="Calendar"
        actions={
          <div className="flex items-center gap-1 sm:gap-2">
            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Previous month" onClick={() => goToMonth(new Date(year, month - 1))}>
              <ChevronLeft size={16} />
            </Button>
            <span className="text-sm font-medium text-foreground min-w-[110px] sm:min-w-[140px] text-center">{monthName}</span>
            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Next month" onClick={() => goToMonth(new Date(year, month + 1))}>
              <ChevronRight size={16} />
            </Button>
            <Button variant="outline" size="sm" className="h-8" onClick={() => goToMonth(new Date())}>
              Today
            </Button>
          </div>
        }
      >
        <div className="grid grid-cols-7 gap-1 mb-2">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
            <div key={d} className="text-xs text-muted-foreground text-center py-1 font-medium">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {days.map((day, idx) => {
            if (!day) return <div key={`e-${idx}`} />;
            const dayBookings = getBookingsForDay(day);
            const ov = getOverrideForDay(day);
            const picked = dateStrFor(day) === pickedDate;
            const todayCls = isToday(day)
              ? "ring-1 ring-primary border-primary/60 bg-primary/5"
              : "border-border bg-secondary/30";
            return (
              <div
                key={day}
                role="button"
                tabIndex={0}
                aria-label={`${day} ${monthName}, ${dayBookings.length} booking${dayBookings.length === 1 ? "" : "s"}`}
                onClick={() => handleDayClick(day)}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    handleDayClick(day);
                  }
                }}
                className={`min-h-[52px] md:min-h-[96px] min-w-0 cursor-pointer p-1 md:p-1.5 rounded-md border text-xs text-left transition-colors hover:bg-primary/10 hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${todayCls} ${ov?.closed ? "bg-muted/60 text-muted-foreground" : ""} ${picked ? "max-md:ring-2 max-md:ring-primary max-md:bg-primary/10" : ""}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className={`font-medium ${isToday(day) ? "text-primary" : ov?.closed ? "text-muted-foreground" : "text-foreground"}`}>{day}</span>
                  {ov && (
                    <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                      <span className={ov.closed ? "h-2 w-2 rounded-sm bg-muted-foreground/60" : "h-2 w-2 rounded-full border-2 border-warning"} />
                      <span className="hidden md:inline">{ov.closed ? "Closed" : "Custom"}</span>
                    </span>
                  )}
                </div>
                {dayBookings.length > 0 && (
                  <>
                    <div className="md:hidden flex items-center gap-1 mt-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                      <span className="text-[10px] font-medium text-foreground">{dayBookings.length}</span>
                    </div>
                    <div className="hidden md:block mt-1 space-y-0.5">
                      {dayBookings.slice(0, 3).map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setBookingDetail(b);
                          }}
                          className={`block w-full truncate rounded px-1 py-0.5 text-left text-[11px] font-medium hover:opacity-80 ${statusTone(b.status)}`}
                        >
                          {(b.booking_time || "").slice(0, 5)} {shortName(b.client_name)}
                        </button>
                      ))}
                      {dayBookings.length > 3 && (
                        <span className="block px-1 text-[11px] text-muted-foreground">+{dayBookings.length - 3} more</span>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-primary" /> Booking</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-muted-foreground/60" /> Closed</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full border-2 border-warning" /> Custom hours</span>
        </div>

        {/* Phones: the picked day's bookings */}
        <div className="md:hidden mt-4 border-t border-border pt-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              {pickedDateObj.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
            </h3>
            {pickedOverride && (
              <span className="text-xs text-muted-foreground">{pickedOverride.closed ? "Closed" : "Custom hours"}</span>
            )}
          </div>
          {pickedBookings.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No bookings this day.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {pickedBookings.map((b) => (
                <li key={b.id}>
                  <button
                    type="button"
                    onClick={() => setBookingDetail(b)}
                    className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-md border border-border bg-card px-3 py-2 text-left ${isActive(b) ? "" : "opacity-60"}`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground">
                        {(b.booking_time || "").slice(0, 5)} · {b.service}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">{b.client_name}</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium capitalize ${statusTone(b.status)}`}>
                      {b.status.replace(/_/g, " ")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button variant="outline" className="min-h-11" onClick={() => openDay(pickedDateObj)}>
              Full schedule
            </Button>
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => {
                setOverrideDate(pickedDateObj);
                setOverrideOpen(true);
              }}
            >
              Change hours
            </Button>
          </div>
        </div>

        <p className="hidden md:block text-xs text-muted-foreground mt-3">
          Tip: click a day to view its schedule or set custom hours; click a booking to open it.
        </p>
      </SectionCard>

      <DayScheduleDialog
          employeeNames={employeeNames}
          resourceNames={resourceNames}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        date={selectedDate}
        bookings={bookings}
        startHour={hoursForSelected.start}
        endHour={hoursForSelected.end}
        closed={selectedClosed}
        onEditHours={() => {
          setOverrideDate(selectedDate);
          setOverrideOpen(true);
        }}
        onBookingClick={(b) => setBookingDetail(b as Booking)}
      />

      <DateOverrideDialog
        open={overrideOpen}
        onOpenChange={setOverrideOpen}
        date={overrideDate}
        userId={userId}
        onSaved={fetchAll}
      />

      <BookingDetailDialog
        booking={bookingDetail}
        open={!!bookingDetail}
        onOpenChange={(o) => !o && setBookingDetail(null)}
        ownerId={userId}
      />
    </>
  );
};

export default CalendarView;
