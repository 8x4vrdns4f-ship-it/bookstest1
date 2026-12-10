import { lazy, Suspense, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BarChart3, Download, Lightbulb, UserPlus } from "lucide-react";
import { useDashboardContext } from "@/hooks/useDashboardContext";
import { formatMoney, useInsights } from "@/hooks/useInsights";
import { supabase } from "@/integrations/supabase/client";
import {
  DAY_NAMES,
  KPI_PREDICATES,
  LEAD_BUCKETS,
  RANGE_PRESETS,
  UNASSIGNED,
  activeFilterCount,
  applyFilters,
  breakdown,
  buildSeries,
  callouts as buildCallouts,
  clientKey,
  clientSplit as splitClients,
  computeKpis,
  csvRows,
  heatmap,
  hourCounts,
  hourOf,
  kpiSparkline,
  kpiValue,
  leadBucketKey,
  leadTimeHistogram,
  parseQuery,
  pctChange,
  rebookingRate,
  resolveRange,
  serviceKey,
  toCsv,
  topClients,
  weekdayCounts,
  weekdayOf,
  writeQuery,
  type BreakdownRow,
  type InsightBooking,
  type InsightsQuery,
  type KpiKey,
} from "@/lib/insightsMath";
import PageHeader from "@/components/app/PageHeader";
import SectionCard from "@/components/app/SectionCard";
import SEO from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import BookingDetailDialog from "@/components/dashboard/BookingDetailDialog";
import FilterBar from "@/components/dashboard/insights/FilterBar";
import KpiCard from "@/components/dashboard/insights/KpiCard";
import DrillDownSheet, { type DrillDown } from "@/components/dashboard/insights/DrillDownSheet";
import BreakdownTable, { type Column } from "@/components/dashboard/insights/BreakdownTable";
import Heatmap from "@/components/dashboard/insights/Heatmap";

const TrendChart = lazy(() => import("@/components/dashboard/InsightsCharts").then((m) => ({ default: m.TrendChart })));
const CountBarChart = lazy(() => import("@/components/dashboard/InsightsCharts").then((m) => ({ default: m.CountBarChart })));

const ChartFallback = ({ height = 240 }: { height?: number }) => <Skeleton className="w-full rounded-xl" style={{ height }} />;
const pctText = (n: number) => `${Math.round(n)}%`;

function download(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function InsightsPage() {
  const ctx = useDashboardContext();
  const [sp, setSp] = useSearchParams();
  const query = useMemo(() => parseQuery(sp), [sp]);
  const range = useMemo(() => resolveRange(query.preset, new Date(), query.custom), [query.preset, query.custom.from, query.custom.to]);
  const setQuery = (q: InsightsQuery) => setSp(writeQuery(q), { replace: true });
  const clearFilters = () => setQuery({ ...query, filters: { staff: [], services: [], statuses: [], type: "all", resources: [] } });

  const { data, isLoading, isError, refetch } = useInsights(ctx?.businessUserId, range);
  const currency = data?.currency ?? "GBP";
  const money = (n: number) => formatMoney(n, currency);
  const resourceLabel = data?.resourceLabel ?? "Resource";

  const [drill, setDrill] = useState<DrillDown>(null);
  const [metric, setMetric] = useState<"bookings" | "net">("bookings");
  const [openBooking, setOpenBooking] = useState<any | null>(null);

  const names = useMemo(() => {
    const svc = new Map((data?.services ?? []).map((s) => [s.id, s.name || "Service"]));
    const emp = new Map((data?.employees ?? []).map((e) => [e.id, e.name || "Staff"]));
    const res = new Map((data?.resources ?? []).map((r) => [r.id, r.name || resourceLabel]));
    const serviceByKey = (k: string) => (k.startsWith("name:") ? k.slice(5) : svc.get(k) || "Service");
    return {
      serviceByKey,
      service: (b: InsightBooking) => b.service || serviceByKey(serviceKey(b)),
      staffById: (id: string) => (id === UNASSIGNED ? "Unassigned" : emp.get(id) || "Staff"),
      staff: (b: InsightBooking) => (b.assigned_employee_id ? emp.get(b.assigned_employee_id) || "Staff" : "Unassigned"),
      resourceById: (id: string) => res.get(id) || resourceLabel,
    };
  }, [data, resourceLabel]);

  const rows = useMemo(() => applyFilters(data?.bookings ?? [], query.filters), [data, query.filters]);
  const prevRows = useMemo(() => applyFilters(data?.previousBookings ?? [], query.filters), [data, query.filters]);

  const kpis = useMemo(() => computeKpis(rows), [rows]);
  const prevKpis = useMemo(() => computeKpis(prevRows), [prevRows]);
  const series = useMemo(() => buildSeries(rows, prevRows, range), [rows, prevRows, range]);
  const days = useMemo(() => weekdayCounts(rows), [rows]);
  const hours = useMemo(() => hourCounts(rows), [rows]);
  const heat = useMemo(() => heatmap(rows), [rows]);
  const lead = useMemo(() => leadTimeHistogram(rows), [rows]);

  const serviceRows = useMemo(() => breakdown(rows, serviceKey, names.serviceByKey), [rows, names]);
  const resourceRows = useMemo(() => breakdown(rows, (b) => b.resource_id, names.resourceById), [rows, names]);
  const staffRows = useMemo(() => {
    const base = breakdown(rows, (b) => b.assigned_employee_id ?? UNASSIGNED, names.staffById);
    const hoursBy = new Map<string, number>();
    const staffFilter = query.filters.staff;
    for (const s of data?.shifts ?? []) {
      if (staffFilter.length && !staffFilter.includes(s.employee_id)) continue;
      const [sh, sm] = s.start_time.split(":").map(Number);
      const [eh, em] = s.end_time.split(":").map(Number);
      const h = Math.max(0, eh + em / 60 - (sh + sm / 60));
      hoursBy.set(s.employee_id, (hoursBy.get(s.employee_id) ?? 0) + h);
    }
    return base.map((r) => {
      const ratings = rows.filter((b) => (b.assigned_employee_id ?? UNASSIGNED) === r.key && data?.ratings[b.id] !== undefined).map((b) => data!.ratings[b.id]);
      return {
        ...r,
        rating: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0,
        ratingCount: ratings.length,
        hours: r.key === UNASSIGNED ? 0 : hoursBy.get(r.key) ?? 0,
      };
    });
  }, [rows, names, data, query.filters.staff]);

  const split = useMemo(() => splitClients(rows), [rows]);
  const top = useMemo(() => topClients(rows), [rows]);
  const rebook = useMemo(() => rebookingRate(rows, range), [rows, range]);
  const notes = useMemo(() => buildCallouts(rows, names.serviceByKey), [rows, names]);

  const open = (title: string, list: InsightBooking[]) => setDrill({ title, rows: list });
  const exportRows = (list: InsightBooking[], label: string) =>
    download(`booksuite-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${range.from}-${range.to}.csv`, toCsv(csvRows(list, names)));

  const openBookingDetail = async (b: InsightBooking) => {
    const { data: full, error } = await supabase.from("bookings").select("*").eq("id", b.id).maybeSingle();
    if (error || !full) { console.error(error); return; }
    setOpenBooking(full);
  };

  const KPI_DEFS: { key: KpiKey; label: string; fmt: (n: number) => string; goodUp: boolean }[] = [
    { key: "net", label: "Net revenue", fmt: money, goodUp: true },
    { key: "bookings", label: "Bookings", fmt: (n) => String(n), goodUp: true },
    { key: "avg", label: "Avg booking value", fmt: money, goodUp: true },
    { key: "completion", label: "Completion rate", fmt: pctText, goodUp: true },
    { key: "noshow", label: "No-show rate", fmt: pctText, goodUp: false },
    { key: "cancellation", label: "Cancellation rate", fmt: pctText, goodUp: false },
  ];

  const presetLabel = RANGE_PRESETS.find((p) => p.key === query.preset)?.label;
  const fmtDay = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const svcCols: Column<BreakdownRow>[] = [
    { key: "bookings", label: "Bookings", value: (r) => r.bookings },
    { key: "net", label: "Net revenue", value: (r) => r.net, render: (r) => money(r.net) },
    { key: "avg", label: "Avg value", value: (r) => r.avg, render: (r) => money(r.avg) },
    { key: "noshow", label: "No-show", value: (r) => r.noShowPct, render: (r) => pctText(r.noShowPct) },
    { key: "cancel", label: "Cancelled", value: (r) => r.cancelPct, render: (r) => pctText(r.cancelPct) },
  ];
  type StaffRow = (typeof staffRows)[number];
  const staffCols: Column<StaffRow>[] = [
    { key: "bookings", label: "Bookings", value: (r) => r.bookings },
    { key: "done", label: "Completed", value: (r) => r.completedPct, render: (r) => pctText(r.completedPct) },
    { key: "noshow", label: "No-show", value: (r) => r.noShowPct, render: (r) => pctText(r.noShowPct) },
    { key: "net", label: "Net revenue", value: (r) => r.net, render: (r) => money(r.net) },
    { key: "rating", label: "Rating", value: (r) => r.rating, render: (r) => (r.ratingCount ? `${r.rating.toFixed(1)} (${r.ratingCount})` : "None") },
    { key: "hours", label: "Shift hours", value: (r) => r.hours, render: (r) => (r.key === UNASSIGNED ? "n/a" : `${Math.round(r.hours)}h`) },
  ];

  const empty = (
    <div className="flex flex-col items-start gap-3 py-2">
      <p className="text-[13px] text-muted-foreground">No bookings match these filters.</p>
      {activeFilterCount(query.filters) > 0 && (
        <Button variant="outline" className="h-10" onClick={clearFilters}>Clear filters</Button>
      )}
    </div>
  );
  const sectionSkeleton = (h = 240) => <Skeleton className="w-full rounded-xl" style={{ height: h }} />;
  const ready = !isLoading && !!data;
  const hasRows = rows.length > 0;

  return (
    <div className="p-4 md:p-8 max-w-[1400px] mx-auto overflow-x-hidden">
      <SEO
        title="Insights | BookSuite"
        description="Revenue, booking trends, top services and staff performance for your business."
        path="/dashboard/insights"
        noIndex
      />
      <PageHeader
        title="Insights"
        description={`${presetLabel} · ${fmtDay(range.from)} to ${fmtDay(range.to)}`}
        actions={
          <Button variant="outline" className="h-10" onClick={() => exportRows(rows, "bookings")} disabled={!hasRows}>
            <Download className="h-4 w-4 mr-2" />
            Download CSV
          </Button>
        }
      />

      <FilterBar
        query={query}
        range={range}
        onChange={setQuery}
        staffOptions={[...(data?.employees ?? []).map((e) => ({ value: e.id, label: e.name || "Staff" })), { value: UNASSIGNED, label: "Unassigned" }]}
        serviceOptions={(() => {
          const m = new Map<string, string>();
          (data?.services ?? []).forEach((s) => m.set(s.id, s.name || "Service"));
          [...(data?.bookings ?? []), ...(data?.previousBookings ?? [])].forEach((b) => { const k = serviceKey(b); if (!m.has(k)) m.set(k, names.serviceByKey(k)); });
          return [...m.entries()].map(([value, label]) => ({ value, label }));
        })()}
        resourceOptions={data?.resourcesEnabled ? data.resources.map((r) => ({ value: r.id, label: r.name || resourceLabel })) : null}
        resourceLabel={resourceLabel}
      />

      {isError && (
        <SectionCard tone="danger" title="Couldn't load your insights" className="mb-6">
          <Button variant="outline" className="h-10" onClick={() => refetch()}>Try again</Button>
        </SectionCard>
      )}

      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
          {KPI_DEFS.map((d) =>
            ready ? (
              <KpiCard
                key={d.key}
                label={d.label}
                value={d.fmt(kpiValue(kpis, d.key))}
                change={pctChange(kpiValue(kpis, d.key), kpiValue(prevKpis, d.key))}
                goodWhenUp={d.goodUp}
                spark={kpiSparkline(rows, range, d.key)}
                hint={d.key === "net" && kpis.refunded > 0 ? `${money(kpis.taken)} taken, ${money(kpis.refunded)} refunded` : undefined}
                onClick={() => open(d.label, rows.filter(KPI_PREDICATES[d.key]))}
              />
            ) : (
              <Skeleton key={d.key} className="h-[148px] rounded-2xl" />
            ),
          )}
        </div>

        <SectionCard
          title="Bookings and revenue over time"
          description="Dashed line is the previous period. Tap a point to see its bookings."
          icon={<BarChart3 className="h-4 w-4" />}
          actions={
            <ToggleGroup type="single" value={metric} onValueChange={(v) => v && setMetric(v as any)} className="gap-1">
              <ToggleGroupItem value="bookings" className="h-10 px-3 text-[12px]">Bookings</ToggleGroupItem>
              <ToggleGroupItem value="net" className="h-10 px-3 text-[12px]">Net revenue</ToggleGroupItem>
            </ToggleGroup>
          }
        >
          {!ready ? sectionSkeleton(260) : !hasRows ? empty : (
            <Suspense fallback={<ChartFallback height={260} />}>
              <TrendChart
                data={series}
                metric={metric}
                moneyFormatter={money}
                onPointClick={(i) => {
                  const bk = series[i]?.bucket;
                  if (!bk) return;
                  open(bk.start === bk.end ? fmtDay(bk.start) : `Week of ${fmtDay(bk.start)}`, rows.filter((b) => b.booking_date >= bk.start && b.booking_date <= bk.end));
                }}
              />
            </Suspense>
          )}
        </SectionCard>

        <div className="grid gap-6 lg:grid-cols-2">
          <SectionCard title="When people book in" description="Tap a bar or cell to see its bookings">
            {!ready ? sectionSkeleton(220) : !hasRows ? empty : (
              <Tabs defaultValue="days">
                <TabsList className="mb-3">
                  <TabsTrigger value="days" className="min-h-9">Days</TabsTrigger>
                  <TabsTrigger value="hours" className="min-h-9">Hours</TabsTrigger>
                  <TabsTrigger value="heat" className="min-h-9">Heatmap</TabsTrigger>
                </TabsList>
                <TabsContent value="days">
                  <Suspense fallback={<ChartFallback height={220} />}>
                    <CountBarChart data={days} onBarClick={(i) => open(`${DAY_NAMES[days[i].day]}s`, rows.filter((b) => weekdayOf(b.booking_date) === days[i].day))} />
                  </Suspense>
                </TabsContent>
                <TabsContent value="hours">
                  <Suspense fallback={<ChartFallback height={220} />}>
                    <CountBarChart data={hours} onBarClick={(i) => open(`Starting ${hours[i].label}:00`, rows.filter((b) => hourOf(b.booking_time) === hours[i].hour))} />
                  </Suspense>
                </TabsContent>
                <TabsContent value="heat">
                  <Heatmap
                    data={heat}
                    onCellClick={(day, hour) =>
                      open(`${DAY_NAMES[day]} at ${String(hour).padStart(2, "0")}:00`, rows.filter((b) => weekdayOf(b.booking_date) === day && hourOf(b.booking_time) === hour))
                    }
                  />
                </TabsContent>
              </Tabs>
            )}
          </SectionCard>

          <SectionCard title="Booking lead time" description="How far ahead clients book">
            {!ready ? sectionSkeleton(220) : !hasRows ? empty : (
              <Suspense fallback={<ChartFallback height={220} />}>
                <CountBarChart
                  data={lead}
                  onBarClick={(i) => open(`Booked ${LEAD_BUCKETS[i].label.toLowerCase()} ahead`, rows.filter((b) => leadBucketKey(b) === LEAD_BUCKETS[i].key))}
                />
              </Suspense>
            )}
          </SectionCard>
        </div>

        <SectionCard title="Services" description="Every service in this view. Tap a row for its bookings.">
          {!ready ? sectionSkeleton(160) : !serviceRows.length ? empty : (
            <BreakdownTable nameLabel="Service" rows={serviceRows} columns={svcCols} onRowClick={(r) => open(r.label, rows.filter((b) => serviceKey(b) === r.key))} />
          )}
        </SectionCard>

        <SectionCard title="Staff" description="Ratings come from reviews on these bookings. Shift hours are scheduled hours in the period.">
          {!ready ? sectionSkeleton(160) : !staffRows.length ? empty : (
            <BreakdownTable nameLabel="Staff" rows={staffRows} columns={staffCols} onRowClick={(r) => open(r.label, rows.filter((b) => (b.assigned_employee_id ?? UNASSIGNED) === r.key))} />
          )}
        </SectionCard>

        {data?.resourcesEnabled && (
          <SectionCard title={resourceLabel} description={`Bookings per ${resourceLabel.toLowerCase()}`}>
            {!resourceRows.length ? empty : (
              <BreakdownTable nameLabel={resourceLabel} rows={resourceRows} columns={svcCols} onRowClick={(r) => open(r.label, rows.filter((b) => b.resource_id === r.key))} />
            )}
          </SectionCard>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <SectionCard title="Clients" icon={<UserPlus className="h-4 w-4" />}>
            {!ready ? sectionSkeleton(200) : !hasRows ? empty : (
              <>
                <div className="grid grid-cols-3 gap-3 text-center tabular-nums">
                  {[["Total", split.total], ["New", split.fresh], ["Returning", split.returning]].map(([l, v]) => (
                    <div key={l as string} className="rounded-xl border border-border p-3">
                      <p className="text-xl font-semibold">{v}</p>
                      <p className="mt-0.5 text-[12px] text-muted-foreground">{l}</p>
                    </div>
                  ))}
                </div>
                {rebook && (
                  <p className="mt-3 text-[13px] text-muted-foreground">
                    Rebooking rate: <span className="font-semibold text-foreground tabular-nums">{pctText(rebook.rate)}</span> of {rebook.eligible} client{rebook.eligible === 1 ? "" : "s"} with a completed booking booked again within 60 days.
                  </p>
                )}
                <h4 className="mt-5 mb-2 text-[13px] font-semibold">Top clients</h4>
                <ul className="divide-y divide-border">
                  {top.map((c) => (
                    <li key={c.key}>
                      <button
                        type="button"
                        className="flex w-full min-h-10 items-center justify-between gap-3 py-2 text-left text-[13px] hover:text-primary"
                        onClick={() => open(c.name, rows.filter((b) => clientKey(b) === c.key))}
                      >
                        <span className="truncate font-medium">{c.name}</span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {c.bookings} booking{c.bookings === 1 ? "" : "s"} · {money(c.spend)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </SectionCard>

          <SectionCard title="What this tells you" icon={<Lightbulb className="h-4 w-4" />}>
            {!ready ? sectionSkeleton(160) : notes.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">Once a few bookings match these filters, observations will appear here.</p>
            ) : (
              <ul className="space-y-2.5 text-[13px] leading-relaxed text-muted-foreground">
                {notes.map((c) => (
                  <li key={c} className="flex gap-2">
                    <span className="text-primary">•</span>
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>

      <DrillDownSheet
        drill={drill}
        onClose={() => setDrill(null)}
        serviceName={names.service}
        staffName={names.staff}
        money={money}
        onOpenBooking={openBookingDetail}
        onExport={exportRows}
      />
      {ctx?.businessUserId && (
        <BookingDetailDialog
          booking={openBooking}
          open={!!openBooking}
          onOpenChange={(o) => !o && setOpenBooking(null)}
          ownerId={ctx.businessUserId}
          currency={currency}
          onChanged={() => refetch()}
        />
      )}
    </div>
  );
}
