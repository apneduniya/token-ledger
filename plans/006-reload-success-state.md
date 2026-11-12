# 006 — Confirm a successful Reload

- **Status**: TODO
- **Commit**: 2f5149e
- **Severity**: LOW
- **Category**: Missed opportunities (feedback) — from find-animation-opportunities
- **Estimated scope**: 1 file, ~10 lines

## Problem

`ReloadButton` (`src/components/dashboard.tsx:91-121`) has idle, loading and error states. On success it silently returns to idle; when the incremental collector returns the same numbers, nothing on screen confirms the fetch worked.

## Target

A fourth state `done`, shown for 1600ms after success: `RiCheckLine` in `text-good` and the label "Updated" (aria-label "Live data loaded"). The swap is instant (no motion). This is feedback by state, not animation: the spinner stopping is the motion.

## Verification

- Click Reload: spinner while fetching, then a check + "Updated" for ~1.6s, then back to "Reload". Error path unchanged.
