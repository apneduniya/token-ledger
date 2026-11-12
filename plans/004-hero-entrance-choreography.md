# 004 — Choreograph the hero entrance; give reduced motion a fade instead of nothing

- **Status**: TODO
- **Commit**: 2f5149e
- **Severity**: LOW
- **Category**: Cohesion & tokens / Accessibility
- **Estimated scope**: 2 files, ~25 lines

## Problem

```css
/* src/app/globals.css:89-96 — current */
@keyframes rise { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.rise { animation: rise 0.5s cubic-bezier(0.2, 0.7, 0.2, 1) both; }
@media (prefers-reduced-motion: reduce) { .rise { animation: none; } }
```

The whole hero (`dashboard.tsx:245`) rises as one block: the 104px number, the sentence and the stat card all move identically, so nothing leads. The curve is hand-typed. Reduced motion gets no entrance at all rather than a gentler one.

It does *not* replay on range/source switches (the section is never remounted), so it stays a once-per-visit moment and keeps its place.

## Target (timeline)

| Element | Role | Starts | Duration | Motion |
| --- | --- | --- | --- | --- |
| Kicker + big number (`h1`) | Lead | 0ms | 600ms | fade + 10px rise |
| Sentence (`p`) | Support | 90ms | 500ms | fade + 6px rise |
| Stat grid | Support | 160ms | 500ms | fade + 6px rise |
| Masthead, controls, sections below | Static | — | — | — |

All on `var(--ease-out)`, `animation-fill-mode: both` so delayed items don't flash. Reduced motion: opacity only, no delay, 300ms.

```css
@keyframes enter { from { opacity: 0; transform: translateY(var(--enter-y, 6px)); } }
@keyframes fade-in { from { opacity: 0; } }
.enter { animation: enter var(--enter-dur, 500ms) var(--ease-out) var(--enter-delay, 0ms) both; }
@media (prefers-reduced-motion: reduce) {
  .enter { animation: fade-in 300ms var(--ease-out) both; }
}
```

## Steps

1. Replace `.rise` and its keyframes with the CSS above.
2. Remove `rise` from the hero `<section>`; wrap kicker + h1 in a div with `enter` and `style={{ "--enter-y": "10px", "--enter-dur": "var(--dur-enter)" }}`; add `enter` with `--enter-delay: 90ms` to the `p`; `enter` with `--enter-delay: 160ms` to the stat grid.

## Verification

- **Feel check**: hard-reload the page and record it. The number should land first and the sentence and card follow as one wave, not a queue; everything is clickable throughout. Switching range must not replay it.
