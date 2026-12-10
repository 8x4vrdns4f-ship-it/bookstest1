import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  bookingRevenue as revenueRule,
  fetchAllPages,
  previousRange,
  pctChange as pct,
  type DateRange,
  type InsightBooking,
} from "@/lib/insightsMath";

export type BookingRow = InsightBooking;
type Lookup = { id: string; name: string | null };
export type ShiftRow = { employee_id: string; shift_date: string; start_time: string; end_time: string };

export type InsightsData = {
  currency: string;
  resourcesEnabled: boolean;
  resourceLabel: string;
  bookings: BookingRow[];
  previousBookings: BookingRow[];
  services: Lookup[];
  employees: Lookup[];
  resources: Lookup[];
  /** rating per booking id */
  ratings: Record<string, number>;
  shifts: ShiftRow[];
};

const BOOKING_COLS =
  "id, created_at, booking_date, booking_time, status, payment_status, service, service_id, assigned_employee_id, resource_id, client_email, client_name, charge_amount, deposit_amount, service_price, stripe_payment_intent_id, refund_amount, party_size, promo_code_id, duration_minutes";

function bookingsIn(userId: string, r: DateRange) {
  return fetchAllPages<BookingRow>(async (a, b) => {
    const res = await supabase
      .from("bookings")
      .select(BOOKING_COLS)
      .eq("user_id", userId)
      .gte("booking_date", r.from)
      .lte("booking_date", r.to)
      .order("booking_date", { ascending: true })
      .order("id", { ascending: true })
      .range(a, b);
    return { data: res.data as BookingRow[] | null, error: res.error };
  });
}

async function loadInsights(userId: string, range: DateRange): Promise<InsightsData> {
  const prev = previousRange(range);
  const [cur, prevRows, svc, emp, res, rev, settings, shifts] = await Promise.all([
    bookingsIn(userId, range),
    bookingsIn(userId, prev),
    supabase.from("services").select("id, name").eq("user_id", userId),
    supabase.from("employees").select("id, name").eq("user_id", userId),
    supabase.from("resources").select("id, name").eq("user_id", userId),
    fetchAllPages<{ booking_id: string; rating: number }>(async (a, b) => {
      const r = await supabase.from("reviews").select("booking_id, rating").eq("user_id", userId).range(a, b);
      return { data: r.data as any, error: r.error };
    }),
    supabase.from("business_settings").select("currency, resources_enabled, resource_label").eq("user_id", userId).maybeSingle(),
    fetchAllPages<ShiftRow>(async (a, b) => {
      const r = await supabase
        .from("employee_shifts")
        .select("employee_id, shift_date, start_time, end_time")
        .eq("user_id", userId)
        .gte("shift_date", range.from)
        .lte("shift_date", range.to)
        .order("id", { ascending: true })
        .range(a, b);
      return { data: r.data as ShiftRow[] | null, error: r.error };
    }).catch(() => [] as ShiftRow[]),
  ]);
  const ratings: Record<string, number> = {};
  for (const r of rev) if (r.booking_id) ratings[r.booking_id] = Number(r.rating) || 0;
  return {
    bookings: cur,
    previousBookings: prevRows,
    services: (svc.data as Lookup[]) ?? [],
    employees: (emp.data as Lookup[]) ?? [],
    resources: (res.data as Lookup[]) ?? [],
    ratings,
    shifts,
    currency: settings.data?.currency || "GBP",
    resourcesEnabled: Boolean(settings.data?.resources_enabled),
    resourceLabel: settings.data?.resource_label || "Resource",
  };
}

export function useInsights(businessUserId: string | undefined, range: DateRange) {
  return useQuery({
    queryKey: ["insights", businessUserId, range.from, range.to],
    queryFn: () => loadInsights(businessUserId!, range),
    enabled: !!businessUserId,
    staleTime: 60_000,
  });
}

/** Money actually taken for a booking (deposit or full payment). */
export const bookingRevenue = revenueRule;
export const pctChange = pct;

export function formatMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency.toUpperCase(),
      maximumFractionDigits: value % 1 === 0 ? 0 : 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}
