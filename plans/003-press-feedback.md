# 003 — Press feedback on every pressable control

- **Status**: DONE
- **Commit**: 2f5149e
- **Severity**: MEDIUM
- **Category**: Physicality & origin (feedback)
- **Estimated scope**: 4 files, ~25 lines

## Problem

No button has an `:active` state. Header buttons (`dashboard.tsx:81` Theme, `:109` Reload, `share.tsx:120` Share), dialog actions (`share.tsx:144-157`, close `:133`) and the segmented pills (`segmented.tsx:24-33`) respond only on release, through colour. On touch, with the tap highlight removed (plan 007), there would be no press feedback at all.

## Target

```css
@layer components {
  .press {
    transition-property: transform, color, background-color, border-color, opacity;
    transition-duration: var(--dur-press), 150ms, 150ms, 150ms, 150ms;
    transition-timing-function: var(--ease-out), ease, ease, ease, ease;
  }
  .press:active:not(:disabled) { transform: scale(0.97); }
}
```

Apply `press` to those elements and drop their `transition-colors` / `transition-opacity` utilities (those would override the transition list). Keep press scale under reduced motion: it is 3%, feedback rather than travel.

## Verification

- **Mechanical**: typecheck, lint, build pass.
- **Feel check**: pressing any control compresses it slightly on pointer-down and springs back on release in ~160ms; a disabled Reload (while fetching) doesn't compress. Colour hovers still ease.
