# 005 — Remove the dead outline transition on the 168 rhythm cells

- **Status**: TODO
- **Commit**: 2f5149e
- **Severity**: LOW
- **Category**: Purpose & frequency / Performance (remove-animations)
- **Estimated scope**: 1 file, 1 line

## Problem

```tsx
/* src/components/heatmaps.tsx:132 — current */
className="aspect-square rounded-[3px] transition-[outline] outline-offset-0"
```

The outline switches between `none` and `1.5px solid`, which is a discrete change, so the transition never animates anything; it only registers a transition on 168 elements swept by the cursor. Hover highlights on a heatmap people sweep across should be instant anyway (tens of hits per visit, functional data).

## Target

`className="aspect-square rounded-[3px]"`. Hover outline stays, instant.

## Verification

- Typecheck, lint, build. Sweep the cursor over the grid: highlight follows instantly, unchanged look.
