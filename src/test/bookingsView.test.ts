import { describe, expect, it } from "vitest";
import { dayHeading, groupByDay, tabBookings, tabCounts } from "@/lib/bookingsView";

const today = "2026-12-17";
const b = (id: string, date: string, time: string, status: string, extra: Record<string, unknown> = {}) => ({
  id, booking_date: date, booking_time: time, status, assigned_employee_id: "e1" as string | null, payment_status: null as string | null, ...extra,
});
const list = [
  b("old-done", "2026-12-01", "10:00:00", "completed"),
  b("old-pending", "2026-12-10", "10:00:00", "pending"),
  b("today-late", today, "15:00:00", "confirmed"),
  b("today-early", today, "09:30:00", "confirmed", { assigned_employee_id: null }),
  b("today-cancelled", today, "11:00:00", "cancelled"),
  b("tomorrow", "2026-12-18", "09:00:00", "confirmed"),
  b("refund", "2026-12-05", "09:00:00", "cancelled", { payment_status: "refund_failed" }),
  b("dispute", "2026-12-06", "09:00:00", "completed", { payment_status: "disputed" }),
];
const ids = (tab: Parameters<typeof tabBookings>[1], hasStaff = true) => tabBookings(list, tab, today, hasStaff).map((x) => x.id);

describe("bookings tabs", () => {
  it("Upcoming is today onwards, not cancelled/declined/completed, soonest first", () => {
    expect(ids("upcoming")).toEqual(["today-early", "today-late", "tomorrow"]);
  });
  it("Today shows every booking dated today", () => {
    expect(ids("today")).toEqual(["today-early", "today-cancelled", "today-late"]);
  });
  it("Needs action is pending, unassigned and failed refunds or disputes", () => {
    expect(ids("action")).toEqual(["refund", "dispute", "old-pending", "today-early"]);
    expect(ids("action", false)).toEqual(["refund", "dispute", "old-pending"]);
  });
  it("Past is before today, newest first", () => {
    expect(ids("past")).toEqual(["old-pending", "dispute", "refund", "old-done"]);
  });
  it("counts every tab", () => {
    expect(tabCounts(list, today, true)).toEqual({ upcoming: 3, today: 3, action: 4, past: 4, all: 8 });
  });
  it("groups by day with Today / Tomorrow / date headings", () => {
    const groups = groupByDay(tabBookings(list, "upcoming", today, true));
    expect(groups.map((g) => [dayHeading(g.date, today), g.items.length])).toEqual([["Today", 2], ["Tomorrow", 1]]);
    expect(dayHeading("2026-12-25", today)).toBe("Fri 25 Dec");
    expect(dayHeading("2027-01-04", today)).toBe("Mon 4 Jan 2027");
  });
});
