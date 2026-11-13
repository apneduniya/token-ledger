export type Provider = "claude" | "codex";

export type RawRow = [
  hour: string,
  provider: Provider,
  model: string,
  input: number,
  cacheRead: number,
  cacheWrite: number,
  output: number,
  reasoning: number,
  requests: number,
  costInput: number | null,
  costCacheRead: number | null,
  costCacheWrite: number | null,
  costOutput: number | null,
  cacheSavings: number | null,
];

export type UsageData = {
  version: number;
  generatedAt: string;
  tzOffsetMin: number;
  rows: RawRow[];
  sessionsPerDay: [string, Provider, number][];
  sessionWindows: Record<string, Partial<Record<Provider | "*", number>>>;
  unpriced: string[];
};

export type RangeKey = "24h" | "7d" | "30d" | "90d" | "all";
export const RANGES: { key: RangeKey; label: string; days: number }[] = [
  { key: "24h", label: "24H", days: 1 },
  { key: "7d", label: "7D", days: 7 },
  { key: "30d", label: "30D", days: 30 },
  { key: "90d", label: "90D", days: 90 },
  { key: "all", label: "All", days: Infinity },
];

/** A picked period in the data's local time: hour keys "YYYY-MM-DDTHH", `from` inclusive, `to` exclusive. */
export type CustomRange = { from: string; to: string };
export type Range = RangeKey | CustomRange;
export const isCustom = (r: Range): r is CustomRange => typeof r === "object";

export const PROVIDERS: { key: Provider; label: string }[] = [
  { key: "claude", label: "Claude Code" },
  { key: "codex", label: "Codex" },
];

export type Totals = {
  tokens: number;
  input: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
  reasoning: number;
  requests: number;
  cost: number;
  costInput: number;
  costCacheRead: number;
  costCacheWrite: number;
  costOutput: number;
  cacheSavings: number;
  unpricedRequests: number;
};

export const emptyTotals = (): Totals => ({
  tokens: 0, input: 0, cacheRead: 0, cacheWrite: 0, output: 0, reasoning: 0, requests: 0,
  cost: 0, costInput: 0, costCacheRead: 0, costCacheWrite: 0, costOutput: 0, cacheSavings: 0, unpricedRequests: 0,
});

export function addRow(t: Totals, r: RawRow) {
  t.input += r[3];
  t.cacheRead += r[4];
  t.cacheWrite += r[5];
  t.output += r[6];
  t.reasoning += r[7];
  t.requests += r[8];
  t.tokens += r[3] + r[4] + r[5] + r[6];
  if (r[9] === null) {
    t.unpricedRequests += r[8];
    return;
  }
  t.costInput += r[9];
  t.costCacheRead += r[10] ?? 0;
  t.costCacheWrite += r[11] ?? 0;
  t.costOutput += r[12] ?? 0;
  t.cacheSavings += r[13] ?? 0;
  t.cost += r[9] + (r[10] ?? 0) + (r[11] ?? 0) + (r[12] ?? 0);
}

/* ---------- dates (all in the data's local offset, stored as plain strings) ---------- */

const DAY = 86400000;
export const dayKey = (d: Date) => d.toISOString().slice(0, 10);
export const parseDay = (k: string) => new Date(k + "T00:00:00Z");
export const addDays = (k: string, n: number) => dayKey(new Date(parseDay(k).getTime() + n * DAY));
export const daysBetween = (a: string, b: string) => Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / DAY);

/** Local "now" as YYYY-MM-DDTHH in the data's offset. */
export function localNowHour(data: UsageData) {
  const t = new Date(new Date(data.generatedAt).getTime() + data.tzOffsetMin * 60000);
  return t.toISOString().slice(0, 13);
}

/** Row keys are "YYYY-MM-DDTHH" (hourly) or "YYYY-MM-DDTHH:MM" (10-minute, last 49h); both read as local wall time. */
export function keyTime(key: string) {
  return new Date(key.length > 13 ? `${key}:00Z` : `${key}:00:00Z`).getTime();
}

export function rangeStartHour(data: UsageData, range: RangeKey): string {
  const now = localNowHour(data);
  if (range === "all") return "";
  if (range === "24h") {
    // Rolling: the last 49h are stored in 10-minute buckets ("YYYY-MM-DDTHH:MM"), so cut at generatedAt - 24h,
    // floored to 10 minutes. Must match the "24h" session window in collector/merge.py.
    const t = new Date(new Date(data.generatedAt).getTime() + data.tzOffsetMin * 60000 - DAY);
    t.setUTCMinutes(Math.floor(t.getUTCMinutes() / 10) * 10, 0, 0);
    return t.toISOString().slice(0, 16);
  }
  const days = RANGES.find((r) => r.key === range)!.days;
  return addDays(now.slice(0, 10), -(days - 1)) + "T00";
}

/** Start and (exclusive) end key of a range; end "" means open-ended. Keys compare as strings, so an hour key
 *  bounds the 10-minute keys inside it ("…T05" <= "…T05:10" < "…T06"). */
export function rangeBounds(data: UsageData, range: Range): { start: string; end: string } {
  return isCustom(range) ? { start: range.from, end: range.to } : { start: rangeStartHour(data, range), end: "" };
}

export function filterRows(data: UsageData, range: Range) {
  const { start, end } = rangeBounds(data, range);
  return data.rows.filter((r) => r[0] >= start && (!end || r[0] < end));
}

const HOUR = 3600000;
const spanMs = (range: Exclude<Range, "all">) =>
  isCustom(range) ? keyTime(range.to) - keyTime(range.from)
  : range === "24h" ? 24 * HOUR
  : RANGES.find((r) => r.key === range)!.days * DAY;

/** The same-length stretch just before the range, for the "vs previous" deltas. */
export function previousRows(data: UsageData, range: Range) {
  if (range === "all") return null;
  const { start } = rangeBounds(data, range);
  const prevStart = new Date(keyTime(start) - spanMs(range)).toISOString().slice(0, start.length);
  return data.rows.filter((r) => r[0] >= prevStart && r[0] < start);
}

/** Last hour key a custom range covers, capped at the data's "now" so a range ending today has no empty future. */
function customLastHour(data: UsageData, range: CustomRange) {
  const last = new Date(keyTime(range.to) - HOUR).toISOString().slice(0, 13);
  const now = localNowHour(data);
  return last < now ? last : now;
}

export function totalsOf(rows: RawRow[]) {
  const t = emptyTotals();
  for (const r of rows) addRow(t, r);
  return t;
}

/* ---------- time series ---------- */

export type Bucket = "hour" | "day" | "week";
export type SeriesPoint = {
  key: string;
  label: string;
  claude: number;
  codex: number;
  claudeCost: number;
  codexCost: number;
};

export function bucketFor(data: UsageData, range: Range): Bucket {
  if (isCustom(range)) {
    const hours = spanMs(range) / HOUR;
    return hours <= 48 ? "hour" : hours <= 120 * 24 ? "day" : "week";
  }
  if (range === "24h") return "hour";
  if (range === "all") {
    const first = data.rows[0]?.[0].slice(0, 10);
    const span = first ? daysBetween(first, localNowHour(data).slice(0, 10)) : 0;
    return span > 120 ? "week" : "day";
  }
  return "day";
}

const weekStart = (day: string) => {
  const dow = (parseDay(day).getUTCDay() + 6) % 7; // Monday = 0
  return addDays(day, -dow);
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const fmtDay = (k: string, withYear = false) => {
  const d = parseDay(k.slice(0, 10));
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${withYear ? " " + d.getUTCFullYear() : ""}`;
};
export const fmtHour = (h: number) => (h === 0 ? "12 AM" : h < 12 ? `${h} AM` : h === 12 ? "12 PM" : `${h - 12} PM`);

export function series(data: UsageData, range: Range): { bucket: Bucket; points: SeriesPoint[] } {
  const bucket = bucketFor(data, range);
  const rows = filterRows(data, range);
  const now = localNowHour(data);
  const { start } = rangeBounds(data, range);
  const lastHour = isCustom(range) ? customLastHour(data, range) : now;
  const keys: string[] = [];
  if (bucket === "hour") {
    // every clock hour the window touches (25 when the rolling 24h starts mid-hour; the first one is partial)
    const end = keyTime(lastHour);
    for (let t = keyTime(start.slice(0, 13)); t <= end; t += HOUR) keys.push(new Date(t).toISOString().slice(0, 13));
  } else {
    const first = range === "all" ? (data.rows[0]?.[0].slice(0, 10) ?? now.slice(0, 10)) : start.slice(0, 10);
    let k = bucket === "week" ? weekStart(first) : first;
    const last = lastHour.slice(0, 10);
    while (k <= last) {
      keys.push(k);
      k = addDays(k, bucket === "week" ? 7 : 1);
    }
  }
  const map = new Map<string, SeriesPoint>(
    keys.map((k) => [
      k,
      {
        key: k,
        label: bucket === "hour" ? fmtHour(Number(k.slice(11, 13))) : bucket === "week" ? `Week of ${fmtDay(k)}` : fmtDay(k),
        claude: 0, codex: 0, claudeCost: 0, codexCost: 0,
      },
    ]),
  );
  for (const r of rows) {
    const k = bucket === "hour" ? r[0].slice(0, 13) : bucket === "week" ? weekStart(r[0].slice(0, 10)) : r[0].slice(0, 10);
    const p = map.get(k);
    if (!p) continue;
    p[r[1]] += r[3] + r[4] + r[5] + r[6];
    p[`${r[1]}Cost`] += (r[9] ?? 0) + (r[10] ?? 0) + (r[11] ?? 0) + (r[12] ?? 0);
  }
  return { bucket, points: [...map.values()] };
}

/* ---------- breakdowns ---------- */

export type ModelLine = { model: string; provider: Provider; totals: Totals };
export function byModel(rows: RawRow[]): ModelLine[] {
  const m = new Map<string, ModelLine>();
  for (const r of rows) {
    const k = r[1] + "|" + r[2];
    if (!m.has(k)) m.set(k, { model: r[2], provider: r[1], totals: emptyTotals() });
    addRow(m.get(k)!.totals, r);
  }
  return [...m.values()].sort((a, b) => b.totals.tokens - a.totals.tokens);
}

export function byProvider(rows: RawRow[]) {
  const out = { claude: emptyTotals(), codex: emptyTotals() } as Record<Provider, Totals>;
  for (const r of rows) addRow(out[r[1]], r);
  return out;
}

/** 7 x 24 grid of tokens, Monday first, local time. */
export function rhythm(rows: RawRow[]) {
  const grid = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
  for (const r of rows) {
    const dow = (parseDay(r[0].slice(0, 10)).getUTCDay() + 6) % 7;
    grid[dow][Number(r[0].slice(11, 13))] += r[3] + r[4] + r[5] + r[6];
  }
  return grid;
}

export function dailyTotals(data: UsageData) {
  const m = new Map<string, number>();
  for (const r of data.rows) {
    const k = r[0].slice(0, 10);
    m.set(k, (m.get(k) ?? 0) + r[3] + r[4] + r[5] + r[6]);
  }
  return m;
}

export function streaks(daily: Map<string, number>, today: string) {
  const days = [...daily.keys()].filter((k) => (daily.get(k) ?? 0) > 0).sort();
  let longest = 0, run = 0, prev = "";
  for (const d of days) {
    run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  let current = 0;
  let k = (daily.get(today) ?? 0) > 0 ? today : addDays(today, -1);
  while ((daily.get(k) ?? 0) > 0) {
    current++;
    k = addDays(k, -1);
  }
  return { longest, current, activeDays: days.length, firstDay: days[0] };
}

export function records(rows: RawRow[]) {
  const days = new Map<string, number>(), hours = new Map<string, number>();
  for (const r of rows) {
    const t = r[3] + r[4] + r[5] + r[6];
    days.set(r[0].slice(0, 10), (days.get(r[0].slice(0, 10)) ?? 0) + t);
    hours.set(r[0].slice(0, 13), (hours.get(r[0].slice(0, 13)) ?? 0) + t);
  }
  const top = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1])[0];
  return { peakDay: top(days), peakHour: top(hours), activeHours: hours.size, activeDays: days.size };
}

/** Distinct sessions for a preset range. Custom ranges have no precomputed window (a session can span days, so
 *  daily counts don't add up), so they get null and the page leaves the count out. */
export function sessionsFor(data: UsageData, range: Range) {
  if (isCustom(range)) return null;
  // "1d" is the old calendar-day window, kept for datasets built before the rolling "24h" one existed
  const w = (range === "24h" ? data.sessionWindows["24h"] ?? data.sessionWindows["1d"] : data.sessionWindows[range]) ?? {};
  return { total: w["*"] ?? 0, claude: w.claude ?? 0, codex: w.codex ?? 0 };
}

/* ---------- formatting ---------- */

export function fmtTokens(n: number, digits = 1) {
  // Drop trailing zeros so neighbouring values share a precision ("6.5B" next to "13B", not "6.50B").
  return fmtTokensRaw(n, digits).replace(/(\.\d*?)0+([KMBT])$/, "$1$2").replace(/\.([KMBT])$/, "$1");
}

function fmtTokensRaw(n: number, digits: number) {
  const abs = Math.abs(n);
  if (abs >= 1e12) return (n / 1e12).toFixed(abs >= 1e13 ? 1 : 2) + "T";
  if (abs >= 1e9) return (n / 1e9).toFixed(abs >= 1e10 ? 1 : 2) + "B";
  if (abs >= 1e6) return (n / 1e6).toFixed(abs >= 1e8 ? 0 : digits) + "M";
  if (abs >= 1e3) return (n / 1e3).toFixed(abs >= 1e5 ? 0 : digits) + "K";
  return String(Math.round(n));
}

export function fmtTokensLong(n: number) {
  if (n >= 1e12) return { value: (n / 1e12).toFixed(2), unit: "trillion" };
  if (n >= 1e9) return { value: (n / 1e9).toFixed(2), unit: "billion" };
  if (n >= 1e6) return { value: (n / 1e6).toFixed(1), unit: "million" };
  return { value: Math.round(n).toLocaleString("en-US"), unit: "" };
}

export const fmtUSD = (n: number, digits?: number) =>
  "$" + n.toLocaleString("en-US", { minimumFractionDigits: digits ?? (n >= 1000 ? 0 : 2), maximumFractionDigits: digits ?? (n >= 1000 ? 0 : 2) });

export const fmtPct = (n: number, digits = 1) => (n * 100).toFixed(digits) + "%";

export function delta(cur: number, prev: number | null | undefined) {
  if (!prev) return null;
  return (cur - prev) / prev;
}

export function prettyModel(m: string) {
  if (m === "unknown") return "Unattributed";
  const c = m.match(/^claude-(opus|sonnet|haiku|fable)-(\d+)-(\d+)/);
  if (c) return `${c[1][0].toUpperCase()}${c[1].slice(1)} ${c[2]}.${c[3]}`;
  if (m === "codex-auto-review") return "Codex auto-review";
  const g = m.match(/^gpt-([\d.]+)(?:-(.*))?$/);
  if (g) {
    const rest = (g[2] ?? "").split("-").filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
    return `GPT-${g[1]}${rest ? " " + rest : ""}`;
  }
  return m;
}

/* ---------- custom ranges: labels and URL form ---------- */

/** "1 – 15 Oct 2026", "28 Sep – 15 Oct", "14 Nov, 9 AM – 6 PM"; the year is left out when `short` and it's this year's. */
export function customLabel(range: CustomRange, thisYear?: string) {
  const fromDay = range.from.slice(0, 10);
  const fromH = Number(range.from.slice(11, 13));
  const toH = Number(range.to.slice(11, 13));
  // a range ending at midnight ends on the previous day
  const lastDay = toH === 0 ? addDays(range.to.slice(0, 10), -1) : range.to.slice(0, 10);
  const year = (k: string) => (k.slice(0, 4) === thisYear ? "" : " " + k.slice(0, 4));
  const d = (k: string) => fmtDay(k);
  if (fromH === 0 && toH === 0) {
    if (fromDay === lastDay) return d(fromDay) + year(fromDay);
    if (fromDay.slice(0, 7) === lastDay.slice(0, 7)) return `${parseDay(fromDay).getUTCDate()} – ${d(lastDay)}${year(lastDay)}`;
    if (fromDay.slice(0, 4) === lastDay.slice(0, 4)) return `${d(fromDay)} – ${d(lastDay)}${year(lastDay)}`;
    return `${d(fromDay)}${year(fromDay) || " " + fromDay.slice(0, 4)} – ${d(lastDay)}${year(lastDay) || " " + lastDay.slice(0, 4)}`;
  }
  // ending at midnight means through the end of lastDay, not "12 AM" (which reads as its start)
  if (fromDay === lastDay) return `${d(fromDay)}${year(fromDay)}, ${fmtHour(fromH)} – ${toH === 0 ? "end of day" : fmtHour(toH)}`;
  if (toH === 0) return `${d(fromDay)}, ${fmtHour(fromH)} – end of ${d(lastDay)}${year(lastDay)}`;
  return `${d(fromDay)}, ${fmtHour(fromH)} – ${d(lastDay)}${year(lastDay)}, ${fmtHour(toH)}`;
}

/** "previous 15 days", "previous day", "previous 9 hours": the stretch the deltas compare against. */
export function customPrevLabel(range: CustomRange) {
  const hours = (keyTime(range.to) - keyTime(range.from)) / HOUR;
  if (hours % 24 === 0) return hours === 24 ? "previous day" : `previous ${hours / 24} days`;
  if (hours > 48) return `previous ${+(hours / 24).toFixed(1)} days`; // "previous 7.6 days", not "183 hours"
  return hours === 1 ? "previous hour" : `previous ${hours} hours`;
}

/** URL form: whole days as dates with `to` inclusive (?from=2026-10-01&to=2026-10-15); otherwise exact local times
 *  with `to` exclusive (?from=2026-11-14T09:00&to=2026-11-14T18:00). */
export function customToParams(range: CustomRange) {
  if (range.from.endsWith("T00") && range.to.endsWith("T00")) {
    return { from: range.from.slice(0, 10), to: addDays(range.to.slice(0, 10), -1) };
  }
  return { from: `${range.from}:00`, to: `${range.to}:00` };
}

export function customFromParams(from: string | null, to: string | null): CustomRange | null {
  const day = /^\d{4}-\d{2}-\d{2}$/, time = /^(\d{4}-\d{2}-\d{2})T(\d{2}):00$/;
  if (!from || !to) return null;
  const valid = (k: string) => !Number.isNaN(parseDay(k).getTime()) && dayKey(parseDay(k)) === k;
  const start = day.test(from) ? `${from}T00` : time.test(from) ? from.slice(0, 13) : null;
  let end: string | null = null;
  if (day.test(to)) end = valid(to) ? `${addDays(to, 1)}T00` : null;
  else if (time.test(to)) end = to.slice(11, 13) === "24" ? `${addDays(to.slice(0, 10), 1)}T00` : to.slice(0, 13);
  if (!start || !end || !valid(start.slice(0, 10)) || !valid(end.slice(0, 10))) return null;
  if (Number(start.slice(11, 13)) > 23 || Number(end.slice(11, 13)) > 23 || start >= end) return null;
  return { from: start, to: end };
}
