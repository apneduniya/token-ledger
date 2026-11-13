"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTheme } from "next-themes";
import { RiArrowDownLine, RiArrowUpLine, RiCheckLine, RiClaudeFill, RiMoonClearLine, RiOpenaiFill, RiRefreshLine, RiSunLine } from "@remixicon/react";
import { paperColor, site } from "@/lib/site";
import type { CustomRange, Provider, Range, RangeKey, UsageData } from "@/lib/usage";
import {
  addDays, byModel, byProvider, customFromParams, customLabel, customPrevLabel, customToParams, dailyTotals, delta,
  filterRows, fmtDay, fmtHour, fmtPct, fmtTokens, fmtTokensLong, fmtUSD, isCustom, localNowHour, parseDay, prettyModel,
  previousRows, PROVIDERS, RANGES, rangeBounds, records, rhythm, series, sessionsFor, streaks, totalsOf,
} from "@/lib/usage";
import { cn } from "@/lib/utils";
import { Segmented } from "./segmented";
import { RangePicker } from "./range-picker";
import { VolumeChart } from "./volume-chart";
import { Constancy, HeatLegend, Rhythm } from "./heatmaps";
import { CostMix, ModelTable } from "./breakdowns";
import { ShareButton, type ShareStats } from "./share";
import { Mark } from "./mark";
import { compact, fixed, Num, usd } from "./num";

type Source = "all" | Provider;
const RANGE_NAMES: Record<RangeKey, string> = { "24h": "Last 24 hours", "7d": "Last 7 days", "30d": "Last 30 days", "90d": "Last 90 days", all: "All time" };
const PREV_NAMES: Record<RangeKey, string> = { "24h": "previous 24h", "7d": "previous 7 days", "30d": "previous 30 days", "90d": "previous 90 days", all: "" };
const rangeName = (r: Range) => (isCustom(r) ? customLabel(r) : RANGE_NAMES[r]);
const prevName = (r: Range) => (isCustom(r) ? customPrevLabel(r) : PREV_NAMES[r]);
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function Section({ title, kicker, right, children, className }: { title: string; kicker?: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border border-line bg-card p-5 sm:p-6", className)}>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          {kicker && <div className="mb-1 text-[11px] uppercase tracking-[0.12em] text-ink-3">{kicker}</div>}
          <h2 className="font-serif text-[26px] leading-none tracking-[-0.01em]">{title}</h2>
        </div>
        {right}
      </header>
      {children}
    </section>
  );
}

function Stat({ label, value, note, d }: { label: string; value: React.ReactNode; note?: React.ReactNode; d?: number | null }) {
  return (
    <div className="px-5 py-4 sm:px-6 sm:py-5">
      <div className="text-[12px] text-ink-3">{label}</div>
      <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="tnum text-[clamp(20px,6.6vw,26px)] font-semibold leading-none tracking-[-0.015em] sm:text-[30px]">{value}</span>
        {d != null && <Delta d={d} />}
      </div>
      {note && <div className="mt-1.5 text-[12px] text-ink-3">{note}</div>}
    </div>
  );
}

function Delta({ d, className }: { d: number; className?: string }) {
  const up = d >= 0;
  return (
    // Plain inline text (not inline-flex): an icon-first flex box takes the icon's bottom edge as its baseline and
    // rides above the surrounding text. The arrow is sized and nudged in em so it tracks any font size.
    <span className={cn("tnum whitespace-nowrap text-[12px] font-medium text-ink-2", className)}>
      {up ? <RiArrowUpLine className="mr-0.5 inline size-[1.05em] align-[-0.14em]" /> : <RiArrowDownLine className="mr-0.5 inline size-[1.05em] align-[-0.14em]" />}
      {d >= 1 ? `${(1 + d).toFixed(1 + d >= 10 ? 0 : 1)}×` : fmtPct(Math.abs(d), Math.abs(d) >= 0.1 ? 0 : 1)}
    </span>
  );
}

// Light/dark only; until someone picks, next-themes follows the system setting.
// The new theme is revealed as a circle growing from the click point (View Transitions API).
function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();

  // The browser chrome / status bar colour comes from <meta name="theme-color">, which only knows the OS scheme,
  // so a manual pick has to update it too.
  useEffect(() => {
    if (!resolvedTheme) return;
    const color = resolvedTheme === "dark" ? paperColor.dark : paperColor.light;
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", color));
  }, [resolvedTheme]);

  function toggle(e: React.MouseEvent<HTMLButtonElement>) {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
    if (!doc.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTheme(next);
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX || r.left + r.width / 2; // keyboard clicks report 0,0
    const y = e.clientY || r.top + r.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const css = getComputedStyle(document.documentElement);
    const easing = css.getPropertyValue("--ease-out").trim() || "cubic-bezier(0.23, 1, 0.32, 1)";
    // The minifier may rewrite 450ms as .45s, so read the unit.
    const raw = css.getPropertyValue("--dur-reveal").trim();
    const duration = (raw.endsWith("ms") ? parseFloat(raw) : parseFloat(raw) * 1000) || 450;
    doc
      .startViewTransition(() => flushSync(() => setTheme(next)))
      .ready.then(() =>
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration, easing, pseudoElement: "::view-transition-new(root)" },
        ),
      )
      .catch(() => {});
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Toggle light and dark theme"
      title="Toggle theme"
      className="press relative inline-flex size-9 items-center justify-center rounded-full border border-line bg-card text-ink-2 hover:text-ink"
    >
      <RiSunLine aria-hidden className="size-4 rotate-0 scale-100 opacity-100 transition-[transform,opacity] duration-(--dur-swap) ease-out motion-reduce:transition-opacity dark:-rotate-90 dark:scale-50 dark:opacity-0" />
      <RiMoonClearLine aria-hidden className="absolute size-4 rotate-90 scale-50 opacity-0 transition-[transform,opacity] duration-(--dur-swap) ease-out motion-reduce:transition-opacity dark:rotate-0 dark:scale-100 dark:opacity-100" />
    </button>
  );
}

function ReloadButton({ onData }: { onData: (d: UsageData) => void }) {
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  // quiet = the automatic fetch on page open: no "Updated"/"Failed" flash, and a failure just keeps the built-in snapshot
  async function reload(quiet = false) {
    if (state === "loading") return;
    setState("loading");
    try {
      const res = await fetch("/api/usage", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      onData((await res.json()) as UsageData);
      if (quiet) return setState("idle");
      setState("done");
      setTimeout(() => setState((s) => (s === "done" ? "idle" : s)), 1600);
    } catch {
      if (quiet) return setState("idle");
      setState("error");
      setTimeout(() => setState("idle"), 4000);
    }
  }
  // The page ships with the snapshot from its last deploy; swap in live numbers as soon as it opens.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void reload(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const label =
    state === "loading" ? "Fetching live data" : state === "done" ? "Live data loaded" : state === "error" ? "Couldn't refresh, try again" : "Reload live data";
  const text = state === "loading" ? "Fetching…" : state === "done" ? "Updated" : state === "error" ? "Failed" : "Reload";
  return (
    <>
    {/* Announce the outcome of a manual reload; the button's own label changes silently. */}
    <span className="sr-only" role="status">{state === "done" ? "Live data loaded" : state === "error" ? "Couldn't refresh, try again" : ""}</span>
    <button
      type="button"
      onClick={() => reload()}
      disabled={state === "loading"}
      aria-label={label}
      title={label}
      className={cn(
        "press inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-card px-3 text-[13px] text-ink-2 hover:text-ink disabled:cursor-wait",
        state === "error" && "text-ink",
      )}
    >
      {/* both icons stay mounted so the swap can cross-fade, like the theme toggle's sun and moon */}
      <span className="relative inline-flex size-4" aria-hidden>
        <RiRefreshLine
          className={cn(
            "size-4 transition-[transform,opacity] duration-(--dur-swap) ease-out motion-reduce:transition-opacity",
            state === "loading" && "animate-spin",
            state === "done" ? "scale-50 opacity-0" : "scale-100 opacity-100",
          )}
        />
        <RiCheckLine
          className={cn(
            "absolute inset-0 size-4 text-good transition-[transform,opacity] duration-(--dur-swap) ease-out motion-reduce:transition-opacity",
            state === "done" ? "scale-100 opacity-100" : "scale-50 opacity-0",
          )}
        />
      </span>
      <span className="hidden sm:inline" aria-hidden>{text}</span>
    </button>
    </>
  );
}

export function Dashboard({ data: initial }: { data: UsageData }) {
  const [data, setData] = useState(initial);
  // Numbers roll only when live data replaces them (page open, Reload); a range/source switch turns it off again.
  const [roll, setRoll] = useState(false);
  const [range, setRange] = useState<Range>("30d");
  // the last applied custom range, kept while a preset is showing so the picker reopens on it
  const [custom, setCustom] = useState<CustomRange | null>(null);
  const [source, setSource] = useState<Source>("all");
  const [metric, setMetric] = useState<"tokens" | "cost">("tokens");

  // keep the view in the URL so a shared link opens on the same range
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const r = p.get("range") as RangeKey | null;
    const c = customFromParams(p.get("from"), p.get("to"));
    if (c) {
      setCustom(c);
      setRange(c);
    } else if (r && RANGES.some((x) => x.key === r)) setRange(r);
    const s = p.get("source") as Source | null;
    if (s === "claude" || s === "codex") setSource(s);
  }, []);
  useEffect(() => {
    const p = new URLSearchParams();
    if (isCustom(range)) {
      const c = customToParams(range);
      p.set("from", c.from);
      p.set("to", c.to);
    } else if (range !== "30d") p.set("range", range);
    if (source !== "all") p.set("source", source);
    const q = p.toString().replace(/%3A/g, ":"); // "T09:00" reads better in a shared link than "T09%3A00"
    window.history.replaceState(null, "", q ? `?${q}` : window.location.pathname);
  }, [range, source]);

  const scoped = useMemo<UsageData>(
    () => (source === "all" ? data : { ...data, rows: data.rows.filter((r) => r[1] === source) }),
    [data, source],
  );
  const today = localNowHour(data).slice(0, 10);

  const m = useMemo(() => {
    const rows = filterRows(scoped, range);
    const prev = previousRows(scoped, range);
    const t = totalsOf(rows);
    const pt = prev ? totalsOf(prev) : null;
    const s = series(scoped, range);
    const models = byModel(rows);
    const prov = byProvider(rows);
    const daily = dailyTotals(scoped);
    const streak = streaks(daily, today);
    const rec = records(rows);
    const grid = rhythm(rows);
    const sessions = sessionsFor(data, range);
    const sessionCount = sessions ? (source === "all" ? sessions.total : sessions[source]) : null;
    const inputSide = t.input + t.cacheRead + t.cacheWrite;
    const weekdayTotals = grid.map((r) => r.reduce((a, b) => a + b, 0));
    const busiestDow = weekdayTotals.indexOf(Math.max(...weekdayTotals));
    const hourTotals = Array.from({ length: 24 }, (_, h) => grid.reduce((a, r) => a + r[h], 0));
    const busiestHour = hourTotals.indexOf(Math.max(...hourTotals));
    return { rows, t, pt, s, models, prov, daily, streak, rec, grid, sessionCount, inputSide, busiestDow, busiestHour };
  }, [scoped, data, range, source, today]);

  const big = fmtTokensLong(m.t.tokens);
  const hit = m.inputSide ? m.t.cacheRead / m.inputSide : 0;
  const firstDay = data.rows[0]?.[0].slice(0, 10) ?? today;
  // a preset's days, so the custom picker opens on what's showing
  const presetDays = useMemo(() => {
    const start = rangeBounds(data, isCustom(range) ? "30d" : range).start.slice(0, 10) || firstDay;
    return { from: start < firstDay ? firstDay : start, to: today };
  }, [data, range, firstDay, today]);

  const share: ShareStats = useMemo(() => {
    const last26 = Array.from({ length: 26 * 7 }, (_, i) => {
      const dow = (parseDay(today).getUTCDay() + 6) % 7;
      return addDays(today, -(dow + 25 * 7) + i);
    });
    const vals = last26.map((d) => (d <= today ? m.daily.get(d) ?? 0 : 0));
    const nz = vals.filter((v) => v > 0).sort((a, b) => a - b);
    const q = (p: number) => nz[Math.floor(p * (nz.length - 1))] ?? 0;
    const lv = (v: number) => (v <= 0 ? 0 : v <= q(0.25) ? 1 : v <= q(0.5) ? 2 : v <= q(0.75) ? 3 : 4);
    const pts = m.s.points.slice(-60);
    return {
      rangeLabel: rangeName(range),
      tokens: big.unit ? big : { value: fmtTokens(m.t.tokens), unit: "" },
      cost: fmtUSD(m.t.cost, 0),
      // custom ranges have no session count; the card shows model calls in that slot instead
      calls: m.sessionCount != null ? ["Sessions", m.sessionCount.toLocaleString("en-US")] : ["Model calls", fmtTokens(m.t.requests)],
      topModel: m.models[0] ? prettyModel(m.models[0].model) : "—",
      cacheHit: fmtPct(hit, 1),
      streak: `${m.streak.current} day${m.streak.current === 1 ? "" : "s"}`,
      bars: pts.map((p) => ({ claude: source === "codex" ? 0 : p.claude, codex: source === "claude" ? 0 : p.codex })),
      heat: vals.map(lv),
      since: fmtDay(firstDay, true),
    };
  }, [m, range, big, hit, today, firstDay, source]);

  const visible = { claude: source !== "codex", codex: source !== "claude" };
  const updated = new Date(data.generatedAt);
  const updatedLocal = new Date(updated.getTime() + data.tzOffsetMin * 60000);
  const updatedLabel = `${fmtDay(updatedLocal.toISOString().slice(0, 10), true)}, ${updatedLocal.toISOString().slice(11, 16)} IST`;
  const tokenDelta = delta(m.t.tokens, m.pt?.tokens);

  return (
    <div className="mx-auto w-full max-w-[1180px] px-4 pb-16 sm:px-6 lg:px-8">
      {/* masthead */}
      <header className="flex items-center justify-between gap-4 py-5 sm:py-6">
        <div className="flex min-w-0 items-center gap-3">
          <Mark className="size-8" />
          <div className="flex min-w-0 items-baseline gap-2">
            <span translate="no" className="whitespace-nowrap font-serif text-[24px] leading-none">{site.title}</span>
            <span className="hidden truncate text-[13px] text-ink-3 sm:inline">{site.owner}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ReloadButton
            onData={(d) => {
              setRoll(true);
              setData(d);
            }}
          />
          <ThemeToggle />
          <ShareButton stats={share} />
        </div>
      </header>

      {/* controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-line py-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            label="Time range"
            value={isCustom(range) ? "custom" : range}
            onChange={(r) => {
              setRoll(false);
              setRange(r as RangeKey);
            }}
            options={RANGES.map((r) => ({ value: r.key as RangeKey | "custom", label: r.label }))} />
          <RangePicker
            value={custom}
            active={isCustom(range)}
            daily={m.daily}
            firstDay={firstDay}
            today={today}
            initial={presetDays}
            onApply={(c) => {
              setRoll(false);
              setCustom(c);
              setRange(c);
            }}
          />
        </div>
        <Segmented
          label="Source"
          value={source}
          onChange={(s) => {
            setRoll(false);
            setSource(s);
          }}
          options={[
            { value: "all", label: "All" },
            ...PROVIDERS.map((p) => ({
              value: p.key as Source,
              label: (
                <span className="inline-flex items-center gap-1.5">
                  {p.key === "claude" ? (
                    <RiClaudeFill className="size-3.5" style={{ color: "var(--claude)" }} aria-hidden />
                  ) : (
                    <RiOpenaiFill className="size-3.5" style={{ color: "var(--codex)" }} aria-hidden />
                  )}
                  {p.label}
                </span>
              ),
            })),
          ]}
        />
      </div>

      {/* hero */}
      <section className="relative grid gap-8 py-10 sm:py-14 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-end">
        <div>
          <div className="enter" style={{ "--enter-y": "10px", "--enter-dur": "var(--dur-enter)" } as React.CSSProperties}>
          {/* The kicker is part of the h1 so the page's only top-level heading says what the number is. */}
          <h1>
            <span className="mb-4 block text-[12px] uppercase tracking-[0.14em] text-ink-3">Tokens processed · {rangeName(range)}</span>{" "}
            <span className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="hero-num text-[68px] font-semibold leading-[0.9] tracking-[-0.04em] sm:text-[104px]">
                {big.unit ? (
                  <Num value={Number(big.value.replace(/,/g, ""))} format={fixed(big.value.split(".")[1]?.length ?? 0)} animate={roll} />
                ) : (
                  <Num value={m.t.tokens} format={compact} animate={roll} />
                )}
              </span>{" "}
              {big.unit && <span className="font-serif text-[36px] italic leading-none text-ink-2 sm:text-[52px]">{big.unit}</span>}
            </span>
          </h1>
          </div>
          <p style={{ "--enter-delay": "80ms" } as React.CSSProperties} className="enter mt-5 max-w-[520px] text-pretty text-[15px] leading-relaxed text-ink-2">
            Across{" "}
            {/* session windows come from a separate count that can lag the hourly rows; don't print "0 sessions" next to real calls */}
            {m.sessionCount != null && (m.sessionCount > 0 || !m.t.requests) && (
              <>
                <span className="tnum text-ink">{plural(m.sessionCount, "session")}</span> and{" "}
              </>
            )}
            <span className="tnum text-ink">{plural(m.t.requests, "model call")}</span>
            {m.prov.claude.tokens > 0 && m.prov.codex.tokens > 0 && (
              <>
                , <span className="text-ink">{fmtPct(m.prov.claude.tokens / m.t.tokens, 0)}</span> through Claude Code
              </>
            )}
            .
            {tokenDelta != null && (
              <>
                {" "}
                <span className="whitespace-nowrap">
                  <Delta d={tokenDelta} className="text-[15px] text-ink" /> vs the {prevName(range)}.
                </span>
              </>
            )}
          </p>
        </div>
        <div style={{ "--enter-delay": "140ms" } as React.CSSProperties} className="enter grid grid-cols-2 overflow-hidden rounded-2xl border border-line bg-card [&>*]:border-line [&>*:nth-child(odd)]:border-r [&>*:nth-child(-n+2)]:border-b">
          <Stat label="API-equivalent cost" value={<Num value={Math.round(m.t.cost)} format={usd} animate={roll} />} d={delta(m.t.cost, m.pt?.cost)} note={m.t.unpricedRequests ? `${fmtPct(m.t.unpricedRequests / Math.max(m.t.requests, 1))} of calls unpriced` : "At public API rates"} />
          <Stat label="Saved by caching" value={<Num value={Math.round(m.t.cacheSavings)} format={usd} animate={roll} />} note={m.inputSide ? `${fmtPct(hit)} of input read from cache` : "Nothing read yet"} />
          <Stat label="Output written" value={<Num value={m.t.output} format={compact} animate={roll} />} note={m.t.reasoning ? `incl. ${fmtTokens(m.t.reasoning)} reasoning` : "Generated tokens"} d={delta(m.t.output, m.pt?.output)} />
          <Stat label="Current streak" value={<Num value={m.streak.current} suffix="d" animate={roll} />} note={`Longest ${m.streak.longest}d · ${plural(m.streak.activeDays, "active day")}`} />
        </div>
      </section>

      {/* volume */}
      <Section
        kicker={m.s.bucket === "hour" ? "Hourly" : m.s.bucket === "week" ? "Weekly" : "Daily"}
        title="Volume"
        right={
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-4 text-[12px]">
              {PROVIDERS.filter((p) => visible[p.key]).map((p) => (
                <span key={p.key} className="flex items-center gap-1.5 text-ink-2">
                  <span className="size-2 rounded-[3px]" style={{ background: `var(--${p.key})` }} />
                  {p.label}
                  <span className="tnum text-ink">{metric === "tokens" ? fmtTokens(m.prov[p.key].tokens) : fmtUSD(m.prov[p.key].cost, 0)}</span>
                </span>
              ))}
            </div>
            <Segmented size="sm" label="Metric" value={metric} onChange={setMetric} options={[{ value: "tokens", label: "Tokens" }, { value: "cost", label: "Cost" }]} />
          </div>
        }
      >
        <VolumeChart points={m.s.points} bucket={m.s.bucket} metric={metric} visible={visible} />
      </Section>

      {/* consistency */}
      <Section className="mt-4" kicker="Last 12 months" title="Consistency" right={<HeatLegend />}>
        <Constancy daily={m.daily} today={today} />
      </Section>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Section kicker={rangeName(range)} title="Models">
          <ModelTable lines={m.models} total={m.t.tokens} />
        </Section>
        <Section kicker={rangeName(range)} title="Where the cost goes">
          <CostMix t={m.t} />
        </Section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Section kicker={rangeName(range)} title="Rhythm" right={<HeatLegend />}>
          <Rhythm grid={m.grid} />
        </Section>
        <Section kicker={rangeName(range)} title="Records">
          <dl className="divide-y divide-line text-[13px]">
            {[
              ["Biggest day", m.rec.peakDay ? fmtDay(m.rec.peakDay[0], true) : "—", m.rec.peakDay ? fmtTokens(m.rec.peakDay[1]) : ""],
              ["Biggest hour", m.rec.peakHour ? `${fmtDay(m.rec.peakHour[0])}, ${fmtHour(Number(m.rec.peakHour[0].slice(11, 13)))}` : "—", m.rec.peakHour ? fmtTokens(m.rec.peakHour[1]) : ""],
              ["Busiest weekday", m.t.tokens ? WEEKDAY_NAMES[m.busiestDow] : "—", ""],
              ["Busiest hour of day", m.t.tokens ? fmtHour(m.busiestHour) : "—", ""],
              ["Per active day", m.rec.activeDays ? fmtTokens(m.t.tokens / m.rec.activeDays) : "—", m.rec.activeDays ? fmtUSD(m.t.cost / m.rec.activeDays, 0) : ""],
              ["Per active hour", m.rec.activeHours ? fmtTokens(m.t.tokens / m.rec.activeHours) : "—", m.rec.activeHours ? plural(m.rec.activeHours, "hour") : ""],
            ].map(([k, v, n]) => (
              <div key={k} className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0">
                <dt className="text-ink-3">{k}</dt>
                <dd className="text-right">
                  <span className="tnum font-medium text-ink">{v}</span>
                  {n && <span className="tnum ml-2 text-ink-3">{n}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </Section>
      </div>

      <footer className="mt-10 flex flex-col gap-2 border-t border-line pt-6 text-[12px] leading-relaxed text-ink-3 sm:flex-row sm:justify-between">
        <p className="max-w-[640px] text-pretty">
          Read from local Claude Code and Codex session logs on two machines. Only hourly totals per model leave them, never prompts, code or project names.
          Costs are API-equivalent estimates at public rates; subscription billing differs.
        </p>
        <p className="tnum shrink-0">Updated {updatedLabel}</p>
      </footer>
    </div>
  );
}
