import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";

export type Column<T> = {
  key: string;
  label: string;
  value: (r: T) => number | string;
  render?: (r: T) => string;
};

export default function BreakdownTable<T extends { key: string; label: string }>({
  rows,
  columns,
  onRowClick,
  nameLabel,
  initialSort,
}: {
  rows: T[];
  columns: Column<T>[];
  onRowClick: (r: T) => void;
  nameLabel: string;
  initialSort?: string;
}) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: initialSort ?? columns[0].key, dir: -1 });
  const sorted = useMemo(() => {
    const col = columns.find((c) => c.key === sort.key);
    if (!col) return rows;
    return [...rows].sort((a, b) => {
      const x = col.value(a), y = col.value(b);
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * sort.dir;
    });
  }, [rows, columns, sort]);
  const show = (c: Column<T>, r: T) => (c.render ? c.render(r) : String(c.value(r)));
  const toggle = (key: string) => setSort((s) => ({ key, dir: s.key === key ? ((-s.dir) as 1 | -1) : -1 }));

  return (
    <>
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-[13px] tabular-nums">
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              <th className="py-2 pr-3 text-left font-medium">{nameLabel}</th>
              {columns.map((c) => (
                <th key={c.key} className="py-2 px-2 text-right font-medium">
                  <button type="button" onClick={() => toggle(c.key)} className="inline-flex items-center gap-1 hover:text-foreground">
                    {c.label}
                    {sort.key === c.key && (sort.dir === -1 ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.key} onClick={() => onRowClick(r)} className="cursor-pointer border-b border-border/50 last:border-0 hover:bg-muted/40">
                <td className="py-2.5 pr-3 font-medium truncate max-w-[220px]">{r.label}</td>
                {columns.map((c) => (
                  <td key={c.key} className="py-2.5 px-2 text-right">{show(c, r)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="md:hidden">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {columns.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => toggle(c.key)}
              className={cn("min-h-10 rounded-full border px-3 text-[12px]", sort.key === c.key ? "border-primary/50 text-foreground" : "border-border text-muted-foreground")}
            >
              {c.label}
              {sort.key === c.key ? (sort.dir === -1 ? " ↓" : " ↑") : ""}
            </button>
          ))}
        </div>
        <ul className="divide-y divide-border">
          {sorted.map((r) => (
            <li key={r.key}>
              <button type="button" onClick={() => onRowClick(r)} className="w-full min-h-10 py-3 text-left">
                <span className="block text-[13px] font-medium truncate">{r.label}</span>
                <span className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[12px] text-muted-foreground tabular-nums">
                  {columns.map((c) => (
                    <span key={c.key} className="flex justify-between gap-2">
                      <span>{c.label}</span>
                      <span className="text-foreground">{show(c, r)}</span>
                    </span>
                  ))}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
