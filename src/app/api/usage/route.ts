// Proxies the Reload button to the collector endpoint on the VPS. The upstream URL and token
// stay server-side; the browser only ever sees aggregated totals, the same as the static page.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const url = process.env.LEDGER_API_URL;
  const token = process.env.LEDGER_API_TOKEN;
  if (!url || !token) return Response.json({ error: "live refresh not configured" }, { status: 503 });
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/usage`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(55_000),
    });
    if (!res.ok) return Response.json({ error: "upstream failed" }, { status: 502 });
    return new Response(res.body, {
      headers: {
        "Content-Type": "application/json",
        // the collector already refreshes at most once a minute; the edge cache absorbs bursts of clicks
        "Cache-Control": "public, max-age=0, s-maxage=20",
      },
    });
  } catch {
    return Response.json({ error: "upstream unreachable" }, { status: 504 });
  }
}
