# Token Ledger: how it runs

A shareable, report-style page for your Claude Code and Codex token usage: volume over time, a year of consistency, models, where the cost goes, working rhythm and records, plus a 1200 × 630 share card and Open Graph image.

Live at https://tokens.thatsmeadarsh.com.

## How it works

```
VPS  ~/.claude, ~/.codex ── collect.py ─┐
Mac  ~/.claude, ~/.codex ── collect.py ─┴─ serve.py (VPS, ~/apps/token-ledger) ── merge + price ──► GET /usage
       (over SSH, mac.sh)                                                                              │
                                     ledger-api.boogles.dev (Caddy, bearer token) ◄────────────────────┘
                                                        │
                    Vercel: page + link preview (server fetch, 1 min / 10 min cache), /api/usage (Reload)
```

- **collect.py** (stdlib Python, runs on any machine) reads local session logs and keeps only hourly token counts per provider and model (10-minute buckets for the last 49 hours), plus hashed session ids for distinct counts. Prompts, code, paths and project names never leave the machine.
  - Claude Code: one record per assistant message, de-duplicated by message and request id.
  - Codex: `last_token_usage` from each `token_count` event, with the model taken from `turn_context`.
- **merge.py** unions machines, prices every row with LiteLLM rates (input, cache read, 5 min / 1 h cache writes, output) and precomputes session windows.
- **serve.py** answers `GET /usage` (bearer token): it re-collects on the VPS and the Mac (incremental, usually 1 to 5 s), at most once a minute however many people ask, and returns the merged dataset. It takes no input, so callers can trigger a recount but never change numbers. An asleep Mac is skipped for 10 minutes and its last snapshot used.
- **History**: Claude Code deletes transcripts after 30 days, so the collector keeps per-message counts from deleted logs in `raw/collect-state.json`; `mac.sh` keeps a copy of the Mac's state in `raw/mac-collect-state.json` and restores it if the Mac loses it. These files are the long-term record. They live in `~/apps/token-ledger/raw` (nightly backup), never in git.
- **The site**: the page and the link-preview image fetch `/usage` on the server (cached 1 minute and 10 minutes), so they're current without redeploys; pushes to `main` deploy through Vercel's GitHub integration. In the browser the page then fetches `/api/usage` once for the latest numbers (digits roll when they change), and the Reload button does the same. Filtering (24H to all time, Claude Code / Codex) runs in the browser, and the URL keeps the view (`?range=7d&source=claude`). **Custom** opens a calendar for any period: whole days give `?from=2026-10-01&to=2026-10-15` (`to` inclusive), hours give `?from=2026-11-14T09:00&to=2026-11-14T18:00` (`to` exclusive). Deltas compare against the same-length stretch just before it. Session counts only exist for the presets (a session can span days, so daily counts don't add up), so a custom range shows model calls instead.
- **24H is rolling**: the window starts at generatedAt − 24h, floored to 10 minutes. Sessions use the same window.

Costs are API-equivalent estimates. Subscription plans bill differently.

## Runtime (VPS)

`scripts/install-runtime.sh` installs or updates it from a checkout: copies `collector/` to `~/apps/token-ledger`, pulls `LEDGER_API_TOKEN` / `LEDGER_API_URL` from Infisical into `~/apps/token-ledger/.env` (mode 600), and enables the user units in `deploy/`:

- `token-ledger-api.service`: serve.py on `127.0.0.1:8330`, public through Caddy as `ledger-api.boogles.dev` (site block in `~/apps/llm-gateway/caddy/Caddyfile`).
- `token-ledger-collect.timer`: hits `/usage` every 10 minutes, so history is captured and on-click refreshes stay quick; WhatsApp `notify` on failure.

The checkout itself isn't needed after installing.

## Develop

```bash
pnpm install
infisical run --path=/token-ledger -- pnpm dev   # LEDGER_API_URL / LEDGER_API_TOKEN from Infisical (boogles-builds, dev)
```

Secrets live in Infisical (project `boogles-builds`, folder `/token-ledger`, `dev` and `prod`) and in the Vercel project env. Optional: `NEXT_PUBLIC_OWNER`, `NEXT_PUBLIC_HANDLE`, `NEXT_PUBLIC_SITE_URL`; for serve.py `MAC_HOST`, `RATES` (LiteLLM price file; falls back to T3's copy, then a daily download), `MIN_AGE`, `MAC_BACKOFF`.

## Stack

Next.js 15, Tailwind 4, Recharts, Radix, Remix Icon, Number Flow, Geist and Instrument Serif, `html-to-image` for the share card, `next/og` for link previews.
