# Interaction Guidelines — F08

## Motion
- Durations: `--motion-fast` 120ms (hover/press), `--motion-base` 220ms
  (panels, menus), `--motion-slow` 360ms (page-level reveals, sparingly).
- Easing: `--ease-out` default; `--ease-spring` only for seat select pops.
- `prefers-reduced-motion`: all animation/transition → ~0ms globally;
  scroll behavior set to auto.
- No parallax, no animated gradients, no decorative loops except the
  assistant pending dots and skeleton shimmer (both subtle, both disabled
  under reduced motion).

## Feedback
- Buttons: `translateY(1px)` on `:active`, hover color/border shifts,
  disabled = 50% opacity + `not-allowed`.
- Cards/rows: border-color → `--line-strong`, `translateY(-1px)`, arrow
  nudges on hover.
- Seats: selected = signal fill + spring pop; held/sold visually distinct
  and non-interactive.
- Focus: `:focus-visible` 2px `--signal` outline, 2px offset everywhere.
- Dialogs: native `<dialog>` — focus trap, Esc, backdrop blur.

## Keyboard & a11y
- Skip link first in DOM → `#main`.
- Seat grid: roving tabindex, arrow keys move between seats, Enter/Space
  toggles, `aria-pressed` + descriptive `aria-label` ("A3, General, 637.00").
- Account menu: `aria-haspopup="menu"`, `aria-expanded`, menuitems.
- Assistant: composer is a labelled textarea; pending state announced via
  `aria-live`; sources list has an aria-label summary; send button has
  aria-label.
- Tabs (booking filters): `role="tablist"/"tab"` + `aria-selected`.
- Touch targets ≥ 44px (`--touch-target`); compact controls ≥ 36px.
- All icon-only buttons carry `aria-label`; decorative SVGs `aria-hidden`.

## Forms
- Labels always visible (no placeholder-only), `aria-invalid` +
  `aria-describedby` wiring, inline `.error-text` with `role="alert"`,
  char counters on bounded fields.
