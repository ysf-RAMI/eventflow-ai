# EventFlow Design System V2 — "Ink & Signal"

> ⚠️ **SUPERSEDED 2026-12-08 by Design System V3 (Pure Light) — see [../DESIGN_SYSTEM_V3.md](../DESIGN_SYSTEM_V3.md). Retained as historical record.**

Status: implemented in `frontend/angular-app/src/styles.scss` + `src/index.html`. *(No longer true — styles.scss now implements V3.)*
Direction: synthesis of Direction A (editorial event discovery) and Direction B
(refined utility), per `DESIGN_DECISIONS.md`. Dark canvas, warm ink, a single
acid-lime signal color reserved for action and active states.

## Brand

- **Wordmark:** `EventFlow.` — Fraunces 600, trailing period in `--signal`.
- **Personality:** editorial, confident, a little nocturnal. Events are the
  heroes; chrome recedes.
- **AI identity:** "Ask EventFlow" — violet-free, uses the same signal accent;
  brand mark is a rounded square `EF` in `--signal`.

## Color tokens (dark only — single theme by design)

| Token | Value | Use |
|---|---|---|
| `--canvas` | `#131114` | page background |
| `--surface` | `#1b1a1e` | cards, panels |
| `--surface-2` | `#242329` | raised surfaces, inputs |
| `--surface-3` | `#2d2c33` | hover/active fills |
| `--line` / `--line-strong` | `#2e2d34` / `#3d3c45` | borders |
| `--ink` / `--ink-dim` / `--ink-faint` | `#f2efe7` / `#a9a49a` / `#6f6b62` | text hierarchy |
| `--signal` / `--signal-ink` / `--signal-dim` | `#d9ff3d` / `#171a05` / 14% alpha | primary action, active, focus |
| `--success` `--warning` `--danger` `--info` (+ `-dim`) | see styles.scss | semantic states |
| Seat states | `--seat-available/-held/-sold/-selected` | inventory grid |

Rules: `--signal` is never used for large fills or decorative gradients; it
marks the *one* primary action per view and active navigation.

## Typography

- Display/UI serif: **Fraunces** (`--font-display`) — headlines, event titles,
  numerals in summaries. Optical sizing on.
- UI sans: **Inter** (`--font-sans`) — body, controls.
- Mono: **JetBrains Mono** (`--font-mono`) — references, prices, dates-as-data,
  eyebrows, badges.

Scale (`--fs-*`): display 64/40 mobile · page-title 34/27 · section 22 ·
card-title 19 · body 16 · secondary 14 · small 12.5. Line-heights 1.02–1.55.

## Spacing / layout

4px base scale (`--space-1…24`). Containers: `--content-max` 1200px,
`--reading-column` 720px, `--admin-rail` 240px, `--assistant-width` 760px.
Header height `--header-height` 64px; mobile bottom tab bar separate.

## Radius / elevation / motion

Radius: sm 6 · md 10 · lg 16 · xl 24 · pill. Elevation: `--shadow-1/2/overlay`
(soft, dark-theme appropriate). Motion: fast 120ms, base 220ms, slow 360ms,
`--ease-out` default, `--ease-spring` for seat pops. Global
`prefers-reduced-motion` guard zeroes animation/transition durations.

## Components (shared/)

- `app-event-artwork` — generative SVG poster; variants `card|hero|thumb`;
  deterministic from eventId+title; 6 hue families matched by title keywords.
- `app-event-card` — artwork + title + date + availability hint; whole card is a link.
- `app-seat-grid` / `app-seat-legend` / `app-selection-summary` — inventory surface;
  grid/list segmented control, roving tabindex, aria-pressed seats.
- `app-status-badge`, `app-state-block` (loading/empty/error), `app-confirm-dialog`
  (native `<dialog>`), `app-header`/`app-footer`, `public-layout`, `admin-layout`.

See `COMPONENT_INVENTORY.md` for the full list with props.
