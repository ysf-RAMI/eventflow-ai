# Design decisions — F08

> ⚠️ **SUPERSEDED 2026-12-08 by Design System V3 (Pure Light) — see [../DESIGN_SYSTEM_V3.md](../DESIGN_SYSTEM_V3.md). Retained as historical record.** The dark-palette, type-loading and dark-admin decisions below no longer describe the shipped theme; current decisions: [../DESIGN_DECISIONS.md](../DESIGN_DECISIONS.md).

## D-08-01 Direction

**Editorial Event Discovery (A) + AI-native interaction patterns (C).**
Evidence: audit severities (artwork C, hero C, assistant C), reference matrix, DICE/Luma/Fever precedent that event platforms win on artwork+type, Perplexity precedent that AI surfaces win on composer-first layout.

## D-08-02 Palette

Dark-first "ink & signal" system:

- `--ink-0` page canvas: `#131114` (warm near-black)
- `--ink-1` raised surface: `#1B1A1E`
- `--ink-2` overlay/elevated: `#242329`
- `--paper` primary text: `#F2EFE7`
- `--paper-dim` secondary text: `#A9A49A`
- `--signal` accent: `#D9FF3D` (acid lime) — used for primary actions, active states, key highlights only
- Semantic: success `#5BD98A`, warning `#FFC24B`, danger `#FF6B5E`, info = signal-tinted
- Admin may use the same dark system (Linear-style) — one identity, no theme split.

Rationale: dark canvas makes generative posters glow; acid accent is energetic without being "AI purple-blue" slop. All text pairs verified ≥4.5:1.

## D-08-03 Typography

- Display/event titles: **Fraunces** (Google Fonts, serif, optical sizing) — editorial character.
- UI/body: **Inter** (already loaded pattern) — keep for density.
- Numeric/reference/price: **JetBrains Mono** or `ui-monospace` stack — booking refs, prices, seat labels.
- Scale: display 56/40, page title 32/26, section 20, body 16, secondary 14, small 12.5.

## D-08-04 Artwork system (Approach B — original generative)

No backend change. `EventArtwork` becomes a generative poster:

- Hue family derived from **title keywords** (jazz→amber/magenta, film→teal/near-black, design→violet/blue, showcase→green, default→signal lime duotone).
- Composition: layered radial/linear gradients + fine grain (SVG turbulence) + oversized date numeral + event initial letter in display serif.
- Deterministic from `id`+`title`; aspect 4:3 default, 16:9 hero variant, 1:1 thumb variant via input.
- Fallback: if anything fails, flat ink surface with title initial — never broken image.

## D-08-05 Navigation

Desktop header: wordmark "EventFlow" (Fraunces, signal period), links: Explore, Assistant (with ✦ glyph), My bookings (customer), Admin (admin), account menu (initials avatar → Account, Sign out). Mobile: compact bar + bottom tab bar (Explore / Assistant / Bookings / Account) — app-like, no wrapped labels.

## D-08-06 Assistant contract

Guest chat permitted (gateway+service permitAll /api/agent/chat, rate-limited). `canChat` in UI = always true for sending; customer-scoped answers simply lack customer context when signed out — UI shows a subtle "Sign in for booking-aware answers" hint instead of blocking. Markdown-lite rendering: paragraphs, bold, lists; sources as numbered chips.

## D-08-07 Draft workflow honesty

API cannot list/reopen drafts (G-05). Decision: keep single-session create→publish, but **remove the standalone "Save draft" dead-end**: primary action "Save & publish"; a secondary "Save draft" remains ONLY with explicit warning copy already present + the draft stays actionable in-session (publish/delete). No fake draft list in admin. Documented limitation stays visible.

## D-08-08 Logout fix

Investigate keycloak-js `logout()` → Keycloak end-session. Likely cause: `post_logout_redirect_uri` not registered for the client, or missing `idTokenHint`. Fix properly (register post-logout redirect in realm client config / pass correct options), verify refresh-after-logout. Cookie-clearing is NOT the fix.

## D-08-09 Booking UX

Keep tabs but regroup semantically: "Upcoming" (HELD/PENDING/CONFIRMED with future event date) / "Past & other". Cards not table rows. Confirmation = ticket-style panel. Hide `holdExpiresAt` unless status HELD/PENDING.

## D-08-10 Admin

Same dark system; denser layout (Linear discipline): 240px icon sidebar, section labels, table with poster thumbs, breadcrumbs, page descriptions. No fabricated metrics.
