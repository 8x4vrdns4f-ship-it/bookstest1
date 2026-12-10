import { SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-time-fields";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  RANGE_PRESETS,
  STATUS_GROUPS,
  activeFilterCount,
  type BookingType,
  type InsightFilters,
  type InsightsQuery,
  type RangePreset,
  type StatusGroup,
} from "@/lib/insightsMath";
import MultiSelect, { type Option } from "./MultiSelect";

type Props = {
  query: InsightsQuery;
  range: { from: string; to: string };
  onChange: (q: InsightsQuery) => void;
  staffOptions: Option[];
  serviceOptions: Option[];
  resourceOptions: Option[] | null;
  resourceLabel: string;
};

const TYPE_LABELS: Record<BookingType, string> = { all: "All bookings", paid: "Paid online", manual: "Added manually" };

function Controls({ query, range, onChange, staffOptions, serviceOptions, resourceOptions, resourceLabel, stacked }: Props & { stacked?: boolean }) {
  const f = query.filters;
  const setF = (patch: Partial<InsightFilters>) => onChange({ ...query, filters: { ...f, ...patch } });
  const w = stacked ? "w-full" : "";
  return (
    <div className={stacked ? "grid gap-3" : "flex flex-wrap items-center gap-2"}>
      <Select
        value={query.preset}
        onValueChange={(v) =>
          onChange({ ...query, preset: v as RangePreset, custom: v === "custom" ? { ...range } : query.custom })
        }
      >
        <SelectTrigger className={`h-10 ${stacked ? "w-full" : "w-[150px]"}`} aria-label="Date range">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {RANGE_PRESETS.map((p) => (
            <SelectItem key={p.key} value={p.key}>
              {p.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {query.preset === "custom" && (
        <div className={stacked ? "grid grid-cols-2 gap-2" : "flex items-center gap-2"}>
          <DateField
            id="insights-from"
            value={range.from}
            max={range.to}
            onChange={(e) => onChange({ ...query, custom: { ...query.custom, from: e.target.value } })}
            className="h-10"
          />
          <DateField
            id="insights-to"
            value={range.to}
            min={range.from}
            onChange={(e) => onChange({ ...query, custom: { ...query.custom, to: e.target.value } })}
            className="h-10"
          />
        </div>
      )}
      <MultiSelect label="Staff" options={staffOptions} value={f.staff} onChange={(staff) => setF({ staff })} className={w} />
      <MultiSelect label="Service" options={serviceOptions} value={f.services} onChange={(services) => setF({ services })} className={w} />
      <MultiSelect
        label="Status"
        options={STATUS_GROUPS.map((s) => ({ value: s.key, label: s.label }))}
        value={f.statuses}
        onChange={(v) => setF({ statuses: v as StatusGroup[] })}
        className={w}
      />
      <Select value={f.type} onValueChange={(v) => setF({ type: v as BookingType })}>
        <SelectTrigger className={`h-10 ${stacked ? "w-full" : "w-[150px]"}`} aria-label="Booking type">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(TYPE_LABELS) as BookingType[]).map((k) => (
            <SelectItem key={k} value={k}>
              {TYPE_LABELS[k]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {resourceOptions && (
        <MultiSelect label={resourceLabel} options={resourceOptions} value={f.resources} onChange={(resources) => setF({ resources })} className={w} />
      )}
    </div>
  );
}

export function FilterChips({ query, onChange, staffOptions, serviceOptions, resourceOptions }: Props) {
  const f = query.filters;
  const name = (opts: Option[] | null, v: string) => opts?.find((o) => o.value === v)?.label ?? v;
  const chips: { key: string; label: string; remove: () => void }[] = [];
  const setF = (patch: Partial<InsightFilters>) => onChange({ ...query, filters: { ...f, ...patch } });
  f.staff.forEach((v) => chips.push({ key: `s${v}`, label: name(staffOptions, v), remove: () => setF({ staff: f.staff.filter((x) => x !== v) }) }));
  f.services.forEach((v) => chips.push({ key: `v${v}`, label: name(serviceOptions, v), remove: () => setF({ services: f.services.filter((x) => x !== v) }) }));
  f.statuses.forEach((v) =>
    chips.push({ key: `t${v}`, label: STATUS_GROUPS.find((s) => s.key === v)!.label, remove: () => setF({ statuses: f.statuses.filter((x) => x !== v) }) }),
  );
  if (f.type !== "all") chips.push({ key: "type", label: TYPE_LABELS[f.type], remove: () => setF({ type: "all" }) });
  f.resources.forEach((v) => chips.push({ key: `r${v}`, label: name(resourceOptions, v), remove: () => setF({ resources: f.resources.filter((x) => x !== v) }) }));
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          onClick={c.remove}
          className="inline-flex min-h-10 md:min-h-8 items-center gap-1.5 rounded-full border border-border bg-muted/40 px-3 text-[12px] hover:border-primary/40"
          aria-label={`Remove filter ${c.label}`}
        >
          {c.label}
          <X className="h-3.5 w-3.5 opacity-70" />
        </button>
      ))}
      <Button
        variant="ghost"
        size="sm"
        className="h-10 md:h-8"
        onClick={() => onChange({ ...query, filters: { staff: [], services: [], statuses: [], type: "all", resources: [] } })}
      >
        Clear all
      </Button>
    </div>
  );
}

export default function FilterBar(props: Props) {
  const n = activeFilterCount(props.query.filters);
  return (
    <div className="sticky top-0 z-20 -mx-4 md:-mx-8 mb-6 border-b border-border bg-background/90 px-4 md:px-8 py-3 backdrop-blur">
      <div className="hidden md:block">
        <Controls {...props} />
      </div>
      <div className="flex items-center gap-2 md:hidden">
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline" className="h-10 gap-2">
              <SlidersHorizontal className="h-4 w-4" />
              Filters{n > 0 ? ` (${n})` : ""}
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-2xl">
            <SheetHeader className="mb-4">
              <SheetTitle>Filters</SheetTitle>
            </SheetHeader>
            <Label className="sr-only">Filters</Label>
            <Controls {...props} stacked />
          </SheetContent>
        </Sheet>
        <span className="text-[12px] text-muted-foreground truncate">
          {RANGE_PRESETS.find((p) => p.key === props.query.preset)?.label}
        </span>
      </div>
      <div className="mt-2 empty:hidden">
        <FilterChips {...props} />
      </div>
    </div>
  );
}
