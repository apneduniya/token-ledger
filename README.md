# Token Ledger

A shareable, report-style page for your Claude Code and Codex token usage: volume over time, a year of consistency, models, where the cost goes, working rhythm and records, plus a 1200 × 630 share card and Open Graph image.

## How it works

```
~/.claude/projects/**/*.jsonl ─┐
~/.codex/sessions/**/*.jsonl ──┴─ collector/collect.py ─► raw/<machine>.json   (hourly totals per model)
                                                         │
raw/{vps,mac}.json + LiteLLM prices ──── collector/merge.py ─────► src/data/usage.json ─► Next.js static page ─► Vercel
```

- **collect.py** (stdlib Python, runs on any machine) reads local session logs and keeps only hourly token counts per provider and model, plus hashed session ids for distinct counts. Prompts, code, paths and project names never leave the machine.
  - Claude Code: one record per assistant message, de-duplicated by message and request id.
  - Codex: `last_token_usage` from each `token_count` event, with the model taken from `turn_context`.
- **History**: Claude Code deletes transcripts after 30 days, so `collect.py --cache raw/collect-state.json` keeps per-message counts from deleted logs. That state file (in `raw/`, covered by the nightly backup) is the long-term record; don't delete it. `collector/mac.sh` does the same for the Mac: it pulls the Mac's state into `raw/mac-collect-state.json` after each run and restores it if the Mac loses it.
- A user timer (`token-ledger.timer`, every 3 hours) runs `scripts/refresh.sh`, so the built-in snapshot and link previews stay recent.
- **merge.py** unions machines, prices every row with LiteLLM rates (input, cache read, 5 min / 1 h cache writes, output) and precomputes session windows.
- **Reload button**: the page calls `/api/usage` (a Vercel function), which calls `collector/serve.py` on the VPS with a bearer token kept in Vercel env. The service re-collects here and on the Mac (incremental, ~5 s), at most once a minute however many people click, and returns the same aggregated dataset. It takes no input, so visitors can trigger a recount but never change numbers. Runs as the user service `token-ledger-api` on `127.0.0.1:8330`; token in `~/.config/token-ledger/api.env`.
- On open the page swaps its built-in snapshot for live data, so it shows current numbers without pressing Reload.
- 24H is rolling: the collector keeps the last 49 hours in 10-minute buckets (`YYYY-MM-DDTHH:MM` keys; older data stays hourly), so the window starts at generatedAt − 24h floored to 10 minutes. Sessions use the same window.
- The site is otherwise static. All filtering (24H to all time, Claude Code / Codex) runs in the browser, and the URL keeps the view (`?range=7d&source=claude`).

Costs are API-equivalent estimates. Subscription plans bill differently.

## Use

```bash
pnpm install
scripts/refresh.sh --no-deploy   # collect here + on `mac` over SSH if reachable, then merge
pnpm dev
scripts/refresh.sh               # same, then `vercel deploy --prod`
```

Live at https://tokens.thatsmeadarsh.com.

Environment (optional): `NEXT_PUBLIC_OWNER`, `NEXT_PUBLIC_HANDLE`, `NEXT_PUBLIC_SITE_URL`, `MAC_HOST` (SSH host for the second machine), `RATES` (path to a LiteLLM price file). Live reload on Vercel: `LEDGER_API_URL`, `LEDGER_API_TOKEN`. Both live in Infisical (project `boogles-builds`, folder `/token-ledger`, `dev` and `prod`): `infisical run --path=/token-ledger -- pnpm start`.

## Stack

Next.js 15, Tailwind 4, Recharts, Radix, Remix Icon, Geist and Instrument Serif, `html-to-image` for the share card, `next/og` for link previews.
