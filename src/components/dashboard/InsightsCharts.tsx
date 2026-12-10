import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Area,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const axisProps = {
  stroke: "hsl(var(--muted-foreground))",
  tickLine: false,
  axisLine: false,
  fontSize: 11,
} as const;

function tooltipStyles() {
  return {
    contentStyle: {
      background: "hsl(var(--popover))",
      border: "1px solid hsl(var(--border))",
      borderRadius: 12,
      fontSize: 12,
      color: "hsl(var(--popover-foreground))",
    },
    labelStyle: { color: "hsl(var(--muted-foreground))" },
    cursor: { fill: "hsl(var(--muted) / 0.35)" },
  };
}

export type TrendPoint = { label: string; bookings: number; net: number; prevBookings: number; prevNet: number };

export function TrendChart({
  data,
  metric = "bookings",
  moneyFormatter,
  onPointClick,
}: {
  data: TrendPoint[];
  metric?: "bookings" | "net";
  moneyFormatter: (n: number) => string;
  onPointClick?: (index: number) => void;
}) {
  const cur = metric === "net" ? "net" : "bookings";
  const prev = metric === "net" ? "prevNet" : "prevBookings";
  return (
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart
        data={data}
        margin={{ top: 8, right: 8, left: metric === "net" ? 0 : -18, bottom: 0 }}
        onClick={(s: any) => {
          if (onPointClick && s && typeof s.activeTooltipIndex === "number") onPointClick(s.activeTooltipIndex);
        }}
        style={{ cursor: onPointClick ? "pointer" : undefined }}
      >
        <defs>
          <linearGradient id="insightsFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
            <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <XAxis dataKey="label" {...axisProps} minTickGap={16} />
        <YAxis
          allowDecimals={metric === "net"}
          {...axisProps}
          tickFormatter={metric === "net" ? (v: number) => moneyFormatter(v) : undefined}
        />
        <Tooltip
          {...tooltipStyles()}
          formatter={(value: number, name: string) => {
            const label = name === cur ? "This period" : "Previous period";
            return [metric === "net" ? moneyFormatter(value) : value, label];
          }}
        />
        <Line
          type="monotone"
          dataKey={prev}
          stroke="hsl(var(--muted-foreground))"
          strokeOpacity={0.6}
          strokeDasharray="4 4"
          strokeWidth={1.5}
          dot={false}
          isAnimationActive={false}
        />
        <Area
          type="monotone"
          dataKey={cur}
          stroke="hsl(var(--primary))"
          strokeWidth={2}
          fill="url(#insightsFill)"
          activeDot={{ r: 5 }}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function CountBarChart({
  data,
  height = 220,
  onBarClick,
}: {
  data: { label: string; value: number }[];
  height?: number;
  onBarClick?: (index: number) => void;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <XAxis dataKey="label" {...axisProps} interval={0} />
        <YAxis allowDecimals={false} {...axisProps} />
        <Tooltip {...tooltipStyles()} formatter={(v: number) => [v, "Bookings"]} />
        <Bar
          dataKey="value"
          fill="hsl(var(--primary))"
          radius={[6, 6, 0, 0]}
          style={{ cursor: onBarClick ? "pointer" : undefined }}
          onClick={(_: unknown, index: number) => onBarClick?.(index)}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
