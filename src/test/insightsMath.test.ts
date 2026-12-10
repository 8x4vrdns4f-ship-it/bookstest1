import { describe, expect, it } from "vitest";
import {
  applyFilters, bookingNet, bookingRevenue, buildSeries, computeKpis, csvRows, fetchAllPages, leadTimeHistogram,
  makeBuckets, parseQuery, previousRange, rebookingRate, resolveRange, writeQuery, EMPTY_FILTERS, UNASSIGNED,
  type InsightBooking,
} from "@/lib/insightsMath";

let n = 0;
const bk = (p: Partial<InsightBooking>): InsightBooking => ({
  id: `b${++n}`, created_at: "2026-12-01T10:00:00", booking_date: "2026-12-05", booking_time: "10:00:00",
  status: "completed", payment_status: "unpaid", service: "Cut", service_id: "s1", assigned_employee_id: "e1",
  resource_id: null, client_email: "a@x.com", client_name: "A", charge_amount: null, deposit_amount: null,
  service_price: null, stripe_payment_intent_id: null, refund_amount: null, ...p,
});
const now = new Date(2026, 11, 10, 12);

describe("ranges", () => {
  it("resolves presets", () => {
    expect(resolveRange("today", now)).toEqual({ from: "2026-12-10", to: "2026-12-10" });
    expect(resolveRange("7d", now)).toEqual({ from: "2026-12-04", to: "2026-12-10" });
    expect(resolveRange("this_month", now)).toEqual({ from: "2026-12-01", to: "2026-12-10" });
    expect(resolveRange("last_month", now)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(resolveRange("this_year", now)).toEqual({ from: "2026-01-01", to: "2026-12-10" });
    expect(resolveRange("custom", now, { from: "2026-03-10", to: "2026-03-01" })).toEqual({ from: "2026-03-01", to: "2026-03-10" });
  });
  it("previous period is the same length immediately before", () => {
    expect(previousRange({ from: "2026-12-04", to: "2026-12-10" })).toEqual({ from: "2026-11-27", to: "2026-12-03" });
    expect(previousRange({ from: "2026-11-01", to: "2026-11-30" })).toEqual({ from: "2026-10-02", to: "2026-10-31" });
    expect(previousRange({ from: "2026-12-10", to: "2026-12-10" })).toEqual({ from: "2026-12-09", to: "2026-12-09" });
  });
  it("uses days up to 45 and weeks beyond", () => {
    expect(makeBuckets({ from: "2026-11-01", to: "2026-12-15" })).toHaveLength(45);
    const w = makeBuckets(resolveRange("90d", now));
    expect(w.length).toBeLessThan(15);
    expect(w[0].start).toBe("2026-09-12");
    expect(w[w.length - 1].end).toBe("2026-12-10");
  });
});

describe("filters", () => {
  const rows = [
    bk({ assigned_employee_id: "e1", service_id: "s1", status: "completed", stripe_payment_intent_id: "pi_1" }),
    bk({ assigned_employee_id: null, service_id: "s1", status: "no_show" }),
    bk({ assigned_employee_id: "e2", service_id: "s2", status: "cancelled", stripe_payment_intent_id: "pi_2" }),
    bk({ assigned_employee_id: "e1", service_id: "s2", status: "confirmed", resource_id: "r1" }),
  ];
  it("combine with AND across groups and OR within a group", () => {
    expect(applyFilters(rows, { ...EMPTY_FILTERS, staff: ["e1", UNASSIGNED] })).toHaveLength(3);
    expect(applyFilters(rows, { ...EMPTY_FILTERS, staff: ["e1"], services: ["s2"] })).toEqual([rows[3]]);
    expect(applyFilters(rows, { ...EMPTY_FILTERS, type: "paid" })).toEqual([rows[0], rows[2]]);
    expect(applyFilters(rows, { ...EMPTY_FILTERS, type: "manual", statuses: ["no_show", "upcoming"] })).toEqual([rows[1], rows[3]]);
    expect(applyFilters(rows, { ...EMPTY_FILTERS, resources: ["r1"] })).toEqual([rows[3]]);
  });
  it("round-trips through the URL", () => {
    const q = { preset: "custom" as const, custom: { from: "2026-01-01", to: "2026-02-01" }, filters: { staff: ["e1", UNASSIGNED], services: ["name:Cut"], statuses: ["no_show" as const], type: "paid" as const, resources: [] } };
    expect(parseQuery(new URLSearchParams(writeQuery(q).toString()))).toEqual(q);
    expect(parseQuery(new URLSearchParams("range=bogus&status=nope")).preset).toBe("30d");
  });
});

describe("money and KPIs", () => {
  it("keeps the taken rule and nets refunds", () => {
    const paid = bk({ payment_status: "paid", charge_amount: 40 });
    const part = bk({ payment_status: "partially_refunded", charge_amount: 40, refund_amount: 15, status: "cancelled" });
    const full = bk({ payment_status: "refunded", charge_amount: 20, refund_amount: 20, status: "declined" });
    const manual = bk({ status: "no_show" });
    expect(bookingRevenue(part)).toBe(0);
    expect(bookingNet(part)).toBe(25);
    const k = computeKpis([paid, part, full, manual]);
    expect(k.taken).toBe(100);
    expect(k.refunded).toBe(35);
    expect(k.net).toBe(65);
    expect(k.avgValue).toBeCloseTo(65 / 3);
    expect(k.completionRate).toBe(25);
    expect(k.noShowRate).toBe(25);
    expect(k.cancellationRate).toBe(50);
  });
  it("aligns the previous period by position", () => {
    const s = buildSeries([bk({ booking_date: "2026-12-04" })], [bk({ booking_date: "2026-11-27" }), bk({ booking_date: "2026-11-27" })], { from: "2026-12-04", to: "2026-12-10" });
    expect(s[0]).toMatchObject({ bookings: 1, prevBookings: 2 });
  });
});

describe("lead time, rebooking, CSV", () => {
  it("buckets lead time", () => {
    const h = leadTimeHistogram([
      bk({ created_at: "2026-12-05T08:00:00", booking_date: "2026-12-05" }),
      bk({ created_at: "2026-12-03T08:00:00", booking_date: "2026-12-05" }),
      bk({ created_at: "2026-11-30T08:00:00", booking_date: "2026-12-05" }),
      bk({ created_at: "2026-11-01T08:00:00", booking_date: "2026-12-05" }),
    ]);
    expect(h.map((x) => x.value)).toEqual([1, 1, 1, 0, 1]);
  });
  it("counts rebooking only when the 60-day window is in range", () => {
    const r = { from: "2026-01-01", to: "2026-12-31" };
    const rows = [
      bk({ client_email: "a", booking_date: "2026-02-01" }),
      bk({ client_email: "a", booking_date: "2026-03-01", status: "confirmed" }),
      bk({ client_email: "b", booking_date: "2026-02-01" }),
      bk({ client_email: "b", booking_date: "2026-03-01", status: "cancelled" }),
      bk({ client_email: "c", booking_date: "2026-12-20" }),
    ];
    expect(rebookingRate(rows, r)).toEqual({ eligible: 2, rebooked: 1, rate: 50 });
    expect(rebookingRate([rows[4]], r)).toBeNull();
  });
  it("builds CSV rows with net amounts", () => {
    const out = csvRows([bk({ payment_status: "refunded", charge_amount: 10, refund_amount: 4 })], { service: () => "Cut", staff: () => "Sam" });
    expect(out[1].slice(-3)).toEqual(["10.00", "4.00", "6.00"]);
  });
});

describe("paging", () => {
  it("fetches every row past 1000", async () => {
    const all = Array.from({ length: 2345 }, (_, i) => i);
    const calls: [number, number][] = [];
    const got = await fetchAllPages(async (a, b) => { calls.push([a, b]); return { data: all.slice(a, b + 1), error: null }; });
    expect(got).toHaveLength(2345);
    expect(calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });
  it("throws on error", async () => {
    await expect(fetchAllPages(async () => ({ data: null, error: new Error("x") }))).rejects.toThrow("x");
  });
});
