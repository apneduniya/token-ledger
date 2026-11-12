import type { UsageData } from "./usage";

// Usage comes from the collector service on the VPS (~/apps/token-ledger, see README), fetched on the server and
// cached for a minute, so the first paint is current without redeploys. The browser then fetches /api/usage once
// for the very latest numbers.
const EMPTY: UsageData = { version: 1, generatedAt: new Date(0).toISOString(), tzOffsetMin: 330, rows: [], sessionsPerDay: [], sessionWindows: {}, unpriced: [] };

export async function getUsage(revalidate = 60): Promise<UsageData> {
  const url = process.env.LEDGER_API_URL;
  const token = process.env.LEDGER_API_TOKEN;
  if (!url || !token) return EMPTY;
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/usage`, {
      headers: { Authorization: `Bearer ${token}` },
      next: { revalidate },
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) throw new Error(`usage endpoint ${res.status}`);
    return (await res.json()) as UsageData;
  } catch (e) {
    // During a build there's no earlier page to fall back on, so render empty (the browser fetch fills it in).
    // After that, throwing makes Next keep serving the last good page instead of caching an empty one.
    if (process.env.NEXT_PHASE === "phase-production-build") return EMPTY;
    throw e;
  }
}
