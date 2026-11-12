"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { addDays, fmtDay, fmtHour, fmtTokens, parseDay } from "@/lib/usage";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Quantile thresholds over non-zero values -> level 1..4, 0 for empty. */
function leveller(values: number[]) {
  const nz = values.filter((v) => v > 0).sort((a, b) => a - b);
  const q = (p: number) => nz[Math.min(nz.length - 1, Math.floor(p * nz.length))] ?? 0;
  const t = [q(0.25), q(0.5), q(0.75)];
  return (v: number) => (v <= 0 ? 0 : v <= t[0] ? 1 : v <= t[1] ? 2 : v <= t[2] ? 3 : 4);
}

export function HeatLegend() {
  return (
    <div className="flex items-center gap-1.5 text-[11px] text-ink-3">
      <span>Less</span>
      {[0, 1, 2, 3, 4].map((l) => (
        <span key={l} className="size-2.5 rounded-[3px]" style={{ background: `var(--heat-${l})` }} />
      ))}
      <span>More</span>
    </div>
  );
}

export function Constancy({ daily, today }: { daily: Map<string, number>; today: string }) {
  const WEEKS = 53;
  const cell = 12, gap = 3, left = 28, top = 18;
  const todayDow = (parseDay(today).getUTCDay() + 6) % 7;
  const start = addDays(today, -(todayDow + (WEEKS - 1) * 7));
  const days = useMemo(() => Array.from({ length: WEEKS * 7 }, (_, i) => addDays(start, i)).filter((d) => d <= today), [start, today]);
  const level = useMemo(() => leveller(days.map((d) => daily.get(d) ?? 0)), [days, daily]);
  const [hover, setHover] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, []);

  const width = left + WEEKS * (cell + gap);
  const height = top + 7 * (cell + gap);
  const monthLabels: { x: number; label: string }[] = [];
  for (let w = 0; w < WEEKS; w++) {
    const d = parseDay(addDays(start, w * 7));
    const prev = parseDay(addDays(start, (w - 1) * 7));
    if (w === 0 || d.getUTCMonth() !== prev.getUTCMonth()) monthLabels.push({ x: left + w * (cell + gap), label: MONTHS[d.getUTCMonth()] });
  }
  if (monthLabels.length > 1 && monthLabels[1].x - monthLabels[0].x < 30) monthLabels.shift();

  const hv = hover ? daily.get(hover) ?? 0 : null;
  return (
    <div>
      <div className="mb-3 h-5 text-[13px] text-ink-2" aria-live="polite">
        {hover ? (
          <>
            <span className="text-ink">{fmtDay(hover, true)}</span>
            <span className="mx-1.5 text-ink-3">·</span>
            <span className="tnum">{hv ? `${fmtTokens(hv)} tokens` : "No activity"}</span>
          </>
        ) : (
          <span className="text-ink-3">
            <span className="pointer-coarse:hidden">Hover</span>
            <span className="hidden pointer-coarse:inline">Tap</span> a day for its total
          </span>
        )}
      </div>
      <div ref={scroller} className="-mx-1 overflow-x-auto overscroll-x-contain px-1 pb-1 [scrollbar-width:thin]">
        <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className="block min-w-[680px] max-w-none sm:w-full sm:h-auto" role="img" aria-label="Daily token activity over the last year">
          {monthLabels.map((m) => (
            <text key={m.x} x={m.x} y={10} fontSize={10} fill="var(--ink-3)">{m.label}</text>
          ))}
          {[0, 2, 4].map((r) => (
            <text key={r} x={0} y={top + r * (cell + gap) + cell - 2} fontSize={10} fill="var(--ink-3)">{WEEKDAYS[r]}</text>
          ))}
          {days.map((d, i) => {
            const w = Math.floor(i / 7), r = i % 7;
            const v = daily.get(d) ?? 0;
            return (
              <rect
                key={d}
                x={left + w * (cell + gap)}
                y={top + r * (cell + gap)}
                width={cell}
                height={cell}
                rx={3}
                fill={`var(--heat-${level(v)})`}
                stroke={hover === d ? "var(--ink)" : "none"}
                strokeWidth={1.5}
                onMouseEnter={() => setHover(d)}
                onMouseLeave={() => setHover(null)}
                onClick={() => setHover(d)}
              >
                <title>{`${fmtDay(d, true)}: ${v ? fmtTokens(v) + " tokens" : "no activity"}`}</title>
              </rect>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function Rhythm({ grid }: { grid: number[][] }) {
  const flat = grid.flat();
  const level = leveller(flat);
  const total = flat.reduce((a, b) => a + b, 0);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const hv = hover ? grid[hover[0]][hover[1]] : 0;
  return (
    <div>
      <div className="mb-3 h-5 text-[13px] text-ink-2" aria-live="polite">
        {hover ? (
          <>
            <span className="text-ink">{WEEKDAYS[hover[0]]}, {fmtHour(hover[1])}</span>
            <span className="mx-1.5 text-ink-3">·</span>
            <span className="tnum">{fmtTokens(hv)} tokens</span>
            {total > 0 && <span className="text-ink-3"> ({((hv / total) * 100).toFixed(1)}% of range)</span>}
          </>
        ) : (
          <span className="text-ink-3">When the work happens, in IST</span>
        )}
      </div>
      <div className="grid grid-cols-[30px_1fr] gap-x-2" role="img" aria-label="Tokens by weekday and hour of day, in IST">
        <div className="grid grid-rows-7 gap-[3px]">
          {WEEKDAYS.map((d) => (
            <div key={d} className="flex items-center text-[10px] text-ink-3">{d}</div>
          ))}
        </div>
        <div className="grid grid-rows-7 gap-[3px]">
          {grid.map((row, r) => (
            <div key={r} className="grid grid-cols-24 gap-[3px]" style={{ gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}>
              {row.map((v, h) => (
                <div
                  key={h}
                  className="aspect-square rounded-[3px]"
                  style={{ background: `var(--heat-${level(v)})`, outline: hover && hover[0] === r && hover[1] === h ? "1.5px solid var(--ink)" : "none" }}
                  onMouseEnter={() => setHover([r, h])}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => setHover([r, h])}
                  title={`${WEEKDAYS[r]} ${fmtHour(h)}: ${fmtTokens(v)} tokens`}
                />
              ))}
            </div>
          ))}
        </div>
        <div />
        <div className="mt-2 grid text-[10px] text-ink-3" style={{ gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}>
          {Array.from({ length: 24 }, (_, h) => (
            <div key={h} className="text-left">{h % 6 === 0 ? fmtHour(h).replace(" ", " ") : ""}</div>
          ))}
        </div>
      </div>
    </div>
  );
}
