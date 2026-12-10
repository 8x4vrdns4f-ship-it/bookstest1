export default function Heatmap({
  data,
  onCellClick,
}: {
  data: { hours: number[]; grid: { day: number; label: string; cells: { hour: number; value: number }[] }[]; max: number };
  onCellClick: (day: number, hour: number) => void;
}) {
  if (!data.hours.length) return <p className="text-[13px] text-muted-foreground">No bookings to show.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-1 text-[11px] tabular-nums">
        <thead>
          <tr>
            <th />
            {data.hours.map((h) => (
              <th key={h} className="font-normal text-muted-foreground">{String(h).padStart(2, "0")}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.grid.map((row) => (
            <tr key={row.day}>
              <th className="pr-1 text-left font-normal text-muted-foreground">{row.label}</th>
              {row.cells.map((c) => (
                <td key={c.hour} className="p-0">
                  <button
                    type="button"
                    disabled={!c.value}
                    onClick={() => onCellClick(row.day, c.hour)}
                    title={`${row.label} ${String(c.hour).padStart(2, "0")}:00, ${c.value} booking${c.value === 1 ? "" : "s"}`}
                    className="h-8 w-full min-w-8 rounded-md border border-border/50 text-[10px] text-foreground/80 disabled:cursor-default"
                    style={{ background: c.value ? `hsl(var(--primary) / ${0.12 + 0.78 * (c.value / data.max)})` : "hsl(var(--muted) / 0.3)" }}
                  >
                    {c.value || ""}
                  </button>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
