# Design System V3 — "Pure Light / Editorial White"

Status: **active** (implemented in `frontend/angular-app/src/styles.scss` and
`keycloak/themes/eventflow/login/resources/css/login.css`).
Supersedes Design System V2 "Ink & Signal" (dark canvas) — see
`redesign/DESIGN_SYSTEM_V2.md` (retained as historical record).
Machine-readable token file: `tokens.json` (v3.0.0). Source of truth for
values: `styles.scss`.

## 0. Theme rule

**No dark mode.** V3 is a single light theme. `:root { color-scheme: light; }`
in `styles.scss`, and `login.css` sets `color-scheme: light` on `:root` and on
native form controls (`input, select, textarea`). Dark values from V2 are gone
for good; native controls (date pickers etc.) render light everywhere.

The V2 **token API is preserved** — same custom-property names
(`--canvas`, `--surface`, `--ink`, `--signal`, …) with new light values — so
components migrate by value, not by rename.

## 1. Colour tokens

### Surfaces and lines

| Token | Value | Use |
|---|---|---|
| `--canvas` | `#F7F8FA` | Page background |
| `--surface` | `#FFFFFF` | Cards, panels, forms |
| `--surface-2` | `#F1F3F5` | Raised fills, inputs, hover offsets |
| `--surface-3` | `#E9EDF1` | Hover/active fills, seg-control active |
| `--line` | `#E3E6EB` | Default borders, dividers |
| `--line-strong` | `#C9CFD8` | Emphasis borders, input borders |

### Ink (text) ramp

| Token | Value | Use |
|---|---|---|
| `--ink` | `#171A21` | Headings, primary text (17.4:1 on surface, 16.4:1 on canvas) |
| `--ink-dim` | `#596273` | Meta, secondary text (6.1:1 on surface) |
| `--ink-faint` | `#68727E` | Hints, placeholders, disabled reads (4.89:1 on surface, 4.60:1 on canvas — **AA small text**) |

`--ink-faint` was deliberately re-tuned from a darker candidate to the
lightest grey that still clears 4.5:1 on both canvas and surface.

### Signal (lime accent)

| Token | Value | Use |
|---|---|---|
| `--signal` | `#D9FF3D` | Selection, highlights, lime backgrounds |
| `--signal-ink` | `#171A05` | Dark text placed **on** lime (15.4:1) |
| `--signal-dim` | `rgba(154,183,0,0.14)` | Lime-family tint fills |
| `--signal-edge` | `#A8C400` | Readable lime-derived border (badge-signal) |
| `--signal-text` | `#5A7000` (olive) | Lime-family **text/lines on light surfaces**, incl. surface-3 (5.60:1 on surface, 4.76:1 on surface-3 — AA) |
| `--signal-hover` | `#E6FF70` | Hover on lime surfaces only |
| `--canvas-glass` | `rgba(255,255,255,0.86)` | Translucent light glass for sticky chrome (header, tab bar, mobile CTA/booking bars), paired with `backdrop-filter: blur(14px)` |

Usage rules:

- `--signal` is **never small text on a light surface**. Lime carries
  backgrounds (`.btn-signal`, `.badge-signal`, selected seats, `::selection`,
  the home highlighter swipe) always paired with `--signal-ink` dark text.
- Any lime-family text on canvas/surface/surface-2/surface-3 uses
  `--signal-text` (olive), never raw lime.
- Lime-family borders use `--signal-edge` or `--signal-text`.
- Lime is not a page-level fill or decorative gradient.

### Primary action — charcoal, not lime

| Token | Value | Use |
|---|---|---|
| `--btn-primary bg` | `#1C2026` | Primary buttons (`.btn-primary`) |
| `--btn-primary hover` | `#2C323B` | Hover (white text kept; 12.9:1) |

White on `#1C2026` = **16.36:1**. The premium anchor of the light theme is the
charcoal button; lime is reserved for selection and brand moments.

### Semantic colours (AA for text on white; `-dim` variants are tints)

| Token | Value | Dim tint | Text on tint |
|---|---|---|---|
| `--success` | `#1B7F4B` | `#E3F3EA` | 4.37:1 |
| `--warning` | `#935F00` | `#FBF1DD` | 4.83:1 |
| `--danger` | `#BB3A3A` | `#FBEAEA` | 4.78:1 |
| `--info` | `#1F5FBF` | `#E8F0FC` | 5.31:1 |

Full pair table: the Color Contrast Report in the external QA evidence archive.

### Seat states

| Token | Value | Border | Text inside |
|---|---|---|---|
| `--seat-available` | `#FFFFFF` | `#C9CFD8` | `--ink` / `--ink-dim` |
| `--seat-selected` | `var(--signal)` `#D9FF3D` | `#7E9C00` | `--signal-ink` |
| `--seat-held` | `#FBF1DD` | `#B98A2F` | `--warning` label; hatch stripe `--seat-held-stripe: #E3C98F` |
| `--seat-sold` | `#EEF0F3` | `#DFE3E8` | `--ink-faint` + strikethrough |

States are never by colour alone: held seats hatch, sold seats strike through,
selection has a glow ring — plus the legend, glyphs in the accessible name,
and `aria-pressed`.

## 2. Typography

**Self-hosted variable fonts** (SIL OFL, `woff2`, `font-display: swap`,
served from `/fonts/`): Fraunces (display, 400–600), Inter (UI, 400–700),
JetBrains Mono (data, 400–600). No network font dependency at runtime.

| Role | Family | Size / line-height |
|---|---|---|
| Display (public hero) | Fraunces | 64px / 1.02 · 40px mobile, letter-spacing −0.025em |
| Page title (h1) | Fraunces | 34px / 1.18 · 27px mobile, −0.015em |
| Section heading (h2) | Fraunces | 22px / 1.18 |
| Card title | Fraunces | 19px / 1.24 |
| Body | Inter | 16px / 1.55 |
| Secondary | Inter | 14px / 1.45 |
| Small / aux | Inter | 12.5px |
| Eyebrow | JetBrains Mono | 12.5px, +0.14em, uppercase |
| Numeric / refs / badges | JetBrains Mono | `tabular-nums` |

Weights: 400 regular · 500 medium · 550 semibold · 600 bold.

## 3. Spacing, radius, elevation

- **Space scale** (`--space-1…24`): 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96 px.
- **Radius** (`--radius-*`): sm 6 · md 10 · lg 16 · xl 24 · pill 999.
- **Light shadows** (rgba of ink `#171A21` at low alpha):
  - `--shadow-1`: `0 1px 2px .05, 0 1px 3px .04` — cards, hovers
  - `--shadow-2`: `0 8px 28px .08` — lifted cards, poster hover
  - `--shadow-overlay`: `0 16px 48px .14` — dialogs, popovers
- Focus: `--focus: #171A21`, 2px outline, 2px offset (dark ring stays visible
  around dark charcoal controls because of the gap).
- Layout sizes: touch target 44px, compact control 36px, header 64px,
  content max 1200px, reading column 720px, admin rail 240px, assistant 760px.

## 4. Breakpoints

| Name | Width |
|---|---|
| mobile | ≤ 767px |
| tablet | 768px |
| desktop | 1024px |
| wide | 1440px+ |

Verified overflow-free 320–1920. See `RESPONSIVE_GUIDELINES.md`.

## 5. Motion

| Token | Value |
|---|---|
| `--motion-fast` | 120ms |
| `--motion-base` | 220ms |
| `--motion-slow` | 360ms |
| `--ease-out` | `cubic-bezier(0.2, 0, 0, 1)` |
| `--ease-spring` | `cubic-bezier(0.34, 1.4, 0.64, 1)` |

Global `prefers-reduced-motion: reduce` guard sets all
animation/transition durations to `0.01ms !important`. See
`MOTION_GUIDELINES.md`.

## 6. Keycloak login theme

`keycloak/themes/eventflow/login/resources/css/login.css` implements the same
V3 tokens as `--ef-*` custom properties (identical values), applied via the
class mapping in `theme.properties` (no FTL forks). Whole-viewport white,
`--ef-charcoal` primary button, PatternFly primitives restyled to match.
Two intentional deviations from the app tokens, kept within AA for their use:
`--ef-ink-faint: #737D8C` (4.17:1 on surface — helper/placeholder only) and
`--ef-signal-text: #667D00` (4.67:1 on surface — brand dot only).

## 7. Rules recap

1. One light theme; `color-scheme: light`; no dark mode.
2. Token names stable from V2; values all light. No dark hex literals outside
   artwork/scrim allowances (see the Dark-Residue Audit in the external QA evidence archive).
3. Lime = selection/highlight with dark ink on it; olive `--signal-text` for
   lime-family text; charcoal for primary actions.
4. Contrast is checked, not assumed — WCAG 2.2 AA thresholds; axe-core 0
   violations (see the Color Contrast Report in the external QA evidence archive).
5. State is never colour alone (seat states, badges carry text/glyphs).
6. Dark text-over-artwork chips/scrims are intentionally kept — they are
   theme-independent, sitting over artwork, never over the page canvas.
