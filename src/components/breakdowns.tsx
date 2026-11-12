"use client";

import type { ModelLine, Totals } from "@/lib/usage";
import { fmtPct, fmtTokens, fmtUSD, prettyModel } from "@/lib/usage";

export function ModelTable({ lines, total }: { lines: ModelLine[]; total: number }) {
  const top = lines.slice(0, 8);
  const rest = lines.slice(8);
  const max = top[0]?.totals.tokens ?? 1;
  const restTokens = rest.reduce((s, l) => s + l.totals.tokens, 0);
  const restCost = rest.reduce((s, l) => s + l.totals.cost, 0);
  // Two ids can prettify to the same name (a dated or suffixed variant); show the raw id for those so rows differ.
  const names = top.map((l) => prettyModel(l.model));
  const nameOf = (l: ModelLine, i: number) => (names.indexOf(names[i]) !== names.lastIndexOf(names[i]) ? l.model : names[i]);
  return (
    <div className="text-[13px]">
      <div className="grid grid-cols-[minmax(0,1fr)_72px_72px] gap-x-4 border-b border-line pb-2 text-[11px] uppercase tracking-[0.08em] text-ink-3 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_80px_80px]">
        <span>Model</span>
        <span className="hidden sm:block">Share</span>
        <span className="text-right">Tokens</span>
        <span className="text-right">Cost</span>
      </div>
      {top.map((l, i) => (
        <div key={l.provider + l.model} className="group grid grid-cols-[minmax(0,1fr)_72px_72px] items-center gap-x-4 border-b border-line py-2.5 last:border-0 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_80px_80px]">
          <span className="flex min-w-0 items-center gap-2.5">
            <span className="size-2 shrink-0 rounded-[3px]" style={{ background: `var(--${l.provider})` }} />
            <span translate="no" className="truncate font-medium text-ink" title={l.model}>{nameOf(l, i)}</span>
            <span className="hidden shrink-0 whitespace-nowrap text-ink-3 md:inline">{l.provider === "claude" ? "Claude Code" : "Codex"}</span>
          </span>
          <span className="hidden items-center gap-3 sm:flex">
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken">
              <span className="block h-full rounded-full" style={{ width: `${Math.max(1.5, (l.totals.tokens / max) * 100)}%`, background: `var(--${l.provider})` }} />
            </span>
            <span className="tnum w-12 text-right text-ink-3">{fmtPct(total ? l.totals.tokens / total : 0)}</span>
          </span>
          <span className="tnum text-right text-ink">{fmtTokens(l.totals.tokens)}</span>
          <span className="tnum text-right text-ink-2">{l.totals.unpricedRequests && !l.totals.cost ? "—" : fmtUSD(l.totals.cost)}</span>
        </div>
      ))}
      {rest.length > 0 && (
        <div className="grid grid-cols-[minmax(0,1fr)_72px_72px] items-center gap-x-4 py-2.5 text-ink-3 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_80px_80px]">
          <span>{rest.length} more</span>
          <span className="hidden sm:block" />
          <span className="tnum text-right">{fmtTokens(restTokens)}</span>
          <span className="tnum text-right">{fmtUSD(restCost)}</span>
        </div>
      )}
      {lines.length === 0 && <p className="py-8 text-center text-ink-3">No activity in this range.</p>}
    </div>
  );
}

export function CostMix({ t }: { t: Totals }) {
  if (!t.tokens) return <p className="py-8 text-center text-[13px] text-ink-3">No activity in this range.</p>;
  const items = [
    { label: "Cache reads", value: t.costCacheRead, tokens: t.cacheRead },
    { label: "Cache writes", value: t.costCacheWrite, tokens: t.cacheWrite },
    { label: "Output", value: t.costOutput, tokens: t.output },
    { label: "Fresh input", value: t.costInput, tokens: t.input },
  ].sort((a, b) => b.value - a.value);
  const max = Math.max(...items.map((i) => i.value), 0.0001);
  return (
    <div className="space-y-3.5">
      {items.map((i) => (
        <div key={i.label}>
          <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
            <span className="text-ink-2">{i.label}</span>
            <span>
              <span className="tnum font-medium text-ink">{fmtUSD(i.value)}</span>
              <span className="tnum ml-2 text-ink-3">{fmtPct(t.cost ? i.value / t.cost : 0, 0)}</span>
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-sunken">
            <div className="h-full rounded-full bg-ink-2" style={{ width: `${Math.max(1, (i.value / max) * 100)}%` }} />
          </div>
          <div className="tnum mt-1 text-[11px] text-ink-3">{fmtTokens(i.tokens)} tokens</div>
        </div>
      ))}
    </div>
  );
}
