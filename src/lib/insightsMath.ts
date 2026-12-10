/**
 * Pure maths for the Insights page: date ranges, filters, KPIs, buckets,
 * lead time, rebooking and CSV rows. No React, no network.
 */

export type InsightBooking = {
  id: string;
  created_at: string;
  booking_date: string;
  booking_time: string;
  status: string;
  payment_status: string;
  service: string | null;
  service_id: string | null;
  assigned_employee_id: string | null;
  resource_id: string | null;
  client_email: string | null;
  client_name: string | null;
  charge_amount: number | null;
  deposit_amount: number | null;
  service_price: number | null;
  stripe_payment_intent_id?: string | null;
  refund_amount?: number | null;
  party_size?: number | null;
  promo_code_id?: string | null;
  duration_minutes?: number | null;
};

/* ---------------- Dates ---------------- */

export function isoDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const toUtc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export function addDays(iso: string, n: number) {
  const d = new Date(toUtc(iso) + n * 86400000);
  return d.toISOString().slice(0, 10);
}
export function daysBetween(a: string, b: string) {
  return Math.round((toUtc(b) - toUtc(a)) / 86400000);
}
export const isValidIso = (s: string | null | undefined): s is string =>
  !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUtc(s));

export type RangePreset = "today" | "7d" | "30d" | "90d" | "this_month" | "last_month" | "this_year" | "custom";

export const RANGE_PRESETS: { key: RangePreset; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "this_month", label: "This month" },
  { key: "last_month", label: "Last month" },
  { key: "this_year", label: "This year" },
  { key: "custom", label: "Custom" },
];

export type DateRange = { from: string; to: string };

export function resolveRange(preset: RangePreset, now: Date, custom?: Partial<DateRange>): DateRange {
  const today = isoDate(now);
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "7d":
      return { from: addDays(today, -6), to: today };
    case "90d":
      return { from: addDays(today, -89), to: today };
    case "this_month":
      return { from: `${today.slice(0, 8)}01`, to: today };
    case "last_month": {
      const firstThis = `${today.slice(0, 8)}01`;
      const lastPrev = addDays(firstThis, -1);
      return { from: `${lastPrev.slice(0, 8)}01`, to: lastPrev };
    }
    case "this_year":
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case "custom": {
      const f = isValidIso(custom?.from) ? custom!.from! : addDays(today, -29);
      const t = isValidIso(custom?.to) ? custom!.to! : today;
      return f <= t ? { from: f, to: t } : { from: t, to: f };
    }
    case "30d":
    default:
      return { from: addDays(today, -29), to: today };
  }
}

/** Same length, immediately before. */
export function previousRange(r: DateRange): DateRange {
  const len = daysBetween(r.from, r.to) + 1;
  return { from: addDays(r.from, -len), to: addDays(r.from, -1) };
}

/* ---------------- Filters ---------------- */

export type StatusGroup = "completed" | "upcoming" | "cancelled" | "declined" | "no_show";
export const STATUS_GROUPS: { key: StatusGroup; label: string }[] = [
  { key: "completed", label: "Completed" },
  { key: "upcoming", label: "Confirmed/upcoming" },
  { key: "cancelled", label: "Cancelled" },
  { key: "declined", label: "Declined" },
  { key: "no_show", label: "No-show" },
];

export function statusGroup(status: string): StatusGroup | "other" {
  const s = (status || "").toLowerCase();
  if (s === "completed") return "completed";
  if (s === "no_show") return "no_show";
  if (s === "declined") return "declined";
  if (s.startsWith("cancel") || s === "expired") return "cancelled";
  if (["confirmed", "pending", "in_progress", "checked_in"].includes(s)) return "upcoming";
  return "other";
}

export type BookingType = "all" | "paid" | "manual";
export const UNASSIGNED = "unassigned";

export type InsightFilters = {
  staff: string[];
  services: string[];
  statuses: StatusGroup[];
  type: BookingType;
  resources: string[];
};
export const EMPTY_FILTERS: InsightFilters = { staff: [], services: [], statuses: [], type: "all", resources: [] };

export const serviceKey = (b: InsightBooking) =>
  b.service_id ?? (b.service ? `name:${b.service}` : "name:Service");

export function matchesFilters(b: InsightBooking, f: InsightFilters) {
  if (f.staff.length && !f.staff.includes(b.assigned_employee_id ?? UNASSIGNED)) return false;
  if (f.services.length && !f.services.includes(serviceKey(b))) return false;
  if (f.statuses.length) {
    const g = statusGroup(b.status);
    if (g === "other" || !f.statuses.includes(g)) return false;
  }
  if (f.type === "paid" && !b.stripe_payment_intent_id) return false;
  if (f.type === "manual" && b.stripe_payment_intent_id) return false;
  if (f.resources.length && (!b.resource_id || !f.resources.includes(b.resource_id))) return false;
  return true;
}
export const applyFilters = (rows: InsightBooking[], f: InsightFilters) => rows.filter((b) => matchesFilters(b, f));

export function activeFilterCount(f: InsightFilters) {
  return f.staff.length + f.services.length + f.statuses.length + (f.type !== "all" ? 1 : 0) + f.resources.length;
}

/* URL query string */
export type InsightsQuery = { preset: RangePreset; custom: Partial<DateRange>; filters: InsightFilters };
const list = (v: string | null) => (v ? v.split(",").filter(Boolean) : []);

export function parseQuery(sp: URLSearchParams): InsightsQuery {
  const r = sp.get("range") as RangePreset | null;
  const preset = RANGE_PRESETS.some((p) => p.key === r) ? (r as RangePreset) : "30d";
  const type = sp.get("type");
  return {
    preset,
    custom: { from: sp.get("from") ?? undefined, to: sp.get("to") ?? undefined },
    filters: {
      staff: list(sp.get("staff")),
      services: list(sp.get("service")),
      statuses: list(sp.get("status")).filter((s): s is StatusGroup => STATUS_GROUPS.some((g) => g.key === s)),
      type: type === "paid" || type === "manual" ? type : "all",
      resources: list(sp.get("resource")),
    },
  };
}

export function writeQuery(q: InsightsQuery): URLSearchParams {
  const sp = new URLSearchParams();
  if (q.preset !== "30d") sp.set("range", q.preset);
  if (q.preset === "custom") {
    if (q.custom.from) sp.set("from", q.custom.from);
    if (q.custom.to) sp.set("to", q.custom.to);
  }
  const f = q.filters;
  if (f.staff.length) sp.set("staff", f.staff.join(","));
  if (f.services.length) sp.set("service", f.services.join(","));
  if (f.statuses.length) sp.set("status", f.statuses.join(","));
  if (f.type !== "all") sp.set("type", f.type);
  if (f.resources.length) sp.set("resource", f.resources.join(","));
  return sp;
}

/* ---------------- Money ---------------- */

/** Money actually taken for a booking (deposit or full payment). Rule unchanged. */
export function bookingRevenue(b: InsightBooking) {
  if (b.payment_status !== "paid" && b.payment_status !== "captured" && b.payment_status !== "succeeded") return 0;
  return Number(b.charge_amount ?? b.deposit_amount ?? 0) || 0;
}

const REFUND_STATES = new Set(["refunded", "partially_refunded"]);

/**
 * Taken before refunds. Uses bookingRevenue for paid bookings; a booking that has
 * since been (partly) refunded was also taken first, so its original charge counts
 * here and the refund is shown separately.
 */
export function bookingTaken(b: InsightBooking) {
  const r = bookingRevenue(b);
  if (r) return r;
  if (REFUND_STATES.has(b.payment_status)) return Number(b.charge_amount ?? b.deposit_amount ?? 0) || 0;
  return 0;
}
export const bookingRefunded = (b: InsightBooking) => Math.max(0, Number(b.refund_amount ?? 0) || 0);
export const bookingNet = (b: InsightBooking) => bookingTaken(b) - bookingRefunded(b);

/* ---------------- KPIs ---------------- */

export type Kpis = {
  bookings: number;
  taken: number;
  refunded: number;
  net: number;
  paidCount: number;
  avgValue: number;
  completionRate: number;
  noShowRate: number;
  cancellationRate: number;
};

export function computeKpis(rows: InsightBooking[]): Kpis {
  let taken = 0, refunded = 0, paidCount = 0, completed = 0, noShow = 0, cancelled = 0;
  for (const b of rows) {
    const t = bookingTaken(b);
    taken += t;
    refunded += bookingRefunded(b);
    if (t > 0) paidCount += 1;
    const g = statusGroup(b.status);
    if (g === "completed") completed += 1;
    else if (g === "no_show") noShow += 1;
    else if (g === "cancelled" || g === "declined") cancelled += 1;
  }
  const n = rows.length;
  const net = taken - refunded;
  const pct = (x: number) => (n ? (x / n) * 100 : 0);
  return {
    bookings: n,
    taken,
    refunded,
    net,
    paidCount,
    avgValue: paidCount ? net / paidCount : 0,
    completionRate: pct(completed),
    noShowRate: pct(noShow),
    cancellationRate: pct(cancelled),
  };
}

export function pctChange(current: number, previous: number): number | null {
  if (!previous) return current > 0 ? 100 : null;
  return ((current - previous) / previous) * 100;
}

export type KpiKey = "net" | "bookings" | "avg" | "completion" | "noshow" | "cancellation";
export const KPI_PREDICATES: Record<KpiKey, (b: InsightBooking) => boolean> = {
  net: (b) => bookingTaken(b) > 0 || bookingRefunded(b) > 0,
  bookings: () => true,
  avg: (b) => bookingTaken(b) > 0,
  completion: (b) => statusGroup(b.status) === "completed",
  noshow: (b) => statusGroup(b.status) === "no_show",
  cancellation: (b) => ["cancelled", "declined"].includes(statusGroup(b.status)),
};
export function kpiValue(k: Kpis, key: KpiKey) {
  return { net: k.net, bookings: k.bookings, avg: k.avgValue, completion: k.completionRate, noshow: k.noShowRate, cancellation: k.cancellationRate }[key];
}

/* ---------------- Time buckets ---------------- */

export type Bucket = { key: string; start: string; end: string; label: string };

/** Day buckets up to 45 days, Monday-start weeks beyond. */
export function makeBuckets(r: DateRange): Bucket[] {
  const len = daysBetween(r.from, r.to) + 1;
  const out: Bucket[] = [];
  const fmt = (iso: string) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  if (len <= 45) {
    for (let i = 0; i < len; i++) {
      const d = addDays(r.from, i);
      out.push({ key: d, start: d, end: d, label: fmt(d) });
    }
    return out;
  }
  let start = r.from;
  while (start <= r.to) {
    const dow = new Date(`${start}T00:00:00Z`).getUTCDay(); // 0 Sun
    const toSun = (7 - dow) % 7;
    let end = addDays(start, toSun);
    if (end > r.to) end = r.to;
    out.push({ key: start, start, end, label: fmt(start) });
    start = addDays(end, 1);
  }
  return out;
}

export function bucketIndex(buckets: Bucket[], iso: string) {
  for (let i = 0; i < buckets.length; i++) if (iso >= buckets[i].start && iso <= buckets[i].end) return i;
  return -1;
}

export type SeriesPoint = { label: string; bookings: number; net: number; prevBookings: number; prevNet: number; bucket: Bucket };

/** Current series plus the previous period aligned by position. */
export function buildSeries(cur: InsightBooking[], prev: InsightBooking[], range: DateRange): SeriesPoint[] {
  const buckets = makeBuckets(range);
  const prevBuckets = makeBuckets(previousRange(range));
  const pts = buckets.map((bucket) => ({ label: bucket.label, bookings: 0, net: 0, prevBookings: 0, prevNet: 0, bucket }));
  for (const b of cur) {
    const i = bucketIndex(buckets, b.booking_date);
    if (i >= 0) { pts[i].bookings += 1; pts[i].net += bookingNet(b); }
  }
  for (const b of prev) {
    const i = bucketIndex(prevBuckets, b.booking_date);
    if (i >= 0 && i < pts.length) { pts[i].prevBookings += 1; pts[i].prevNet += bookingNet(b); }
  }
  return pts;
}

/** Per-bucket KPI values, for sparklines. */
export function kpiSparkline(rows: InsightBooking[], range: DateRange, key: KpiKey): number[] {
  const buckets = makeBuckets(range);
  const groups: InsightBooking[][] = buckets.map(() => []);
  for (const b of rows) {
    const i = bucketIndex(buckets, b.booking_date);
    if (i >= 0) groups[i].push(b);
  }
  return groups.map((g) => kpiValue(computeKpis(g), key));
}

export const weekdayOf = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
export const hourOf = (time: string) => {
  const h = Number(String(time).slice(0, 2));
  return Number.isNaN(h) ? -1 : h;
};
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function weekdayCounts(rows: InsightBooking[]) {
  const c = new Array(7).fill(0);
  for (const b of rows) c[weekdayOf(b.booking_date)] += 1;
  return WEEKDAY_ORDER.map((d) => ({ day: d, label: DAY_NAMES[d], value: c[d] }));
}

export function hourCounts(rows: InsightBooking[]) {
  const m = new Map<number, number>();
  for (const b of rows) {
    const h = hourOf(b.booking_time);
    if (h >= 0) m.set(h, (m.get(h) ?? 0) + 1);
  }
  const hs = [...m.keys()].sort((a, b) => a - b);
  if (!hs.length) return [];
  const out: { hour: number; label: string; value: number }[] = [];
  for (let h = hs[0]; h <= hs[hs.length - 1]; h++) out.push({ hour: h, label: String(h).padStart(2, "0"), value: m.get(h) ?? 0 });
  return out;
}

export function heatmap(rows: InsightBooking[]) {
  const hours = hourCounts(rows).map((h) => h.hour);
  const grid = WEEKDAY_ORDER.map((d) => ({ day: d, label: DAY_NAMES[d], cells: hours.map((h) => ({ hour: h, value: 0 })) }));
  let max = 0;
  for (const b of rows) {
    const row = grid.find((g) => g.day === weekdayOf(b.booking_date));
    const cell = row?.cells.find((c) => c.hour === hourOf(b.booking_time));
    if (cell) { cell.value += 1; max = Math.max(max, cell.value); }
  }
  return { hours, grid, max };
}

/* ---------------- Lead time ---------------- */

export const LEAD_BUCKETS = [
  { key: "same", label: "Same day", min: -Infinity, max: 0 },
  { key: "1-2", label: "1-2 days", min: 1, max: 2 },
  { key: "3-7", label: "3-7 days", min: 3, max: 7 },
  { key: "8-14", label: "1-2 weeks", min: 8, max: 14 },
  { key: "15+", label: "2+ weeks", min: 15, max: Infinity },
] as const;

/** Days from when the booking was made (local date) to the booking date. */
export function leadDays(b: InsightBooking) {
  const made = new Date(b.created_at);
  if (Number.isNaN(made.getTime())) return null;
  return daysBetween(isoDate(made), b.booking_date);
}
export function leadBucketKey(b: InsightBooking) {
  const d = leadDays(b);
  if (d === null) return null;
  return LEAD_BUCKETS.find((x) => d >= x.min && d <= x.max)!.key;
}
export function leadTimeHistogram(rows: InsightBooking[]) {
  return LEAD_BUCKETS.map((lb) => ({ key: lb.key, label: lb.label, value: rows.filter((b) => leadBucketKey(b) === lb.key).length }));
}

/* ---------------- Breakdowns ---------------- */

export type BreakdownRow = {
  key: string;
  label: string;
  bookings: number;
  net: number;
  avg: number;
  completedPct: number;
  noShowPct: number;
  cancelPct: number;
};

export function breakdown(rows: InsightBooking[], keyOf: (b: InsightBooking) => string | null, nameOf: (k: string) => string): BreakdownRow[] {
  const groups = new Map<string, InsightBooking[]>();
  for (const b of rows) {
    const k = keyOf(b);
    if (k === null) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(b);
  }
  return [...groups.entries()]
    .map(([key, g]) => {
      const k = computeKpis(g);
      return { key, label: nameOf(key), bookings: k.bookings, net: k.net, avg: k.avgValue, completedPct: k.completionRate, noShowPct: k.noShowRate, cancelPct: k.cancellationRate };
    })
    .sort((a, b) => b.bookings - a.bookings);
}

export const clientKey = (b: InsightBooking) => (b.client_email || b.client_name || "").trim().toLowerCase() || null;

export function clientSplit(rows: InsightBooking[]) {
  const seen = new Map<string, number>();
  for (const b of rows) {
    const k = clientKey(b);
    if (k) seen.set(k, (seen.get(k) ?? 0) + 1);
  }
  let returning = 0;
  seen.forEach((v) => { if (v > 1) returning += 1; });
  return { total: seen.size, returning, fresh: seen.size - returning };
}

export function topClients(rows: InsightBooking[], limit = 10) {
  const m = new Map<string, { key: string; name: string; bookings: number; spend: number }>();
  for (const b of rows) {
    const k = clientKey(b);
    if (!k) continue;
    const cur = m.get(k) ?? { key: k, name: b.client_name || b.client_email || "Client", bookings: 0, spend: 0 };
    cur.bookings += 1;
    cur.spend += bookingNet(b);
    m.set(k, cur);
  }
  return [...m.values()].sort((a, b) => b.bookings - a.bookings || b.spend - a.spend).slice(0, limit);
}

/**
 * Rebooking rate: of clients with a completed booking whose 60-day follow-up window
 * lies fully inside the loaded range, how many have another (not cancelled/declined)
 * booking within 60 days after it. Returns null when no client qualifies.
 */
export function rebookingRate(rows: InsightBooking[], range: DateRange, windowDays = 60) {
  const byClient = new Map<string, InsightBooking[]>();
  for (const b of rows) {
    const k = clientKey(b);
    if (!k) continue;
    if (!byClient.has(k)) byClient.set(k, []);
    byClient.get(k)!.push(b);
  }
  let eligible = 0, rebooked = 0;
  byClient.forEach((list) => {
    const firstDone = list
      .filter((b) => statusGroup(b.status) === "completed" && addDays(b.booking_date, windowDays) <= range.to)
      .sort((a, b) => a.booking_date.localeCompare(b.booking_date))[0];
    if (!firstDone) return;
    eligible += 1;
    const limit = addDays(firstDone.booking_date, windowDays);
    const again = list.some(
      (b) => b.id !== firstDone.id && b.booking_date > firstDone.booking_date && b.booking_date <= limit &&
        !["cancelled", "declined"].includes(statusGroup(b.status)),
    );
    if (again) rebooked += 1;
  });
  return eligible ? { eligible, rebooked, rate: (rebooked / eligible) * 100 } : null;
}

/* ---------------- Callouts ---------------- */

export function callouts(rows: InsightBooking[], serviceName: (k: string) => string, minRows = 3): string[] {
  const out: string[] = [];
  if (rows.length < minRows) return out;
  const days = weekdayCounts(rows);
  const busiest = [...days].sort((a, b) => b.value - a.value)[0];
  const quietest = [...days].sort((a, b) => a.value - b.value)[0];
  if (busiest.value > 0 && busiest.label !== quietest.label) {
    const drop = Math.round(((busiest.value - quietest.value) / busiest.value) * 100);
    out.push(`${busiest.label} is your busiest day; ${quietest.label} is the quietest with ${drop}% fewer bookings.`);
  }
  const svc = breakdown(rows, serviceKey, serviceName);
  if (svc.length) out.push(`${svc[0].label} accounts for ${Math.round((svc[0].bookings / rows.length) * 100)}% of your bookings in this period.`);

  const overall = computeKpis(rows).noShowRate;
  const worst = svc.filter((s) => s.bookings >= 5).sort((a, b) => b.noShowPct - a.noShowPct)[0];
  if (worst && worst.noShowPct >= 10 && worst.noShowPct >= overall * 1.5 && svc.length > 1) {
    out.push(`${worst.label} has a ${Math.round(worst.noShowPct)}% no-show rate, well above your ${Math.round(overall)}% average. A deposit on that service could help.`);
  }

  const lead = leadTimeHistogram(rows);
  const topLead = [...lead].sort((a, b) => b.value - a.value)[0];
  if (topLead && topLead.value > 0) {
    const share = Math.round((topLead.value / rows.length) * 100);
    out.push(
      topLead.key === "same"
        ? `Most clients (${share}%) book on the same day.`
        : `Most clients book ${topLead.label.toLowerCase()} ahead (${share}%).`,
    );
  }

  const cs = clientSplit(rows);
  if (cs.total > 0) out.push(`${Math.round((cs.returning / cs.total) * 100)}% of clients in this period booked more than once.`);

  const hours = hourCounts(rows);
  if (hours.length) {
    const peak = [...hours].sort((a, b) => b.value - a.value)[0];
    out.push(`Your peak hour is ${peak.label}:00. Make sure you have cover then.`);
  }
  return out.slice(0, 5);
}

/* ---------------- CSV ---------------- */

export function csvRows(
  rows: InsightBooking[],
  names: { service: (b: InsightBooking) => string; staff: (b: InsightBooking) => string },
): string[][] {
  const header = ["date", "time", "client", "service", "staff", "status", "payment_status", "taken", "refunded", "net"];
  return [
    header,
    ...rows.map((b) => [
      b.booking_date,
      String(b.booking_time).slice(0, 5),
      b.client_name ?? "",
      names.service(b),
      names.staff(b),
      b.status,
      b.payment_status,
      bookingTaken(b).toFixed(2),
      bookingRefunded(b).toFixed(2),
      bookingNet(b).toFixed(2),
    ]),
  ];
}
export const toCsv = (rows: string[][]) =>
  rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");

/* ---------------- Paging ---------------- */

/**
 * Fetch every row through 0-based inclusive [from, to] pages of `pageSize`.
 * Stops on the first short page.
 */
export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => Promise<{ data: T[] | null; error: unknown }>,
  pageSize = 1000,
  maxPages = 200,
): Promise<T[]> {
  const out: T[] = [];
  for (let p = 0; p < maxPages; p++) {
    const { data, error } = await fetchPage(p * pageSize, p * pageSize + pageSize - 1);
    if (error) throw error;
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < pageSize) break;
  }
  return out;
}
