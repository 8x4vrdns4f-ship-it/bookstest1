import { describe, expect, it } from "vitest";
import { bookingCoverageReason, countsForCoverage, netShiftHours, planCopyWeek, quickTimes, teamHoursForDate, wageEstimate, wageForHours, type BookingLike, type ShiftLike } from "@/lib/shiftsMath";

const shift = (id: string, employee = "e1", date = "2026-12-14", start = "09:00", end = "17:00"): ShiftLike => ({ id, employee_id: employee, shift_date: date, start_time: start, end_time: end, is_override: false });
const booking = (patch: Partial<BookingLike> = {}): BookingLike => ({ id: "b1", booking_date: "2026-12-14", booking_time: "10:00", duration_minutes: 60, assigned_employee_id: null, client_name: "Ada Lovelace", service: "Cut", status: "confirmed", ...patch });

describe("quick times", () => {
  it("offers usual and opening hours, then three distinct popular week times", () => {
    const week = [shift("1"), shift("2", "e2"), shift("3", "e2", "2026-12-15", "10:00", "18:00"), shift("4", "e2", "2026-12-16", "10:00", "18:00"), shift("5", "e2", "2026-12-17", "12:00", "16:00"), shift("6", "e2", "2026-12-18", "08:00", "12:00")];
    const result = quickTimes({ weekdays: [1], start_time: "09:00", end_time: "17:00" }, { open: "08:00", close: "20:00", closed: false }, week);
    expect(result.map((row) => row.label)).toEqual(["Usual hours", "Opening hours", "Used this week", "Used this week", "Used this week"]);
    expect(result[2]).toMatchObject({ start: "10:00", end: "18:00" });
    expect(new Set(result.map((row) => `${row.start}-${row.end}`)).size).toBe(result.length);
  });
  it("puts saved types first with their breaks and skips duplicate times", () => {
    const types = [
      { id: "t1", name: "Early", start_time: "07:00", end_time: "15:00", break_minutes: 30 },
      { id: "t2", name: "Late", start_time: "12:00", end_time: "20:00", break_minutes: 45 },
      { id: "t3", name: "Usual copy", start_time: "09:00", end_time: "17:00", break_minutes: 15 },
    ];
    const result = quickTimes({ weekdays: [1], start_time: "09:00", end_time: "17:00" }, undefined, [shift("1", "e1", "2026-12-14", "12:00", "20:00")], types);
    expect(result.map((row) => row.label)).toEqual(["Early", "Late", "Usual copy"]);
    expect(result[0]).toMatchObject({ start: "07:00", end: "15:00", breakMinutes: 30 });
  });
  it("omits a closed opening and invalid times", () => {
    expect(quickTimes(undefined, { open: "09:00", close: "17:00", closed: true }, [])).toEqual([]);
    expect(quickTimes(undefined, undefined, [shift("1", "e1", "2026-12-14", "17:00", "09:00")])).toEqual([]);
  });
});

describe("copy week planning", () => {
  const base = { sourceWeekStart: "2026-12-14", employeeIds: ["e1"], shifts: [shift("source")], skips: [], timeOff: [], hours: null, closedDates: [] };
  it("fills only genuinely empty days and never copies Off in fill mode", () => {
    const sourceWeek = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"].map((date, index) => shift(`source-${index}`, "e1", date));
    const plan = planCopyWeek({ ...base, weeks: 1, mode: "empty", shifts: [...sourceWeek, shift("target", "e1", "2026-12-21")], skips: [{ employee_id: "e1", skip_date: "2026-12-22" }] });
    expect(plan.operations.map((row) => row.date)).toEqual(["2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"]);
    expect(plan.operations.every((row) => row.shift?.start === "09:00")).toBe(true);
  });
  it("copies only source shifts into 1, 2 or 4 weeks as one-off operations", () => {
    for (const weeks of [1, 2, 4] as const) {
      const plan = planCopyWeek({ ...base, weeks, mode: "empty" });
      expect(plan.operations).toHaveLength(weeks);
      expect(plan.operations.every((row) => row.employeeId === "e1" && row.skip === "delete")).toBe(true);
    }
  });
  it("skips approved holiday and weekly or override closures", () => {
    const plan = planCopyWeek({ ...base, weeks: 1, mode: "replace", timeOff: [{ employee_id: "e1", start_date: "2026-12-21", end_date: "2026-12-21" }], closedDates: ["2026-12-22"], hours: { wed: { open: "09:00", close: "17:00", closed: true } } });
    expect(plan.skipped).toBe(3);
    expect(plan.operations.map((row) => row.date)).not.toContain("2026-12-21");
    expect(plan.operations.map((row) => row.date)).not.toContain("2026-12-22");
    expect(plan.operations.map((row) => row.date)).not.toContain("2026-12-23");
  });
  it("replace deletes a target before its shift and removes its skip", () => {
    const plan = planCopyWeek({ ...base, weeks: 1, mode: "replace", shifts: [shift("source"), shift("target", "e1", "2026-12-21")], skips: [{ employee_id: "e1", skip_date: "2026-12-21" }] });
    expect(plan.operations[0]).toMatchObject({ deleteShiftIds: ["target"], skip: "delete", shift: { start: "09:00", end: "17:00" } });
  });
  it("replace copies an Off day by deleting the target and upserting a skip", () => {
    const plan = planCopyWeek({ ...base, weeks: 1, mode: "replace", shifts: [shift("target", "e1", "2026-12-21")] });
    expect(plan.operations[0]).toMatchObject({ date: "2026-12-21", deleteShiftIds: ["target"], skip: "upsert", shift: undefined });
  });
  it("copies the source shift's unpaid break in both modes", () => {
    const source = { ...shift("source"), break_minutes: 30 };
    for (const mode of ["empty", "replace"] as const) {
      const plan = planCopyWeek({ ...base, weeks: 1, mode, shifts: [source] });
      expect(plan.operations[0].shift).toEqual({ start: "09:00", end: "17:00", breakMinutes: 30 });
    }
  });
});

describe("booking coverage", () => {
  it("accepts an unassigned booking fully inside any working shift", () => {
    expect(bookingCoverageReason(booking(), [shift("1")], [])).toBeNull();
  });
  it("rejects a booking that starts inside but ends after a shift", () => {
    expect(bookingCoverageReason(booking({ booking_time: "16:30" }), [shift("1")], [])).toBe("No working shift covers the whole booking");
  });
  it("ignores a covering employee who is on approved holiday", () => {
    expect(bookingCoverageReason(booking(), [shift("1")], [{ employee_id: "e1", start_date: "2026-12-14", end_date: "2026-12-14" }])).not.toBeNull();
  });
  it("requires the assigned employee to cover it even when someone else does", () => {
    expect(bookingCoverageReason(booking({ assigned_employee_id: "e2" }), [shift("1")], [])).toBe("Assigned staff member is not on shift for the whole booking");
    expect(bookingCoverageReason(booking({ assigned_employee_id: "e1" }), [shift("1")], [])).toBeNull();
  });
  it("reports assigned holiday separately", () => {
    expect(bookingCoverageReason(booking({ assigned_employee_id: "e1" }), [shift("1")], [{ employee_id: "e1", start_date: "2026-12-01", end_date: "2026-12-31" }])).toBe("Assigned staff member is on approved holiday");
  });
  it("excludes exactly cancelled, declined and expired bookings", () => {
    expect(["cancelled", "declined", "expired"].map(countsForCoverage)).toEqual([false, false, false]);
    expect(countsForCoverage("confirmed")).toBe(true);
  });
});

describe("team hours", () => {
  it("sums working shifts and excludes approved holiday", () => {
    expect(teamHoursForDate("2026-12-14", [shift("1"), shift("2", "e2", "2026-12-14", "10:00", "12:30")], [])).toBe(10.5);
    expect(teamHoursForDate("2026-12-14", [shift("1")], [{ employee_id: "e1", start_date: "2026-12-14", end_date: "2026-12-14" }])).toBe(0);
  });
});

describe("net hours and wage estimates", () => {
  it("subtracts unpaid breaks without making hours negative", () => {
    expect(netShiftHours("09:00", "17:00", 30)).toBe(7.5);
    expect(netShiftHours("09:00", "09:15", 30)).toBe(0);
    expect(teamHoursForDate("2026-12-14", [{ ...shift("1"), break_minutes: 30 }], [])).toBe(7.5);
  });
  it("calculates pay from net hours and leaves unset pay and holidays out", () => {
    const shifts = [{ ...shift("1"), break_minutes: 30 }, shift("2", "e2", "2026-12-14", "10:00", "12:30")];
    expect(wageForHours(32, 11)).toBe(352);
    expect(wageEstimate(shifts, [], { e1: 10 })).toEqual({ total: 75, missingPay: 1 });
    expect(wageEstimate([shift("1")], [{ employee_id: "e1", start_date: "2026-12-14", end_date: "2026-12-14" }], { e1: 10 })).toEqual({ total: 0, missingPay: 0 });
  });
});
