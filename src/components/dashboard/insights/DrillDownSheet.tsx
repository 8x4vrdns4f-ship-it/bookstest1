import { useMemo, useRef, useState } from "react";
import { Download, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { bookingNet, type InsightBooking } from "@/lib/insightsMath";

export type DrillDown = { title: string; rows: InsightBooking[] } | null;

export default function DrillDownSheet({
  drill,
  onClose,
  serviceName,
  staffName,
  money,
  onOpenBooking,
  onExport,
}: {
  drill: DrillDown;
  onClose: () => void;
  serviceName: (b: InsightBooking) => string;
  staffName: (b: InsightBooking) => string;
  money: (n: number) => string;
  onOpenBooking: (b: InsightBooking) => void;
  onExport: (rows: InsightBooking[], title: string) => void;
}) {
  const isMobile = useIsMobile();
  // Keep showing the last list while the sheet animates closed.
  const lastRef = useRef<DrillDown>(null);
  if (drill) lastRef.current = drill;
  const shown = drill ?? lastRef.current;
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ key: "date" | "amount"; dir: 1 | -1 }>({ key: "date", dir: -1 });

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (shown?.rows ?? []).filter(
      (b) => !q || (b.client_name ?? "").toLowerCase().includes(q) || (b.client_email ?? "").toLowerCase().includes(q),
    );
    return list.sort((a, b) =>
      sort.key === "amount"
        ? (bookingNet(a) - bookingNet(b)) * sort.dir
        : `${a.booking_date}${a.booking_time}`.localeCompare(`${b.booking_date}${b.booking_time}`) * sort.dir,
    );
  }, [shown, search, sort]);

  const toggle = (key: "date" | "amount") => setSort((s) => ({ key, dir: s.key === key ? ((-s.dir) as 1 | -1) : -1 }));
  const arrow = (key: string) => (sort.key === key ? (sort.dir === -1 ? " ↓" : " ↑") : "");

  return (
    <Sheet open={!!drill} onOpenChange={(o) => { if (!o) { onClose(); setSearch(""); } }}>
      <SheetContent
        onOpenAutoFocus={(e) => e.preventDefault()}
        side={isMobile ? "bottom" : "right"}
        className={isMobile ? "max-h-[88vh] overflow-y-auto rounded-t-2xl p-4" : "w-full sm:max-w-2xl overflow-y-auto"}
      >
        <SheetHeader>
          <SheetTitle>{shown?.title}</SheetTitle>
          <SheetDescription>
            {shown?.rows.length ?? 0} booking{shown?.rows.length === 1 ? "" : "s"}
          </SheetDescription>
        </SheetHeader>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Input
            placeholder="Search by client"
            aria-label="Search by client"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10 flex-1 min-w-[160px]"
          />
          <Button variant="outline" className="h-10" onClick={() => toggle("date")}>Date{arrow("date")}</Button>
          <Button variant="outline" className="h-10" onClick={() => toggle("amount")}>Amount{arrow("amount")}</Button>
          <Button variant="outline" className="h-10" disabled={!rows.length} onClick={() => shown && onExport(rows, shown.title)}>
            <Download className="h-4 w-4 mr-2" />
            Export these
          </Button>
        </div>
        {rows.length === 0 ? (
          <p className="mt-6 text-[13px] text-muted-foreground">No bookings match.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {rows.map((b) => (
              <li key={b.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1 text-[13px]">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-medium truncate">{b.client_name || b.client_email || "Client"}</span>
                    <span className="tabular-nums shrink-0">{money(bookingNet(b))}</span>
                  </div>
                  <div className="mt-0.5 text-[12px] text-muted-foreground tabular-nums truncate">
                    {new Date(`${b.booking_date}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                    {" · "}{String(b.booking_time).slice(0, 5)} · {serviceName(b)} · {staffName(b)} · {b.status.replaceAll("_", " ")}
                  </div>
                </div>
                <Button variant="ghost" size="sm" className="h-10 shrink-0" onClick={() => onOpenBooking(b)}>
                  <ExternalLink className="h-4 w-4 md:mr-1.5" />
                  <span className="hidden md:inline">Open booking</span>
                  <span className="sr-only md:hidden">Open booking</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </SheetContent>
    </Sheet>
  );
}
