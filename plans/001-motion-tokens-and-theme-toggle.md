# 001 — Add shared motion tokens; fix the theme-toggle icon swap and reveal curve

- **Status**: TODO
- **Commit**: 2f5149e
- **Severity**: HIGH
- **Category**: Physicality & origin / Easing & duration / Cohesion & tokens
- **Estimated scope**: 2 files, ~30 lines

## Problem

1. The sun/moon icon swap scales from nothing (`scale(0)`) with no opacity, on Tailwind's weak default curve:

```tsx
/* src/components/dashboard.tsx:84-85 — current */
<RiSunLine className="size-4 rotate-0 scale-100 transition-transform duration-300 motion-reduce:transition-none dark:-rotate-90 dark:scale-0" />
<RiMoonClearLine className="absolute size-4 rotate-90 scale-0 transition-transform duration-300 motion-reduce:transition-none dark:rotate-0 dark:scale-100" />
```

2. The circular View Transitions reveal uses the built-in `ease-in-out`, which starts slow right after the click (the moment the user is watching) and is "too weak" by the bar:

```ts
/* src/components/dashboard.tsx:71 — current */
{ duration: 450, easing: "ease-in-out", pseudoElement: "::view-transition-new(root)" },
```

3. There are no shared easing/duration tokens; the one curve in the app is hand-typed (`globals.css` `.rise`: `cubic-bezier(0.2, 0.7, 0.2, 1)`).

## Target

Tokens in `src/app/globals.css`. Override Tailwind's own `--ease-out` / `--ease-in-out` in `@theme` so the `ease-out` / `ease-in-out` utilities use the strong curves, and add duration tokens on `:root`:

```css
@theme {
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
}
:root {
  --dur-press: 160ms;   /* button press feedback */
  --dur-swap: 200ms;    /* small icon/state swaps */
  --dur-modal: 250ms;   /* dialog enter */
  --dur-exit: 150ms;    /* dialog exit, faster than enter */
  --dur-reveal: 450ms;  /* theme circle reveal (deliberate, kept) */
  --dur-enter: 600ms;   /* one-shot hero entrance */
}
```

Icon swap: opacity + `scale(0.5)` + rotate, `var(--dur-swap)` on `--ease-out`; reduced motion keeps the opacity crossfade only.
Reveal: `easing: var(--ease-out)`, `duration: var(--dur-reveal)` read from CSS at click time (fallbacks 450 / the same cubic-bezier).

## Repo conventions to follow

- Tailwind 4, tokens in `src/app/globals.css`. `@theme inline` already maps colors; add a plain `@theme` block for easings so they are emitted as `:root` variables.
- Tailwind v4 arbitrary var syntax: `duration-(--dur-swap)`.

## Steps

1. Add the token blocks above to `src/app/globals.css`.
2. Replace the two icon classNames with:
   - sun: `size-4 transition-[transform,opacity] duration-(--dur-swap) ease-out motion-reduce:transition-opacity rotate-0 scale-100 opacity-100 dark:-rotate-90 dark:scale-50 dark:opacity-0`
   - moon: `absolute size-4 transition-[transform,opacity] duration-(--dur-swap) ease-out motion-reduce:transition-opacity rotate-90 scale-50 opacity-0 dark:rotate-0 dark:scale-100 dark:opacity-100`
3. In `toggle()`, read `--ease-out` and `--dur-reveal` with `getComputedStyle(document.documentElement)` and pass them to `animate()`.

## Boundaries

- Keep the reveal itself (View Transitions, click-point origin, reduced-motion bypass). Don't touch the Reload button here.
- No new dependencies.

## Verification

- **Mechanical**: `pnpm -s exec tsc --noEmit`, `pnpm -s lint`, `pnpm -s build` all pass.
- **Feel check**: toggle the theme; the circle should start growing the instant you click and decelerate into the far corner. In DevTools Animations at 10%, the icons should cross-fade while rotating, never shrinking to a point. With reduced motion emulated, no circle; icons only cross-fade.
- **Done when**: no `scale-0` remains in `src/`, and no hand-typed cubic-bezier outside `globals.css`.
