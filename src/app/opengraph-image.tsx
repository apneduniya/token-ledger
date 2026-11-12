import { ImageResponse } from "next/og";
import { getUsage } from "@/lib/data";
import { site } from "@/lib/site";
import { byModel, dailyTotals, fmtTokens, fmtTokensLong, fmtUSD, localNowHour, prettyModel, series, totalsOf } from "@/lib/usage";

export const alt = "Token Ledger: Claude Code and Codex usage";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 600; // link previews: current within 10 minutes

export default async function OG() {
  const usage = await getUsage(600);
  const t = totalsOf(usage.rows);
  const big = fmtTokensLong(t.tokens);
  const top = byModel(usage.rows)[0];
  const days = dailyTotals(usage).size;
  const pts = series(usage, "90d").points;
  const max = Math.max(...pts.map((p) => p.claude + p.codex), 1);
  const updated = localNowHour(usage).slice(0, 10);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#f6f4ef", color: "#1b1a17", padding: 64, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div style={{ width: 40, height: 40, borderRadius: 11, background: "#1b1a17", display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 4, paddingBottom: 9 }}>
              {[9, 13, 17, 21].map((h, i) => (
                <div key={i} style={{ width: 4, height: h, borderRadius: 2, background: i === 3 ? "#c4623a" : "#f6f4ef", opacity: i === 3 ? 1 : 0.55 + i * 0.2 }} />
              ))}
            </div>
            <div style={{ fontSize: 32 }}>{site.title}</div>
          </div>
          <div style={{ fontSize: 22, color: "#57534b" }}>{site.handle}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 20, letterSpacing: 3, color: "#6f6a61", textTransform: "uppercase" }}>Tokens processed · all time</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 20, marginTop: 10 }}>
            <div style={{ fontSize: 160, fontWeight: 700, letterSpacing: -7, lineHeight: 1 }}>{big.value}</div>
            <div style={{ fontSize: 64, color: "#57534b", fontStyle: "italic" }}>{big.unit}</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 70, marginBottom: 26 }}>
            {pts.map((p, i) => (
              <div key={i} style={{ flex: 1, height: Math.max(2, ((p.claude + p.codex) / max) * 70), background: p.codex > p.claude ? "#3e5c9a" : p.claude ? "#c4623a" : "#ebe7de", borderRadius: "3px 3px 0 0" }} />
            ))}
          </div>
          <div style={{ display: "flex", borderTop: "1px solid #d4cfc3", paddingTop: 22, gap: 64, fontSize: 26 }}>
            {[
              ["API-equivalent", fmtUSD(t.cost, 0)],
              ["Output", fmtTokens(t.output)],
              ["Active days", String(days)],
              ["Top model", top ? prettyModel(top.model) : "—"],
              ["Updated", updated],
            ].map(([k, v]) => (
              <div key={k} style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ fontSize: 16, color: "#6f6a61" }}>{k}</div>
                <div style={{ marginTop: 4 }}>{v}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
