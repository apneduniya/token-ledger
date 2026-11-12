"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Bucket, Provider, SeriesPoint } from "@/lib/usage";
import { fmtTokens, fmtUSD, PROVIDERS } from "@/lib/usage";

type Metric = "tokens" | "cost";

export function VolumeChart({
  points,
  bucket,
  metric,
  visible,
}: {
  points: SeriesPoint[];
  bucket: Bucket;
  metric: Metric;
  visible: Record<Provider, boolean>;
}) {
  const keyFor = (p: Provider) => (metric === "tokens" ? p : (`${p}Cost` as const));
  const fmt = (n: number) => (metric === "tokens" ? fmtTokens(n) : fmtUSD(n, n >= 100 ? 0 : 2));
  const shown = PROVIDERS.filter((p) => visible[p.key]);
  // Axis ticks stay short so big totals never clip the 48px axis ("$12K", not "$12,345").
  const tick = (n: number) =>
    n === 0 ? "0" : metric === "tokens" ? fmtTokens(n) : n >= 1000 ? `$${fmtTokens(n)}` : fmtUSD(n, n >= 100 ? 0 : 2);
  const empty = !points.some((p) => shown.some((x) => (p[keyFor(x.key)] as number) > 0));

  return (
    <div className="relative h-[280px] w-full sm:h-[320px]">
      {empty && (
        <p className="pointer-events-none absolute inset-x-0 top-1/2 z-10 -translate-y-1/2 text-center text-[13px] text-ink-3">
          No activity in this range.
        </p>
      )}
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={points} margin={{ top: 8, right: 0, left: 0, bottom: 0 }} barCategoryGap={points.length > 60 ? 1 : "22%"}>
          <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="0" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={{ stroke: "var(--line-strong)" }}
            // evenly spaced ticks (every Nth bucket from the first) instead of preserveStartEnd's uneven last gap
            ticks={points.filter((_, i) => i % Math.max(1, Math.ceil(points.length / 6)) === 0).map((p) => p.label)}
            interval={0}
            tick={{ fill: "var(--ink-3)", fontSize: 11 }}
            tickFormatter={(v: string) => v.replace("Week of ", "")}
            dy={6}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={48}
            tick={{ fill: "var(--ink-3)", fontSize: 11 }}
            tickFormatter={tick}
            className="tnum"
          />
          <Tooltip
            cursor={{ fill: "var(--sunken)" }}
            isAnimationActive={false}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as SeriesPoint;
              const total = shown.reduce((s, x) => s + (p[keyFor(x.key)] as number), 0);
              return (
                <div className="min-w-[180px] rounded-xl border border-line bg-card px-3.5 py-3 text-[13px] shadow-[0_8px_30px_rgba(0,0,0,0.08)]">
                  <div className="mb-2 text-xs text-ink-3">{bucket === "hour" ? `${p.label}, ${p.key.slice(0, 10)}` : p.label}</div>
                  {shown.map((x) => (
                    <div key={x.key} className="flex items-center justify-between gap-6 py-0.5">
                      <span className="flex items-center gap-2 text-ink-2">
                        <span className="size-2 rounded-[3px]" style={{ background: `var(--${x.key})` }} />
                        {x.label}
                      </span>
                      <span className="tnum font-medium text-ink">{fmt(p[keyFor(x.key)] as number)}</span>
                    </div>
                  ))}
                  <div className="mt-2 flex justify-between border-t border-line pt-2">
                    <span className="text-ink-3">Total</span>
                    <span className="tnum font-semibold">{fmt(total)}</span>
                  </div>
                </div>
              );
            }}
          />
          {shown.map((x, i) => (
            <Bar
              key={x.key}
              dataKey={keyFor(x.key)}
              stackId="a"
              fill={`var(--${x.key})`}
              stroke="var(--card)"
              strokeWidth={points.length > 60 ? 0 : 1}
              radius={i === shown.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
              isAnimationActive={false}
              maxBarSize={36}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
