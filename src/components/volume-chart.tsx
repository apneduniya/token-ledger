"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Bucket, Provider, SeriesPoint } from "@/lib/usage";
import { daysBetween, fmtDay, fmtHour, fmtTokens, fmtUSD, PROVIDERS } from "@/lib/usage";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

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
  // Hovered bar index; the rest dim so the tooltip clearly belongs to one bar. Pointer devices only: touch has no
  // "leave", so a tap would leave the chart dimmed.
  const [active, setActive] = useState<number | null>(null);
  const canHover = () => typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const keyFor = (p: Provider) => (metric === "tokens" ? p : (`${p}Cost` as const));
  const fmt = (n: number) => (metric === "tokens" ? fmtTokens(n) : fmtUSD(n, n >= 100 ? 0 : 2));
  const shown = PROVIDERS.filter((p) => visible[p.key]);
  // Axis ticks stay short so big totals never clip the 48px axis ("$12K", not "$12,345").
  const tick = (n: number) =>
    n === 0 ? "0" : metric === "tokens" ? fmtTokens(n) : n >= 1000 ? `$${fmtTokens(n)}` : fmtUSD(n, n >= 100 ? 0 : 2);
  const empty = !points.some((p) => shown.some((x) => (p[keyFor(x.key)] as number) > 0));
  // Ticks come from the bucket key, which is unique; labels repeat once weekly data spans more than a year.
  const longSpan = points.length > 1 && daysBetween(points[0].key.slice(0, 10), points[points.length - 1].key.slice(0, 10)) > 330;
  const tickLabel = (k: string) =>
    // a custom hourly view can cross midnight: name the day there instead of "12 AM"
    bucket === "hour" ? (k.endsWith("T00") && points.length > 25 ? fmtDay(k) : fmtHour(Number(k.slice(11, 13))))
    : longSpan ? `${MONTHS[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`
    : fmtDay(k);

  return (
    <div className="relative h-[280px] w-full sm:h-[320px]">
      {empty && (
        <p className="pointer-events-none absolute inset-x-0 top-1/2 z-10 -translate-y-1/2 text-center text-[13px] text-ink-3">
          No activity in this range.
        </p>
      )}
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          // arrow keys move the tooltip bar by bar, so the numbers are reachable without a pointer
          accessibilityLayer
          title={`${metric === "tokens" ? "Tokens" : "API-equivalent cost"} per ${bucket}`}
          data={points}
          margin={{ top: 8, right: 0, left: 0, bottom: 0 }} barCategoryGap={points.length > 60 ? 1 : "22%"}
          onMouseMove={(st) => canHover() && setActive(typeof st?.activeTooltipIndex === "number" ? st.activeTooltipIndex : null)}
          onMouseLeave={() => setActive(null)}>
          {/* With nothing to plot, skip the grid and value ticks: an invented 0–4 scale reads as data. */}
          {!empty && <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="0" />}
          <XAxis
            dataKey="key"
            tickLine={false}
            axisLine={{ stroke: "var(--line-strong)" }}
            // evenly spaced ticks (every Nth bucket from the first) instead of preserveStartEnd's uneven last gap
            ticks={points.filter((_, i) => i % Math.max(1, Math.ceil(points.length / 6)) === 0).map((p) => p.key)}
            interval={0}
            tick={{ fill: "var(--ink-3)", fontSize: 11 }}
            tickFormatter={tickLabel}
            dy={6}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={48}
            tick={empty ? false : { fill: "var(--ink-3)", fontSize: 11 }}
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
                  <div className="mb-2 text-xs text-ink-3">{bucket === "hour" ? `${p.label}, ${fmtDay(p.key, true)}` : bucket === "week" ? `Week of ${fmtDay(p.key, true)}` : fmtDay(p.key, true)}</div>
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
            >
              {points.map((p, j) => (
                <Cell key={p.key} className="bar-cell" fillOpacity={active === null || active === j ? 1 : 0.4} />
              ))}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
