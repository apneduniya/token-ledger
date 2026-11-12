# Token Ledger

A shareable, report-style page for your Claude Code and Codex token usage: volume over time, a year of consistency, models, where the cost goes, working rhythm and records, plus a 1200 × 630 share card and Open Graph image.

## How it works

```
~/.claude/projects/**/*.jsonl ─┐
~/.codex/sessions/**/*.jsonl ──┴─ collector/collect.py ─► raw/<machine>.json   (hourly totals per model)
                                                         │
raw/*.json + LiteLLM prices ──── collector/merge.py ─────► src/data/usage.json ─► Next.js static page ─► Vercel
```

- **collect.py** (stdlib Python, runs on any machine) reads local session logs and keeps only hourly token counts per provider and model, plus hashed session ids for distinct counts. Prompts, code, paths and project names never leave the machine.
  - Claude Code: one record per assistant message, de-duplicated by message and request id.
  - Codex: `last_token_usage` from each `token_count` event, with the model taken from `turn_context`.
- **merge.py** unions machines, prices every row with LiteLLM rates (input, cache read, 5 min / 1 h cache writes, output) and precomputes session windows.
- The site is fully static. All filtering (24H to all time, Claude Code / Codex) runs in the browser, and the URL keeps the view (`?range=7d&source=claude`).

Costs are API-equivalent estimates. Subscription plans bill differently.

## Use

```bash
pnpm install
scripts/refresh.sh --no-deploy   # collect here + on `mac` over SSH if reachable, then merge
pnpm dev
scripts/refresh.sh               # same, then `vercel deploy --prod`
```

Live at https://tokens.thatsmeadarsh.com.

Environment (optional): `NEXT_PUBLIC_OWNER`, `NEXT_PUBLIC_HANDLE`, `NEXT_PUBLIC_SITE_URL`, `MAC_HOST` (SSH host for the second machine), `RATES` (path to a LiteLLM price file).

## Stack

Next.js 15, Tailwind 4, Recharts, Radix, Remix Icon, Geist and Instrument Serif, `html-to-image` for the share card, `next/og` for link previews.
