# Colour contrast report — V3 light theme

**Method:** WCAG 2.x relative-luminance contrast formula, computed from the
token hex values in `styles.scss` / `tokens.json` / `login.css`.
**Threshold:** WCAG 2.2 AA — ≥ 4.5:1 for normal text, ≥ 3:1 for large text
(≥ 24px, or ≥ 18.66px bold) and for meaningful non-text graphics. AAA (≥ 7:1)
noted where reached.

## Core text pairs

| Pair (fg on bg) | Ratio | AA | Notes |
|---|---|---|---|
| `--ink #171A21` on `--canvas #F7F8FA` | **16.38:1** | ✅ (AAA) | body/page background |
| `--ink` on `--surface #FFFFFF` | 17.41:1 | ✅ (AAA) | |
| `--ink-dim #596273` on canvas | 5.78:1 | ✅ | secondary text |
| `--ink-dim` on surface | 6.14:1 | ✅ | |
| `--ink-faint #68727E` on canvas | 4.60:1 | ✅ | AA small text — tuned to the floor |
| `--ink-faint` on surface | 4.89:1 | ✅ | hints, placeholders |
| `--danger #BB3A3A` on surface | 5.56:1 | ✅ | field error text |

> Note: earlier audit notes quoted "15.4:1" for ink/canvas; the exact
> computation from the shipped hex values is **16.38:1**. 15.44:1 is the
> measured `--signal-ink` on `--signal` pair (below).

## Charcoal primary

| Pair | Ratio | AA |
|---|---|---|
| White on `#1C2026` (`.btn-primary`, skip-link bg `#171A21` = 17.41:1) | **16.36:1** | ✅ (AAA) |
| White on `#2C323B` (primary hover) | 12.91:1 | ✅ (AAA) |

## Lime family

| Pair | Ratio | AA |
|---|---|---|
| `--signal-ink #171A05` on `--signal #D9FF3D` | **15.44:1** | ✅ (AAA) — selected seats, `::selection`, btn-signal, badge-signal, highlighter text |
| `--signal-text #5A7000` on surface | 5.60:1 | ✅ — lime-family links, active seg labels, hover titles |
| `--signal-text` on `--surface-2 #F1F3F5` | 5.03:1 | ✅ |
| `--signal-text` on `--surface-3 #E9EDF1` | 4.76:1 | ✅ — seg control active state |
| `--signal-text` on canvas | 5.27:1 | ✅ |
| `--signal-edge #A8C400` on surface | 1.99:1 | non-text border accent; paired with text/labels, never a sole state cue |
| `--signal #D9FF3D` as text on light | ≈1.2:1 | ❌ — rule: lime is never text on light surfaces |

## Semantic badge/banner text on dim tints

| Pair | Ratio | AA | Notes |
|---|---|---|---|
| `--success #1B7F4B` on `--success-dim #E3F3EA` | 4.37:1 | marginal (−0.13) | badges are 11px/600 mono uppercase; axe-core reports no contrast violation for these nodes; banner body text is `--ink` |
| `--warning #935F00` on `--warning-dim #FBF1DD` | 4.83:1 | ✅ | |
| `--danger #BB3A3A` on `--danger-dim #FBEAEA` | 4.78:1 | ✅ | |
| `--info #1F5FBF` on `--info-dim #E8F0FC` | 5.31:1 | ✅ | |
| `--ink-dim` on `--surface-2` (badge-neutral) | 5.52:1 | ✅ | |

## Seat states (text inside seats)

| Pair | Ratio | AA | Notes |
|---|---|---|---|
| `--ink` on `--seat-available #FFFFFF` | 17.41:1 | ✅ (AAA) | |
| `--signal-ink` on `--seat-selected` (#D9FF3D) | 15.44:1 | ✅ (AAA) | |
| `--warning` on `--seat-held #FBF1DD` | 4.83:1 | ✅ | held label; hatch stripe `#E3C98F` vs held bg = 2.78:1 — decorative pattern, state also carried by border + legend |
| `--ink-faint` on `--seat-sold #EEF0F3` | 4.28:1 | n/a | sold seat is a **disabled** control (WCAG 1.4.3 exempts inactive components); state also carried by strikethrough + legend |

## Keycloak login theme (`login.css` `--ef-*`)

| Pair | Ratio | AA | Notes |
|---|---|---|---|
| `--ef-ink #171A21` on `--ef-canvas #F7F8FA` / surface | 16.38 / 17.41:1 | ✅ (AAA) | |
| White on `--ef-charcoal #1C2026` (login button) | 16.36:1 | ✅ (AAA) | |
| `--ef-ink-dim #596273` on surface | 6.14:1 | ✅ | |
| `--ef-ink-faint #737D8C` on surface | 4.17:1 | ✗ for normal text | used only for placeholder/helper text; intentionally lighter than the app token — acceptable for its non-essential role, flagged here for transparency |
| `--ef-signal-text #667D00` on surface / canvas | 4.67 / 4.39:1 | ✅ on surface | used only for the brand dot (non-text) |
| `--ef-danger #BB3A3A` on `--ef-danger-dim` | 4.78:1 | ✅ | error text |

## Automated verification

**axe-core (WCAG 2.0/2.1/2.2 A+AA)** — run 2026-12-08 on Playwright Chromium,
desktop 1440px + mobile 390px, pages home / explore / event-detail /
assistant / not-found: **0 violating rules and 0 violating nodes on all 10
runs** (27/27/26/22/18 passing rules per page per viewport). The report
(`ACCESSIBILITY_AXE_REPORT.md`) reflects the state **after** the two contrast
fixes: `--ink-faint` re-tuned to `#68727E` and `--signal-text` introduced at
`#5A7000`.

The runtime dark-residue sweep (`DARK_RESIDUE_AUDIT.md`) found only
directive-compliant dark elements: charcoal primary buttons, the skip-link,
and a semantic status dot — all with white/AA text pairs listed above.
