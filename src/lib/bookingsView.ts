import { addDays, format, parseISO } from "date-fns";

export type BookingsTab = "upcoming" | "today" | "action" | "past" | "all";

export const BOOKING_TABS: { id: BookingsTab; label: string }[] = [
  { id: "upcoming", label: "Upcoming" },
  { id: "today", label: "Today" },
  { id: "action", label: "Needs action" },
  { id: "past", label: "Past" },
  { id: "all", label: "All" },
];

type BookingLike = {
  booking_date: string;
  booking_time: string;
  status: string;
  assigned_employee_id: string | null;
  payment_status?: string | null;
};

const CLOSED = ["cancelled", "declined", "completed"];

export const isUnassigned = (b: BookingLike) => !b.assigned_employee_id && !CLOSED.includes(b.status);

/** Whether a booking belongs on a tab. `today` is yyyy-MM-dd; `hasStaff` = the business has team members to assign. */
export function inTab(b: BookingLike, tab: BookingsTab, today: string, hasStaff: boolean) {
  switch (tab) {
    case "upcoming": return b.booking_date >= today && !CLOSED.includes(b.status);
    case "today": return b.booking_date === today;
    case "action":
      return b.status === "pending"
        || b.payment_status === "refund_failed"
        || b.payment_status === "disputed"
        || (hasStaff && b.booking_date >= today && isUnassigned(b));
    case "past": return b.booking_date < today;
    default: return true;
  }
}

/** Bookings for a tab: soonest first, except Past and All which are newest first. */
export function tabBookings<T extends BookingLike>(list: T[], tab: BookingsTab, today: string, hasStaff: boolean): T[] {
  const dir = tab === "past" || tab === "all" ? -1 : 1;
  return list
    .filter((b) => inTab(b, tab, today, hasStaff))
    .sort((a, b) => dir * `${a.booking_date} ${a.booking_time}`.localeCompare(`${b.booking_date} ${b.booking_time}`));
}

export function tabCounts(list: BookingLike[], today: string, hasStaff: boolean) {
  const counts = { upcoming: 0, today: 0, action: 0, past: 0, all: 0 } as Record<BookingsTab, number>;
  for (const b of list) for (const t of BOOKING_TABS) if (inTab(b, t.id, today, hasStaff)) counts[t.id]++;
  return counts;
}

/** "Today", "Tomorrow", otherwise "Fri 18 Dec" (with the year when it isn't this year). */
export function dayHeading(date: string, today: string) {
  if (date === today) return "Today";
  if (date === format(addDays(parseISO(today), 1), "yyyy-MM-dd")) return "Tomorrow";
  return format(parseISO(date), date.slice(0, 4) === today.slice(0, 4) ? "EEE d MMM" : "EEE d MMM yyyy");
}

/** Consecutive rows with the same date become one group; order is kept. */
export function groupByDay<T extends { booking_date: string }>(list: T[]) {
  const groups: { date: string; items: T[] }[] = [];
  for (const b of list) {
    const last = groups[groups.length - 1];
    if (last && last.date === b.booking_date) last.items.push(b);
    else groups.push({ date: b.booking_date, items: [b] });
  }
  return groups;
}
