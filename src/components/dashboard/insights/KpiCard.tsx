import { cn } from "@/lib/utils";

export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  if (values.length < 2) return <div className={cn("h-8", className)} />;
  const max = Math.max(...values);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${30 - ((v - min) / span) * 28}`).join(" ");
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className={cn("h-8 w-full", className)} aria-hidden>
      <polyline points={pts} fill="none" stroke="hsl(var(--primary))" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export default function KpiCard({
  label,
  value,
  change,
  goodWhenUp = true,
  spark,
  hint,
  onClick,
}: {
  label: string;
  value: string;
  change: number | null;
  goodWhenUp?: boolean;
  spark: number[];
  hint?: string;
  onClick: () => void;
}) {
  const good = change === null ? null : change === 0 ? null : (change > 0) === goodWhenUp;
  return (
    <button
      type="button"
      onClick={onClick}
      className="group w-full min-w-0 rounded-2xl border border-border bg-card p-4 text-left transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="block truncate text-[12px] font-medium text-muted-foreground">{label}</span>
      <span className="mt-2 block truncate text-xl md:text-2xl font-semibold tracking-tight tabular-nums">{value}</span>
      <span className="mt-1 flex items-center gap-1.5 text-[11px] tabular-nums">
        <span className={cn("font-semibold", good === true && "text-success", good === false && "text-destructive", good === null && "text-muted-foreground")}>
          {change === null ? "n/a" : `${change >= 0 ? "+" : ""}${Math.round(change)}%`}
        </span>
        <span className="truncate text-muted-foreground">{hint ?? "vs previous"}</span>
      </span>
      <Sparkline values={spark} className="mt-2 opacity-80 group-hover:opacity-100" />
    </button>
  );
}
