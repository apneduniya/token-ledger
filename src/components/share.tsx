"use client";

import { useCallback, useRef, useState } from "react";
import { Dialog } from "radix-ui";
import { toPng } from "html-to-image";
import { RiCheckLine, RiCloseLine, RiDownload2Line, RiLink, RiShareForwardLine, RiTwitterXLine } from "@remixicon/react";
import { site } from "@/lib/site";
import { Mark } from "./mark";

export type ShareStats = {
  rangeLabel: string;
  tokens: { value: string; unit: string };
  cost: string;
  /** ["Sessions", n] for presets; ["Model calls", n] for custom ranges, which have no session count */
  calls: [string, string];
  topModel: string;
  cacheHit: string;
  streak: string;
  bars: { claude: number; codex: number }[];
  heat: number[]; // last 26 weeks, 0..4 levels, column-major
  since: string;
};

function Card({ s }: { s: ShareStats }) {
  const max = Math.max(...s.bars.map((b) => b.claude + b.codex), 1);
  return (
    <div className="relative flex h-[630px] w-[1200px] flex-col justify-between overflow-hidden bg-paper p-16 text-ink">
      <div className="grain pointer-events-none absolute inset-0 opacity-60" />
      <div className="relative flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Mark className="size-10" />
          <span className="font-serif text-[34px] leading-none">{site.title}</span>
        </div>
        <span className="text-[20px] text-ink-2">{site.handle}</span>
      </div>

      <div className="relative grid grid-cols-[1fr_auto] items-end gap-16">
        <div>
          <div className="mb-4 text-[18px] uppercase tracking-[0.14em] text-ink-3">Tokens processed · {s.rangeLabel}</div>
          <div className="flex items-baseline gap-4">
            <span className="text-[150px] font-semibold leading-[0.85] tracking-[-0.045em]">{s.tokens.value}</span>
            <span className="font-serif text-[64px] italic leading-none text-ink-2">{s.tokens.unit}</span>
          </div>
        </div>
        <div className="grid grid-cols-[repeat(26,10px)] grid-rows-[repeat(7,10px)] gap-[4px] [grid-auto-flow:column]">
          {s.heat.map((l, i) => (
            <span key={i} className="rounded-[2.5px]" style={{ background: `var(--heat-${l})` }} />
          ))}
        </div>
      </div>

      <div className="relative">
        <div className="mb-8 flex h-[72px] items-end gap-[3px]">
          {s.bars.map((b, i) => {
            const h = ((b.claude + b.codex) / max) * 72;
            return (
              <div key={i} className="flex flex-1 flex-col justify-end overflow-hidden rounded-t-[3px]" style={{ height: Math.max(h, 2) }}>
                <div style={{ height: `${(b.codex / (b.claude + b.codex || 1)) * 100}%`, background: "var(--codex)" }} />
                <div className="flex-1" style={{ background: b.claude + b.codex ? "var(--claude)" : "var(--heat-0)" }} />
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-5 border-t border-line-strong pt-6">
          {[
            ["API-equivalent", s.cost],
            s.calls,
            ["Cache hit rate", s.cacheHit],
            ["Top model", s.topModel],
            ["Streak", s.streak],
          ].map(([k, v]) => (
            <div key={k}>
              <div className="text-[15px] text-ink-3">{k}</div>
              <div className="mt-1 truncate pr-4 text-[28px] font-medium tracking-[-0.02em]">{v}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ShareButton({ stats }: { stats: ShareStats }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);

  // Measure during commit (before paint) so the preview never opens at the wrong size and jumps.
  const frame = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const fit = () => setScale(el.clientWidth / 1200);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const url = typeof window !== "undefined" ? window.location.href : site.url;

  async function download() {
    if (!cardRef.current) return;
    setBusy(true);
    try {
      const png = await toPng(cardRef.current, { pixelRatio: 2, cacheBust: true, width: 1200, height: 630, style: { transform: "none" } });
      const a = document.createElement("a");
      a.href = png;
      a.download = `token-ledger-${new Date().toISOString().slice(0, 10)}.png`;
      a.click();
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  const tweet = `https://x.com/intent/post?text=${encodeURIComponent(`${stats.tokens.value} ${stats.tokens.unit} tokens through Claude Code and Codex (${stats.rangeLabel.toLowerCase()}).`)}&url=${encodeURIComponent(url)}`;

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button type="button" className="press inline-flex h-9 items-center gap-2 rounded-full bg-ink px-4 text-[13px] font-medium text-paper hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
          <RiShareForwardLine className="size-4" aria-hidden />
          Share
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px]" />
        <Dialog.Content className="dialog-content fixed left-1/2 top-1/2 z-50 w-[min(860px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-line bg-card p-5 shadow-2xl focus:outline-none sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="font-serif text-[26px] leading-tight">Share your ledger</Dialog.Title>
              <Dialog.Description className="mt-1 text-[13px] text-ink-2">
                A 1200 × 630 card of {stats.rangeLabel === "All time" ? "all-time totals" : `the ${stats.rangeLabel.toLowerCase()}`}. Totals only, no project names.
              </Dialog.Description>
            </div>
            <Dialog.Close className="press rounded-full p-1.5 text-ink-3 hover:bg-sunken hover:text-ink" aria-label="Close">
              <RiCloseLine className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <div ref={frame} role="img" aria-label={`Share card preview: ${stats.tokens.value} ${stats.tokens.unit} tokens, ${stats.rangeLabel.toLowerCase()}`} className="relative w-full overflow-hidden rounded-xl border border-line" style={{ height: 630 * scale }}>
            <div aria-hidden style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: 1200 }}>
              <div ref={cardRef}>
                <Card s={stats} />
              </div>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" onClick={download} disabled={busy} className="press inline-flex h-9 items-center gap-2 rounded-full bg-ink px-4 text-[13px] font-medium text-paper disabled:opacity-60">
              <RiDownload2Line className="size-4" aria-hidden />
              {busy ? "Rendering…" : "Download PNG"}
            </button>
            <button type="button" onClick={copy} className="press inline-flex h-9 items-center gap-2 rounded-full border border-line-strong px-4 text-[13px] font-medium hover:bg-sunken">
              {copied ? <RiCheckLine className="size-4 text-good" aria-hidden /> : <RiLink className="size-4" aria-hidden />}
              {copied ? "Copied" : "Copy link"}
            </button>
            <span className="sr-only" role="status">{copied ? "Link copied" : ""}</span>
            <a href={tweet} target="_blank" rel="noreferrer" aria-label="Post on X (opens in a new tab)" className="press inline-flex h-9 items-center gap-2 rounded-full border border-line-strong px-4 text-[13px] font-medium hover:bg-sunken">
              <RiTwitterXLine className="size-4" aria-hidden />
              Post
            </a>
            <span className="ml-auto hidden text-[12px] text-ink-3 sm:inline">Tracking since {stats.since}</span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
