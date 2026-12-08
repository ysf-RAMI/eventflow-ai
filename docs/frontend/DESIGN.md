# Design system — EventFlow

> **Current system: V3 "Pure Light / Editorial White".** The Design System V2
> "Ink & Signal" (dark canvas) was **superseded 2026-12-08** — the full V3
> token spec is [`DESIGN_SYSTEM_V3.md`](DESIGN_SYSTEM_V3.md); V2 is retained
> as a historical record in [`redesign/DESIGN_SYSTEM_V2.md`](redesign/DESIGN_SYSTEM_V2.md).
> This document keeps the design position and component contracts; the colour,
> typography and motion sections below reflect V3 values.

Original identity. No competitor branding, imagery, copy or protected assets are used. The measured competitor values in `DISCOVERY.md` §7 informed *structure and scale*, not appearance.

## 1. Design position

**Editorial utility.** A live-event marketplace that reads like a well-set programme, and a transactional surface that behaves like a bank form.

Three surfaces, one system:

| Surface | Character | Why |
|---|---|---|
| **Public** (discovery, detail) | Editorial. Large display type, generous rhythm, portrait artwork, quiet meta lines. | Browsing is a reading act. DICE's 106px display against 16px body is the measured proof that scale contrast carries an event page. |
| **Transactional** (seats, review, result) | Calm and literal. Compact hierarchy, tabular numerals, no decoration near money or state. | The user is making a commitment. Nothing should compete with the seats, the total and the state. |
| **Admin** | Dense workspace. ~220px rail, compact 36px controls, table-first. | Linear's geometry, applied to events instead of issues. |

**What this is not:** no gradient blobs, no glowing borders, no bento dashboards, no giant slogans, no decorative animation, no emoji as interface icons, no fake KPIs. (V3 allows one glass treatment: translucent light sticky chrome via `--canvas-glass`.)

## 2. Colour

**One light theme (V3).** No dark mode: `:root { color-scheme: light; }`.
The V2 token API (custom-property names) is preserved; the values are the V3
light set. Full token spec: [`DESIGN_SYSTEM_V3.md`](DESIGN_SYSTEM_V3.md).

| Token | Value | Usage |
|---|---|---|
| `canvas` | `#F7F8FA` | Public page background |
| `surface` | `#FFFFFF` | Forms, panels, cards |
| `surface-2` / `surface-3` | `#F1F3F5` / `#E9EDF1` | Raised fills, inputs / hover-active fills |
| `ink` | `#171A21` | Headings, primary text |
| `ink-dim` / `ink-faint` | `#596273` / `#68727E` | Secondary text / hints, placeholders (both AA) |
| `border` / `border-strong` | `#E3E6EB` / `#C9CFD8` | Dividers, input borders, emphasis borders |
| `signal` | `#D9FF3D` | Lime accent: selection, highlights, lime backgrounds — always with dark `signal-ink #171A05` text on it |
| `signal-text` | `#5A7000` (olive) | Lime-family **text/lines on light surfaces** (AA incl. surface-3) |
| `signal-edge` | `#A8C400` | Readable lime-derived borders |
| Primary action | `#1C2026` charcoal (+ hover `#2C323B`) | Primary buttons, white text (16.36:1). Lime is **not** the primary-action colour in V3 |
| `focus` | `#171A21` | Focus ring, 2px, 2px offset |
| `success` / `warning` / `danger` / `info` | `#1B7F4B` / `#935F00` / `#BB3A3A` / `#1F5FBF` (+ `-dim` tints `#E3F3EA` / `#FBF1DD` / `#FBEAEA` / `#E8F0FC`) | Semantic states; AA on white for text use |
| `seat-available` | `#FFFFFF` + border `#C9CFD8` | Available seat |
| `seat-selected` | lime `#D9FF3D`, border `#7E9C00`, glyph text `signal-ink` | Selected |
| `seat-held` | `#FBF1DD` + border `#B98A2F` + hatch stripe `#E3C98F` | Held |
| `seat-sold` | `#EEF0F3` + border `#DFE3E8` | Sold, strikethrough |

**Contrast is checked, not assumed.** Computed pairs (WCAG 2.2 AA thresholds)
are in [`COLOR_CONTRAST_REPORT.md`](COLOR_CONTRAST_REPORT.md): ink on canvas
16.38:1, white on charcoal 16.36:1, signal-ink on signal 15.44:1,
signal-text on surface 5.60:1, ink-faint ≥4.6:1 on canvas and surface.
axe-core reported **0 violations** across home/explore/event-detail/
assistant/not-found at desktop + mobile (2026-12-08). Seat states never rely
on colour alone: held hatches, sold strikes through, selection glows, and
each seat carries an accessible label.

## 3. Typography

Self-hosted variable fonts only (SIL OFL `woff2` from `/fonts/`,
`font-display: swap`). No network font dependency at runtime.

| Role | Family | Size / line-height | Weight | Tracking |
|---|---|---|---|---|
| Display (public hero) | Fraunces | 64px / 1.02 desktop · 40px / 1.02 mobile | 500 | -0.025em |
| Page title (h1) | Fraunces | 34px / 1.18 · 27px mobile | 500 | -0.015em |
| Section heading (h2) | Fraunces | 22px / 1.18 | 500 | -0.015em |
| Card title | Fraunces | 19px / 1.24 | 500 | -0.012em |
| Body | Inter | 16px / 1.55 | 400 | 0 |
| Body strong | Inter | 16px | 550–600 | 0 |
| Secondary | Inter | 14px / 1.45 | 400 | 0 |
| Small / aux | Inter | 12.5px | 400–600 | 0–0.01em |
| Eyebrow / labels | JetBrains Mono | 12.5px | 600 | +0.14em, uppercase |
| Numeric (price, refs, badges) | JetBrains Mono | inherits | 500–600 | 0, `tabular-nums` |

Fallback stacks: `Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`, `Fraunces, Georgia, "Times New Roman", serif`, `'JetBrains Mono', ui-monospace, Consolas, monospace`.

Tabular numerals are mandatory anywhere a number changes or is compared: prices, totals, countdowns, seat counts, table columns.

## 4. Space, grid, radius

**Scale:** 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96 (`--space-1…24`).

**Grid:** 12 columns desktop, 24px gutters (16px mobile). Max public content 1200px. Reading column 720px. Admin main column fluid with a 240px rail. Assistant column 760px.

**Breakpoints:** mobile ≤767, tablet 768, desktop 1024, wide 1440. Test 320–1920 — no horizontal page overflow (see [`RESPONSIVE_GUIDELINES.md`](RESPONSIVE_GUIDELINES.md)).

**Radius:** 6px controls · 10px buttons/inputs · 16px panels/artwork · 24px hero. Nothing above 24px. A ticketing surface should read as printed matter, not as a chat app.

**Borders before shadows.** 1px `border` on every panel. Shadows are light and tight: `--shadow-1` (`0 1px 2px/3px rgba(23,26,33,.05/.04)`) for cards, `--shadow-2` (`0 8px 28px rgba(23,26,33,.08)`) for lifts, `--shadow-overlay` (`0 16px 48px rgba(23,26,33,.14)`) for dialogs only. Sticky chrome uses translucent `--canvas-glass` `rgba(255,255,255,.86)` + blur.

**Touch targets:** 44px minimum on mobile and for any primary action. Compact desktop controls may be 36px with a 44px hit area via padding.

## 5. Seat states

The seat grid is the highest-risk surface. Rules:

- **Selection is local, not a hold.** The panel says so in words: *"Not reserved until confirmed by the system."* This is Ticketmaster's measured principle, adopted verbatim in intent.
- Four visual states, each with a glyph and a label, never colour alone.
- Every seat is a real `<button>` with an accessible name: `"Seat A4, section GENERAL, available, 450 units"`.
- Keyboard: roving tabindex across the grid, arrow keys move by row/column, `Space`/`Enter` toggles. A list view is offered as an alternative for assistive tech.
- Sort labels naturally: `A2` before `A10`. Parse `letter + number`; if parsing fails, fall back to the accessible list view rather than guessing a layout.
- The grid is a **row grid derived from labels**, labelled "Seat selection". It is not a venue map. No stage, no coordinates, no orientation is invented.

## 6. Component contracts

Each component states its inputs, its states and its focus behaviour.

| Component | Contract |
|---|---|
| `AppHeader` | Public nav: logo, Explore, My bookings (customer only), account menu. 44px targets. Mobile: compact header, single menu. |
| `EventCard` | One `<a>` wrapping the whole card. Inputs: event. Renders date, title, decorative artwork. No venue, price or availability unless verified. Focus ring on the anchor. |
| `EventArtwork` | Deterministic from event id: hash → one of 6 restrained pattern/colour pairs + date typography. Decorative only, `aria-hidden`. Fixed 4:3. Never implies a real venue or performer. |
| `SearchField` | Debounced 300ms, cancels stale requests. `aria-describedby` for helper text. |
| `DateRangeFilter` | Validates `dateFrom <= dateTo` before requesting. Shows a field error, not a silent empty result. |
| `SeatGrid` | Inputs: seats[], selectedIds, readonly. Emits toggle. Roving focus. List toggle for narrow widths and assistive tech. |
| `SeatLegend` | Four states with glyph + label. Text, not colour swatches alone. |
| `SelectionSummary` | Sticky panel. Labels, per-seat price, total, remove, clear, primary action. Shows the "not reserved" notice. Disables while submitting. |
| `MoneyFormatter` | Integer minor units → display string. Configurable unit label. Tabular numerals. Never assumes a currency symbol. |
| `HoldTimer` | Computes `expiresAt - now` on a 1s tick. Announces only at 60s and at expiry via `aria-live="polite"`. Never announces every second. |
| `StatusBadge` | Maps every `BookingStatus` and `EventStatus` to a label + tone. Unknown status → neutral read-only fallback, never a guess. |
| `EmptyState` | Icon, one sentence, one action. Never a dead end. |
| `ErrorState` | What failed, what it means, one retry. No stack traces. |
| `Skeleton` | Matches the real geometry of what it replaces. No spinners on lists. |
| `ConfirmDialog` | CDK dialog. Focus trapped, returns focus to the trigger, `Escape` cancels. Used for cancel and delete. |
| `AssistantComposer` | 2000-char limit with a live counter near the limit. `Enter` sends, `Shift+Enter` newline. Disabled with an honest reason when AI is off. |

## 7. Motion

Tokens: fast 120ms, base 220ms, slow 360ms; `--ease-out`
(`cubic-bezier(0.2,0,0,1)`) default, `--ease-spring`
(`cubic-bezier(0.34,1.4,0.64,1)`) for seat selection feedback. Applied to:
focus ring, hover lifts, panel open, colour/border transitions, skeleton
shimmer (loading only). Nothing else. `@media (prefers-reduced-motion:
reduce)` sets all durations to `0.01ms` globally. See
[`MOTION_GUIDELINES.md`](MOTION_GUIDELINES.md).

No entrance animations on content. No animation conveys state exclusively.

## 8. Accessibility commitments

- WCAG 2.2 AA target, verified by contrast maths in §2 and by keyboard walkthrough in QA.
- Visible focus on every interactive element, 2px `focus` ring with 2px offset. Never `outline: none` without a replacement.
- Route changes move focus to the `<h1>` and update `document.title`.
- `aria-live` used sparingly: timer milestones, async result, error banners. Not on every keystroke.
- Seat state conveyed by glyph + text + `aria-pressed`, not colour.
- No content clipped or obscured by sticky bars at 320px.
- Form errors tied to fields with `aria-describedby` and `aria-invalid`.

## 9. Artwork strategy

There is no image field in the event model. Rather than ship broken placeholders or invented photography:

- Artwork is generated from the event id: a stable hash selects one of six pattern/colour pairs from a restrained palette, overlaid with the event date set in display type.
- Aspect ratio fixed at 4:3 so layout never shifts.
- Marked `aria-hidden` and decorative. It never depicts a venue, artist or photograph.
- The card's accessible name comes from the real title and date, never from the artwork.

This is honest: it is typographic poster art derived from real data, not a fake photograph of an event that has no image.

## 10. Rejected patterns

Explicitly not used, with reasons:

| Pattern | Why rejected |
|---|---|
| Luma's 100px pill CTA | Reads as a consumer app, not a ticketing surface. Kept the flat-card discipline instead. |
| DICE's 106px display | Too large for 200-character titles and admin density. Scaled to 48px. |
| Dark hero (Luma/DICE) | Light canvas is core; dark needs full state-colour validation first. |
| Gradient / glass / glow | Decoration competing with transactional clarity. |
| Fake venue maps | No coordinates exist in the data. A row grid is honest; a map would be invented. |
| Fake KPIs on admin | No revenue or attendance API. Counts are computed from real results or omitted. |
| Emoji as icons | Inconsistent across platforms, poor screen-reader output. |
| Streaming/typing animation in chat | The endpoint is stateless and non-streaming. Faking it would misrepresent the system. |
