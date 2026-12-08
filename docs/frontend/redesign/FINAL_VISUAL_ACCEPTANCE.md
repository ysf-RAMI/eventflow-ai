> **SUPERSEDED — historical document.** This file describes the retired dark "Ink & Signal" Design System V2. The live documents are [docs/frontend/EXECUTION_STATE.md](../EXECUTION_STATE.md) and [docs/frontend/VISUAL_QA.md](../VISUAL_QA.md), which cover the current Design System V3 (white theme). The body below is preserved unmodified as historical evidence.

# Final Visual Acceptance — F08

## What changed vs baseline

| Area | Before (V1) | After (V2) |
|---|---|---|
| Identity | Generic blue/white CRUD look | "Ink & Signal": warm dark canvas, Fraunces display serif, acid-lime signal accent, JetBrains Mono data type |
| Artwork | Repeated dot/line placeholders | Deterministic generative SVG posters — 6 hue families keyed to event semantics, unique per event, zero image assets |
| Home | Search box + plain grid | Editorial hero, featured event, coming-up grid, AI entry |
| Navigation | Basic links | Wordmark, active states, account menu, mobile bottom tab bar, admin link only for admins |
| Seat select | Matrix of bare buttons | Context header, legend, grid/list toggle, prices on seats, sticky summary, mobile reserve bar, conflict/retry copy |
| Bookings | Admin-looking table | Ticket-wallet rows with artwork, upcoming/past grouping, mono refs |
| Assistant | Empty box + textarea | Welcome hero + real prompt suggestions, threaded bubbles, real citations, pending dots, retry, rate-limit + service-down states, auto-grow composer |
| Account | Raw realm roles | Friendly identity card, filtered role labels, quick links |
| Admin | Minimal sidebar + table | Workspace rail, row list w/ artwork + real seat availability, sectioned editor + live generative preview |
| States | Basic | Dedicated 404/forbidden, skeletons, honest empty/error with recovery |

## Evidence
- Screenshots: `frontend/screenshots/iterations/v2-*` (30 captures across
  6 viewports, guest/customer/admin states).
- DOM verification: zero console errors, zero horizontal overflow at all
  tested widths, real API data throughout.
- Functional: booking flow, auth, logout (fixed), admin publish, AI chat
  with citations — all verified live.

## Acceptance rubric
Per-page scores in `VISUAL_QA.md` — all ≥ 89/100, target 90 met or
documented (Account 89: intentionally utilitarian).

## Honest limitations
- Keycloak login page remains realm-default (optional theme follow-up).
- Assistant statelessness is backend-imposed; UI is truthful about it.
- Draft retrieval unsupported by API (G-05) — copy is honest, no fake UI.
- axe-core not wired into CI (manual checks documented instead).

## Verdict
The application now presents as a coherent, distinctive, dark-editorial
AI event platform rather than a CRUD prototype. All verified functionality
is preserved; the logout defect is fixed; every page uses real data and
consistent V2 tokens.
