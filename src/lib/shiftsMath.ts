import { addDays, format, parseISO } from "date-fns";

export type ShiftLike = {
  id: string;
  employee_id: string;
  shift_date: string;
  start_time: string;
  end_time: string;
  break_minutes?: number;
  is_override?: boolean;
};
export type ScheduleLike = { weekdays: number[]; start_time: string; end_time: string; break_minutes?: number };
export type ShiftType = { id: string; name: string; start_time: string; end_time: string; break_minutes: number };
export type DayHours = { open: string; close: string; closed: boolean };
export type TimeOffLike = { employee_id: string; start_date: string; end_date: string };
export type SkipLike = { employee_id: string; skip_date: string };
export type BookingLike = {
  id: string;
  booking_date: string;
  booking_time: string;
  duration_minutes: number;
  assigned_employee_id: string | null;
  client_name: string;
  service: string;
  status: string;
};

export const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export const ymd = (date: Date) => format(date, "yyyy-MM-dd");
export const minutes = (time: string) => {
  const [hours, mins] = time.slice(0, 5).split(":").map(Number);
  return hours * 60 + mins;
};
export const shiftHours = (start: string, end: string) => Math.max(0, (minutes(end) - minutes(start)) / 60);
export const netShiftHours = (start: string, end: string, breakMinutes = 0) =>
  Math.max(0, shiftHours(start, end) - Math.max(0, breakMinutes) / 60);
export const formatHours = (value: number) => Number.isInteger(value) ? `${value}h` : `${value.toFixed(1)}h`;
export const wageForHours = (hours: number, hourlyRate: number) => Math.round((hours * hourlyRate + Number.EPSILON) * 100) / 100;
export const BREAK_OPTIONS = [0, 15, 30, 45, 60] as const;
export const onApprovedLeave = (timeOff: TimeOffLike[], employeeId: string, date: string) =>
  timeOff.some((row) => row.employee_id === employeeId && row.start_date <= date && row.end_date >= date);

export type QuickTime = { key: string; label: string; start: string; end: string; breakMinutes?: number };
const timeKey = (start: string, end: string) => `${start.slice(0, 5)}-${end.slice(0, 5)}`;

/** Saved types first, then usual/opening hours and the three most-used distinct week times. */
export function quickTimes(
  schedule: ScheduleLike | undefined,
  opening: DayHours | undefined,
  weekShifts: ShiftLike[],
  shiftTypes: ShiftType[] = [],
): QuickTime[] {
  const result: QuickTime[] = [];
  const seen = new Set<string>();
  const add = (label: string, start: string, end: string, breakMinutes?: number) => {
    const key = timeKey(start, end);
    if (seen.has(key) || minutes(end) <= minutes(start)) return;
    seen.add(key);
    result.push({ key, label, start: start.slice(0, 5), end: end.slice(0, 5), ...(breakMinutes === undefined ? {} : { breakMinutes }) });
  };
  shiftTypes.forEach((type) => add(type.name, type.start_time, type.end_time, type.break_minutes));
  if (schedule?.weekdays.length) add("Usual hours", schedule.start_time, schedule.end_time);
  if (opening && !opening.closed) add("Opening hours", opening.open, opening.close);

  const counts = new Map<string, { start: string; end: string; count: number }>();
  weekShifts.forEach((shift) => {
    const start = shift.start_time.slice(0, 5);
    const end = shift.end_time.slice(0, 5);
    const key = timeKey(start, end);
    const current = counts.get(key);
    counts.set(key, { start, end, count: (current?.count ?? 0) + 1 });
  });
  [...counts.values()]
    .sort((a, b) => b.count - a.count || timeKey(a.start, a.end).localeCompare(timeKey(b.start, b.end)))
    .forEach(({ start, end }) => {
      if (result.filter((row) => row.label === "Used this week").length < 3) add("Used this week", start, end);
    });
  return result;
}

export type CopyMode = "empty" | "replace";
export type CopyOperation = {
  employeeId: string;
  date: string;
  deleteShiftIds: string[];
  shift?: { start: string; end: string; breakMinutes: number };
  skip: "delete" | "upsert";
};
export type CopyWeekPlan = { operations: CopyOperation[]; skipped: number };

/** Pure copy plan: no writes, and intentional Off skips count as occupied in fill mode. */
export function planCopyWeek(input: {
  sourceWeekStart: string;
  weeks: 1 | 2 | 4;
  mode: CopyMode;
  employeeIds: string[];
  shifts: ShiftLike[];
  skips: SkipLike[];
  timeOff: TimeOffLike[];
  hours: Record<string, DayHours> | null;
  closedDates: string[];
}): CopyWeekPlan {
  const operations: CopyOperation[] = [];
  let skipped = 0;
  const closed = new Set(input.closedDates);
  for (let week = 1; week <= input.weeks; week += 1) {
    for (let day = 0; day < 7; day += 1) {
      const sourceDate = ymd(addDays(parseISO(input.sourceWeekStart), day));
      const targetDate = ymd(addDays(parseISO(input.sourceWeekStart), week * 7 + day));
      const targetClosed = closed.has(targetDate) || !!input.hours?.[DAY_KEYS[parseISO(targetDate).getDay()]]?.closed;
      for (const employeeId of input.employeeIds) {
        if (targetClosed || onApprovedLeave(input.timeOff, employeeId, targetDate)) {
          skipped += 1;
          continue;
        }
        const source = input.shifts.find((row) => row.employee_id === employeeId && row.shift_date === sourceDate);
        const targets = input.shifts.filter((row) => row.employee_id === employeeId && row.shift_date === targetDate);
        const targetSkip = input.skips.some((row) => row.employee_id === employeeId && row.skip_date === targetDate);
        if (input.mode === "empty") {
          if (!source || targets.length > 0 || targetSkip) continue;
          operations.push({ employeeId, date: targetDate, deleteShiftIds: [], shift: { start: source.start_time.slice(0, 5), end: source.end_time.slice(0, 5), breakMinutes: source.break_minutes ?? 0 }, skip: "delete" });
          continue;
        }
        operations.push({
          employeeId,
          date: targetDate,
          deleteShiftIds: targets.map((row) => row.id),
          shift: source ? { start: source.start_time.slice(0, 5), end: source.end_time.slice(0, 5), breakMinutes: source.break_minutes ?? 0 } : undefined,
          skip: source ? "delete" : "upsert",
        });
      }
    }
  }
  return { operations, skipped };
}

export const countsForCoverage = (status: string) => !["cancelled", "declined", "expired"].includes(status);

/** Null means covered. A booking must fit fully inside a working, non-holiday shift. */
export function bookingCoverageReason(
  booking: BookingLike,
  shifts: ShiftLike[],
  timeOff: TimeOffLike[],
): string | null {
  const start = minutes(booking.booking_time);
  const end = start + Math.max(0, booking.duration_minutes);
  const fits = (shift: ShiftLike) =>
    shift.shift_date === booking.booking_date && minutes(shift.start_time) <= start && minutes(shift.end_time) >= end;

  if (booking.assigned_employee_id) {
    const employeeId = booking.assigned_employee_id;
    if (onApprovedLeave(timeOff, employeeId, booking.booking_date)) return "Assigned staff member is on approved holiday";
    const assignedShift = shifts.some((shift) => shift.employee_id === employeeId && fits(shift));
    return assignedShift ? null : "Assigned staff member is not on shift for the whole booking";
  }

  const anyoneWorking = shifts.some((shift) => fits(shift) && !onApprovedLeave(timeOff, shift.employee_id, booking.booking_date));
  return anyoneWorking ? null : "No working shift covers the whole booking";
}

export function teamHoursForDate(date: string, shifts: ShiftLike[], timeOff: TimeOffLike[]) {
  return shifts
    .filter((shift) => shift.shift_date === date && !onApprovedLeave(timeOff, shift.employee_id, date))
    .reduce((total, shift) => total + netShiftHours(shift.start_time, shift.end_time, shift.break_minutes), 0);
}

/** Total estimated wages and how many working people are excluded because pay is unset. */
export function wageEstimate(shifts: ShiftLike[], timeOff: TimeOffLike[], pay: Record<string, number>) {
  const working = shifts.filter((shift) => !onApprovedLeave(timeOff, shift.employee_id, shift.shift_date));
  const missingPay = new Set(working.filter((shift) => pay[shift.employee_id] === undefined).map((shift) => shift.employee_id)).size;
  const total = working.reduce((sum, shift) => {
    const rate = pay[shift.employee_id];
    return rate === undefined ? sum : sum + netShiftHours(shift.start_time, shift.end_time, shift.break_minutes) * rate;
  }, 0);
  return { total: wageForHours(total, 1), missingPay };
}
