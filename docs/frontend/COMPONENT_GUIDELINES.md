# Component guidelines — shared components & layouts

Applies to the actual components in
`frontend/angular-app/src/app/shared/` and `…/app/layouts/`, styled against the
V3 token set (`styles.scss`). Component contracts (inputs/outputs/focus) are in
`DESIGN.md` §6; this file covers when to use what under V3.

## Buttons (`.btn` + variant)

| Variant | Background / text | Use for |
|---|---|---|
| `.btn-primary` | charcoal `#1C2026` / white (16.36:1) | The **one** primary action per view: Search, Choose seats, Reserve seats, Sign in |
| `.btn-secondary` | white surface / ink, `--line-strong` border | Secondary actions next to a primary (Cancel, Clear) |
| `.btn-ghost` | transparent / ink, `--line` border | Tertiary inline actions |
| `.btn-quiet` | transparent / ink, compact 36px | Low-emphasis row actions (e.g. "Clear selection") |
| `.btn-signal` | `--signal` / `--signal-ink` (15.4:1) | Brand moments only — **not** a general primary |
| `.btn-danger` | `--danger` / white | Destructive confirms (paired with `confirm-dialog` `danger()` input) |

Modifiers: `.btn-sm` (36px compact), `.btn-block` (full width).
Disabled = `opacity: .5` + `cursor: not-allowed`; disabled buttons must keep an
honest reason nearby (see SelectionSummary's sign-in/admin notes).

**Do / don't:** one `.btn-primary` per view; never lime `.btn-signal` for
primary actions; hover states stay within tokens (`#2C323B` for primary,
`#e4ff70`/`--signal-hover` only on lime surfaces).

## Surfaces

- `.panel` — white, 1px `--line`, radius-lg. Default container on canvas.
- `.panel-raised` — panel + `--shadow-1`. Use when the panel floats over
  content or must separate from other panels (SelectionSummary).

## Badges (`.badge badge-*`)

Mono, uppercase, 11px pill. Map tones through `app-status-badge` — never pick
ad-hoc colours: `success`/`warning`/`danger`/`info` on their `-dim` tints with
matching alpha borders; `neutral` (`surface-2` / `ink-dim`) for Draft,
Cancelled, Expired; `signal` (lime bg + `--signal-ink` + `--signal-edge`
border) only for brand/feature marks, not states.

## Banners (`.banner banner-*`)

`info` / `warning` / `danger` / `success` — dim tint background, alpha border,
ink body text. Use for page-level async results (artwork-dialog's
off-token V2 warn/error literals were migrated onto these tokens).

## Fields & search

- `.field` — label (550), 44px input, `--line-strong` border; focus = ink
  border + `0 0 0 3px rgba(23,26,33,.08)` ring; `.hint` uses `--ink-faint`
  (AA), `.error-text` uses `--danger`; `.field.invalid` marks the border.
- `.search-hero` — hero-grade search: white pill-card, radius-lg,
  `--shadow-1`, focus-within ink border + ring. Pair with `.btn-primary`.

## Seat surface (seat-grid / seat-legend / selection-summary)

- **States are never by colour alone**: available = white + grey border;
  selected = lime + `--signal-ink` text + glow ring; held = warning tint +
  45° hatch (`--seat-held-stripe`); sold = flat grey + strikethrough +
  `--ink-faint`. The legend always renders the same four swatches with text
  labels.
- Every seat is a real `<button>` with `aria-pressed` and an accessible name
  ("Seat A4, section GENERAL, available, 466.00"); roving tabindex with
  arrow/Home/End keys that step over unusable seats; single tab stop lands on
  a selectable seat, never a disabled one.
- Grid/list segmented control: phones (≤640px) open in **list** view by
  default so no seat needs sideways scrolling; grid scrolls horizontally with
  a visible hint.
- `selection-summary` — sticky `panel-raised` ticket: dashed dividers, tabular
  numerals, total in Fraunces, the honest "not reserved until confirmed"
  notice, Reserve as `.btn-primary` (disabled while empty/submitting/readonly,
  with sign-in/admin explanations when readonly).

## Event card & artwork

- `event-card` — the whole card is one link; accessible name from real title +
  date; hover = poster lift (`--shadow-2`) + slow artwork scale + title colour
  → `--signal-text`. The day chip is a dark glass chip **over artwork**
  (intentional, theme-independent).
- `event-artwork` — decorative poster: stored WebP per theme keyword, or the
  typographic fallback (theme tones, arcs, bloom). Fallback title colour comes
  from the theme tone (`tones().ink`), **never** from the global `--ink` — a
  light theme ink must not be painted onto a dark poster. Date stamp is a dark
  chip with white text. Never implies venue or performer; `aria-hidden`/role
  rules per variant.

## state-block

`loading` → geometry-matched skeletons (no spinners); `empty`/`error` →
title + one sentence + **exactly one** recovery action (`.btn-secondary`).
Error text is `--danger`; error blocks are `role="alert"`, loading is
`role="status"`.

## confirm-dialog

Native `<dialog>`: platform focus trap, Escape cancels, `aria-labelledby`/
`aria-describedby`. Confirm button is `.btn-primary`, or `.btn-danger` when
`danger()` is set. The dark `::backdrop` scrim is deliberate (V3-06 in the V3
design-decision log, kept in the external QA evidence archive).

## status-badge

Maps `BookingStatus`/`EventStatus` → label + tone. Unknown statuses render the
raw status string with the **neutral** tone — never a guessed label.

## Header / layouts

- `app-header` — desktop: wordmark (Fraunces, period in lime) + links +
  account menu; mobile (≤767px): compact glass bar (`--canvas-glass`) +
  bottom tab bar (Explore / Assistant / Bookings / Account), 44px targets.
  Active nav is ink + weight, not lime.
- `public-layout` reserves bottom padding for the fixed tab bar; `admin-layout`
  is a 240px rail + fluid main, same tokens.
- `error-page` — oversized `--ink-faint` numeral, `--line` divider, one
  action. Used by not-found/forbidden.

## Lime accent — do / don't

**Do**

- Selection: selected seats, `::selection` (lime bg + `--signal-ink`).
- Highlighter: ink text over a lime marker swipe in display headlines.
- Chips/badges: lime background + `--signal-ink` + `--signal-edge`.
- Lime-family text/lines on light surfaces: always `--signal-text` olive.
- Hover on lime surfaces: `--signal-hover` (#E6FF70) only.

**Don't**

- Lime as small text on canvas/surface/surface-2/surface-3 (use
  `--signal-text`).
- Lime primary buttons or lime page fills / decorative gradients.
- Lime hover literals on non-lime elements (use ink/surface tokens).
- Raw lime borders as the only state cue — pair with text or fill.
