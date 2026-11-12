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

## Second design pass

At commit `dd9b3a1`. Same identity (paper and clay, Instrument Serif and Geist); no new colours, fonts or dependencies.

**apple-design** (conservative). The type system already does what the skill asks: negative tracking that grows with size (hero −0.04em, stat values −0.015em, serif titles −0.01em), positive tracking only on small uppercase kickers, tight leading on display text and relaxed leading on body. Depth is borders, not shadows, with a shadow only on true floating layers (tooltip, dialog). Changes: dropped the segmented control's 2%-opacity shadow, the one card-level shadow left in a border-only system; tabular figures on the Records values so they line up with the notes. Left alone: Geist and Instrument Serif have no optical-size axis, so `font-optical-sizing` would do nothing; the hero keeps proportional digits (tabular "1" opens a gap at 104px); the spacing rhythm (16px between cards, 20–24px card padding, 40–56px around the hero) already holds.

**web-design-guidelines** (Vercel Web Interface Guidelines, fetched fresh):

| Issue | Fix |
| --- | --- |
| `--ink-3` (labels, notes, axis ticks, footer) was 3.3:1 in light and 4.0:1 in dark, under AA for 11–13px text | Same hue, stepped toward `--ink-2`: `#6f6a61` (4.9:1) and `#8a857c` (4.8:1). The OG image matches |
| Radiogroups: every option was a tab stop and arrow keys did nothing | ARIA radio keyboard model: roving `tabIndex`, arrows / Home / End move and select |
| `h1` was the bare number ("3.80 billion") | The kicker moved inside the `h1`; it now reads "Tokens processed · Last 30 days 3.80 billion" with no visual change |
| Volume chart had no name and no keyboard path to its numbers | Recharts `accessibilityLayer` (arrow keys walk the tooltip) and a `title`; the focus ring covers `.recharts-surface` |
| Rhythm grid: 168 unlabeled divs | `role="img"` with a label; the hover readout stays a pointer extra (Records carries busiest weekday and hour) |
| Reload result and "Copied" only changed a label silently | `role="status"` live regions; "Fetching…" gets its ellipsis |
| Decorative icons in labelled buttons were exposed | `aria-hidden` on them; the share preview is one `role="img"` with a summary; "Post" says it opens a new tab |
| Model ids and the title could be machine-translated | `translate="no"` |
| No `prefers-contrast: more` | Quiet text steps up to `--ink-2`, hairlines darken |

Checked and fine: `prefers-reduced-motion` (already covered), `color-scheme` and `theme-color`, focus order (Reload → Theme → Share → Range → Source → Metric → chart), touch targets (36px header buttons, 32/24px segments: above the 24px AA minimum; the segment heights are a deliberate fixed choice). Rejected: a skip link (5 tab stops before the content); per-cell keyboard focus on the heatmaps (hundreds of stops for data that Records and the chart already expose).

**break-ui**, rendered for real this time. A temporary dev-only `/break?case=` route produced eight fixtures (empty, one hour, 1.36T tokens with $1.6M cost, 60–80 character model ids with 11 models, Codex only, Claude only, one model, three years). Each case was shot with headless Chromium at 390 and 1280 px in both themes, plus the share dialog. The route was deleted before committing and nothing toggles in production.

| # | Case | Broke | Fix |
| --- | --- | --- | --- |
| 1 | Billions/trillions | Axis ticks mixed precision: "6.50B, 13B, 19.5B" | `fmtTokens` drops trailing zeros ("6.5B") |
| 2 | Long dated model id | `claude-opus-5-5-2026…` and `claude-opus-5-5` both rendered "Opus 5.5": two identical rows | ModelTable shows the raw id when two rows prettify to the same name |
| 3 | Three-year span | Weekly ticks "13 Nov … 25 Nov" with no year, and duplicate labels on a category axis | Axis keyed by bucket key; ticks read "Nov 2024" past ~11 months; tooltips carry the year |
| 4 | Zero rows | Chart drew an invented 0–4 scale through the empty-state line | No grid or value ticks when empty |
| 5 | Zero rows | Where-the-cost-goes showed four $0.00 / 0% stub bars | Same empty line as Models |
| 6 | Zero rows | "0.0% of input read from cache" | "Nothing read yet" |
| 7 | Sessions lagging rows | "Across 0 sessions and 15 model calls" | Sessions clause omitted when 0 but calls exist |
| 8 | All time | Dialog copy "a card of the all time" | "a card of all-time totals" |

Held up: $1.6M and $5.5M stat values at 390px (the earlier clamp), "1.36 trillion" hero, long ids truncated with `title` and provider label kept, "3 more" row, Codex-only and Claude-only legends and share bars, single-hour 24H chart, empty share card ("—", "0 days"), year heatmap scrolled to today on phones. (Headless `--screenshot` misreports that scroll and the chart height; Playwright measurements confirmed both are correct.)

## Third motion pass (2026-11-12)

- **Number roll on live data** (`src/components/num.tsx`, Number Flow 0.6.2, pinned): hero number and the four stats roll only when live data replaces them (page open swaps the deploy snapshot for live numbers, and Reload). Range/source switches set `animated={false}`, so comparing ranges stays instant. Default trend (odometer: every changed digit rolls the way the number moved); `trend={0}` was tried and read as noise on bigger jumps. 600ms roll / 250ms fade on `--ease-out`. Number Flow's mask padding is cancelled with a negative margin and `line-height: inherit`, so the layout matches the old plain text (checked: hero and stat boxes within 2px of production).
- **Chart hover dim**: bars you aren't on drop to 40% over `--dur-hover` (120ms), pointer devices only (touch has no leave, a tap would leave the chart dimmed).
- **Reload icon**: refresh ↔ check cross-fade with scale, same recipe as the theme icons.
- Verified with Playwright at 10% playback (CDP `Animation.setPlaybackRate`), frames in /tmp/tl-pw on the VPS.
