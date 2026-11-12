# 002 — Give the share dialog an enter/exit and stop its preview jumping on open

- **Status**: DONE
- **Commit**: 2f5149e
- **Severity**: MEDIUM
- **Category**: Missed opportunities / Physicality
- **Estimated scope**: 2 files, ~40 lines

## Problem

The dialog teleports in and out. The overlay carries a dead class (`data-[state=open]:animate-in` comes from `tailwindcss-animate`, which isn't installed), and the content has no motion:

```tsx
/* src/components/share.tsx:126-127 — current */
<Dialog.Overlay className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] data-[state=open]:animate-in" />
<Dialog.Content className="fixed left-1/2 top-1/2 z-50 ... shadow-2xl focus:outline-none sm:p-6">
```

The preview scale starts at `0.5` and is corrected one `requestAnimationFrame` later, so the frame's height jumps on the first painted frame:

```tsx
/* src/components/share.tsx:94-104 — current */
const [scale, setScale] = useState(0.5);
useEffect(() => { if (!open) return; const fit = () => frame.current && setScale(frame.current.clientWidth / 1200); const id = requestAnimationFrame(fit); ... }, [open]);
```

## Target

Modal recipe (stays centered, it is not trigger-anchored). Radix `Presence` waits for CSS *animations* (not transitions) on `data-state="closed"`, so use keyframes:

```css
@keyframes overlay-in { from { opacity: 0; } }
@keyframes overlay-out { to { opacity: 0; } }
@keyframes modal-in { from { opacity: 0; transform: scale(0.96); } }
@keyframes modal-out { to { opacity: 0; transform: scale(0.96); } }
.dialog-overlay[data-state="open"] { animation: overlay-in var(--dur-modal) var(--ease-out); }
.dialog-overlay[data-state="closed"] { animation: overlay-out var(--dur-exit) var(--ease-out); }
.dialog-content[data-state="open"] { animation: modal-in var(--dur-modal) var(--ease-out); }
.dialog-content[data-state="closed"] { animation: modal-out var(--dur-exit) var(--ease-out); }
@media (prefers-reduced-motion: reduce) {
  .dialog-content[data-state="open"] { animation-name: overlay-in; }
  .dialog-content[data-state="closed"] { animation-name: overlay-out; }
}
```

The content's centering uses Tailwind's `translate` property (v4), which composes with `transform: scale()`, so the keyframes don't need to repeat the translate.

Fit: measure in a callback ref (runs in the commit, before paint) with a `ResizeObserver`, so the first painted frame already has the right scale.

## Steps

1. Add the CSS above to `src/app/globals.css` (depends on tokens from plan 001).
2. Overlay className: replace `data-[state=open]:animate-in` with `dialog-overlay`. Content: add `dialog-content`.
3. Replace the `useEffect`/`frame` ref with a `useCallback` ref that calls `fit()` immediately and observes resizes; return the observer's disconnect as the ref cleanup (React 19).

## Boundaries

- Don't change the card markup or html-to-image export. Keyframes are acceptable here: a modal is not rapidly re-triggered.

## Verification

- **Mechanical**: typecheck, lint, build pass.
- **Feel check**: open Share: overlay and panel arrive together in ~250ms, panel grows from 96% at the center; close (Esc, ×, overlay click) is quicker (~150ms). At 10% playback there is no frame where the preview is the wrong height. Reduced motion: fade only.
- **Done when**: no `animate-in` class remains; the preview never resizes after open.
