# Motion and polish plans

Written from `improve-animations` (standard effort, non-interactive: top findings by leverage), `find-animation-opportunities` and `remove-animations`, at commit `2f5149e`. Personality: a calm editorial report opened occasionally and shared, so motion stays crisp and rare.

| # | Plan | Severity | Source skill | Status |
| --- | --- | --- | --- | --- |
| 001 | [Motion tokens, theme-toggle icon swap and reveal curve](001-motion-tokens-and-theme-toggle.md) | HIGH | improve-animations | DONE |
| 002 | [Share dialog enter/exit, no preview jump](002-share-dialog-motion.md) | MEDIUM | improve-animations + find-opportunities | DONE |
| 003 | [Press feedback on pressables](003-press-feedback.md) | MEDIUM | improve-animations | DONE |
| 004 | [Hero entrance choreography, reduced-motion fade](004-hero-entrance-choreography.md) | LOW | improve-animations + choreograph | DONE |
| 005 | [Remove dead outline transition on rhythm cells](005-remove-dead-rhythm-transition.md) | LOW | remove-animations | DONE |
| 006 | [Confirm a successful Reload](006-reload-success-state.md) | LOW | find-animation-opportunities | DONE |

**Order**: 001 first (adds the tokens everything else uses), then 002–006 in any order.

## Audit table (vetted)

| # | Severity | Category | Location | Finding | Fix |
| --- | --- | --- | --- | --- | --- |
| 1 | HIGH | Physicality | `dashboard.tsx:84-85` | Theme icons swap via `scale(0)`, no opacity | 001 |
| 2 | MEDIUM | Easing | `dashboard.tsx:71` | Reveal on built-in `ease-in-out`: slow start right after the click | 001 |
| 3 | MEDIUM | Missed / dead code | `share.tsx:126-127` | Dialog teleports; `animate-in` class is from an uninstalled plugin | 002 |
| 4 | MEDIUM | Jarring change | `share.tsx:94-104` | Preview scale corrected one frame after open, height jumps | 002 |
| 5 | MEDIUM | Feedback | header buttons, dialog actions, `segmented.tsx` | No `:active` press state anywhere | 003 |
| 6 | LOW | Cohesion | `globals.css:89-96` | Hand-typed curve, hero moves as one block, reduced motion gets nothing | 004 |
| 7 | LOW | Purpose | `heatmaps.tsx:132` | `transition-[outline]` on 168 cells animates a discrete property | 005 |

Already right, left alone: Recharts bars and tooltip have `isAnimationActive={false}`; hover colour transitions are short and Tailwind 4 gates `hover:` behind `(hover: hover)`; the Reload spinner is a genuine loading indicator; the hero entrance does not replay on range/source switches.

## find-animation-opportunities

Accepted: share dialog enter/exit (002, preventing a jarring change, occasional); Reload success confirmation (006, feedback, done by state not motion).

Rejected:
- **Range/source switching** (sliding pill or content crossfade): users click through ranges quickly to compare; instant colour change is the right feedback, and the data below shouldn't move. Fails frequency + function.
- **Numbers counting up after Reload or on range change**: functional data being read; incremental reloads change numbers slightly, so a tick reads as noise. Fails function.
- **Chart bars growing on filter change**: re-animating data on every switch is decoration. Already off; keep off.
- **Scroll reveals on the sections below the hero**: hold content back from people who scroll fast; fails purpose.
- **Copy-link icon morph**: tiny, already a clear state swap; motion adds nothing.

## remove-animations

- Removed: `transition-[outline]` on rhythm cells (005); the dead `animate-in` class (002); the old `.rise` keyframes are replaced by 004.
- Kept: theme reveal (deliberate, occasional, state indication); Reload spinner (loading indicator); hero entrance (once per visit, never replays); hover colour transitions (≤150ms, ease).

## After implementation

**emil-design-eng design pass** (conservative): one `:focus-visible` ring for every control (Theme, Reload, dialog Close/Download/Copy/Post had none); tabular figures on stat values so they don't jitter between ranges; `text-pretty` on the hero sentence and footer; a quiet "No activity in this range." over an empty volume chart. Left alone: borders over shadows (already the system), type scale, palette.

**mobile-native**: tap highlight off (`.press` gives feedback instead), `touch-action: manipulation` and no label selection on controls, `text-size-adjust`, `theme-color` follows a manual theme pick (it only knew the OS scheme), heatmaps respond to a tap and say "Tap" on coarse pointers, year heatmap scroller has `overscroll-x-contain`. Skipped: `viewport-fit=cover` + safe-area padding (no fixed edge UI; the letterbox already uses the paper colour), `100dvh` changes (`min-h-dvh` on a scrolling document is fine).

**break-ui** (report-only, reasoned from code; no browser here). Fixed in the components, no demo toggle shipped:

| Case | Broke | Fix |
| --- | --- | --- |
| One session / one call / one active day | "1 sessions", "1 model calls", "1 active days" | `plural()` helper |
| Zero rows (fresh clone) | Records showed "0 hours"; chart was a blank grid | Omit the note; empty-state line on the chart |
| ≥ 1 trillion tokens | "1500.00 billion" overflows the hero on phones and the share card | `T` / "trillion" in `fmtTokens` / `fmtTokensLong` |
| Cost ≥ $10k on a 320px phone | Stat value plus delta clipped by the grid's `overflow-hidden` | Value row wraps, size `clamp(20px, 6.6vw, 26px)` below `sm` |
| Cost ≥ $100k in Cost mode | Y-axis labels clip at 48px | Compact ticks (`$120K`) |
| Very long model id | Truncated with no way to read it; provider label could wrap | `title` with the raw id; provider label `shrink-0 nowrap` |
| Long top model on share card | Wraps and pushes the card layout | `truncate` |

Held up: empty ModelTable state, CostMix with zero cost, delta guards (`prev = 0` → no delta), heatmap levelling with all zeros, records "—" placeholders.

**review-animations** on the full diff: flagged the 90ms first stagger step (outside 30–80ms; now 80/140ms) and a real bug: the CSS minifier rewrites `450ms` as `.45s`, so `parseFloat` gave a 0.45ms reveal; the toggle now reads the unit. Verdict after fixes: approve. Durations over 300ms are the theme reveal (450ms, deliberate full-screen change) and the once-per-visit hero entrance (600ms lead).
