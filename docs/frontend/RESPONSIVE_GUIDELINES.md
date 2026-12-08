# Responsive guidelines

Source of truth: breakpoints in `tokens.json` / `styles.scss` and the media
queries actually used across `src/app` (app-header, explore, event-detail,
seat-select, seat-grid). Verification: `RESPONSIVE_CHECK.md`.

## Breakpoints

| Name | Width | Behaviour |
|---|---|---|
| mobile | ≤ 767px | Bottom tab bar replaces desktop nav; compact glass header; single-column layouts; display type drops to mobile sizes (`--fs-display-mobile` 40px, `--fs-page-title-mobile` 27px); container padding 16px |
| tablet | 768px | Desktop header/nav appear (`min-width: 768px`); 2-column explore grid |
| desktop | 1024px | Full multi-column layouts; sticky side panels (event-detail `.side`, seat-select `.aside`, selection-summary at `top: 88px`); 1023px is the collapse point for seat-select's layout |
| wide | 1440px+ | Content capped at `--content-max` 1200px, centred |

Component-level steps inside these bands: explore grid 3 cols ≤1100px, 2 cols
≤767px, 1 col ≤420px; seat grid switches to compact 46px seats ≤640px; seat
legend tightens ≤420px.

## Key behaviours

- **Mobile tab bar** (`app-header .tabbar`, ≤767px): fixed bottom
  primary-nav (Explore / Assistant / Bookings / Account) on
  `--canvas-glass` + blur, 44px targets; `public-layout` reserves bottom
  padding for it. Desktop nav hides (`display: none`).
- **Sticky mobile CTA** (event-detail, ≤767px): fixed bar above the tab bar
  (`bottom: 60px + env(safe-area-inset-bottom)`) with `--canvas-glass`,
  event meta + "Choose seats" `.btn-primary`; page gains matching bottom
  padding so nothing is obscured.
- **Sticky mobile booking bar** (seat-select, ≤767px): same glass treatment;
  seat count/total + Reserve; page bottom padding compensates. On ≤1023px the
  selection summary goes static and reflows below the board.
- **Segmented controls wrap ≤480px** (explore, seat-grid `.seg`):
  `flex-wrap: wrap`, reduced padding, `min-height: 30px` — prevents
  horizontal overflow from `white-space: nowrap` filter chips.
- **Seat grid on phones**: list view by default (matchMedia ≤640px), so no
  seat requires sideways scrolling; the grid view scrolls horizontally with a
  visible hint.

## Verified widths

No horizontal page overflow at **320 / 360 / 390 / 430 / 768 / 1024 / 1280 /
1440 / 1920** on home, explore, event detail, assistant and not-found
(`RESPONSIVE_CHECK.md`, 2026-12-08). Screenshot evidence:
`frontend/screenshots/v3-responsiveness/` (320/390/768/1920 per page).

## The overflow rule

**No horizontal page overflow at any width ≥320px.** Wide content (seat grid,
filter rows) must scroll *within its own container* or wrap; page-level
`overflow-x` stays clean. Practical rules:

- Grids/flex rows that can exceed the viewport get an internal scroll
  container (`overflow-x: auto`) or a `flex-wrap` fallback (`.seg` ≤480px).
- Fixed bars (tab bar, CTA/booking bars) use `left: 0; right: 0`, never
  fixed-pixel widths, and respect `env(safe-area-inset-bottom)`.
- Text uses `min-width: 0` in flex children so long titles wrap instead of
  pushing the layout (`text-wrap: balance` on titles).
