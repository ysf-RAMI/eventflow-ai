# Component Inventory — Design System V2

Shared components live in `src/app/shared/`; layouts in `src/app/layouts/`.

| Component | Selector | Key inputs/outputs | Notes |
|---|---|---|---|
| EventArtwork | `app-event-artwork` | `eventId`, `title`, `date`, `variant: card\|hero\|thumb` | Deterministic generative SVG poster; `role="img"` + aria-label; aria-hidden internals |
| EventCard | `app-event-card` | `event`, optional `availability` | Whole card link; hover lift |
| SeatGrid | `app-seat-grid` | `seats`, `selectedIds`, `readonly`; out `toggle` | Grid/list segmented view, roving tabindex, arrow-key nav, aria-pressed |
| SeatLegend | `app-seat-legend` | — | Available/Held/Sold/Selected swatches |
| SelectionSummary | `app-selection-summary` | `seats`, `submitting`, `readonly`; out `remove/clear/reserve` | Sticky panel content |
| StatusBadge | `app-status-badge` | `status`, `kind: booking\|event` | Unknown → neutral raw label |
| StateBlock | `app-state-block` | `kind: loading\|empty\|error`, title/message/action | Skeletons for loading; one recovery action |
| ConfirmDialog | `app-confirm-dialog` | `title`, `message`, `confirmLabel`, `danger`; out `confirmed` | Native `<dialog>`, focus-trapped, Esc cancels |
| AppHeader | `app-header` | — | Desktop nav + account menu; mobile bottom tab bar; calls `auth.init()` |
| AppFooter | `app-footer` | — | Brand, discover/account columns, demo-payment disclaimer |
| PublicLayout | `app-public-layout` (routed) | — | Skip link, header, `<main id="main">`, footer |
| AdminLayout | `app-admin-layout` (routed) | — | Workspace rail + content column |

Pages: home, explore, event-detail, seat-select, bookings, booking-detail,
account, assistant, admin-events, admin-event-new, forbidden, not-found.

Core services unchanged: `AuthService` (keycloak-js, PKCE S256,
check-sso), API clients, guards, formatters.
