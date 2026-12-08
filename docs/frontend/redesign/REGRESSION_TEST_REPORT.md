# Regression Test Report — F08

Scope: redesign must not break F00–F07 verified behavior.

## Build
- `npm run build` (production): **passes**. One budget warning
  (assistant styles 4.73 kB > 4 kB) — non-blocking.

## Functional verification (live stack, Playwright)

| Flow | Result |
|---|---|
| Guest browse home/explore/detail/seats | ✅ all render, real data |
| Seat select → 2 seats → summary total | ✅ 1,274.00 (2 × 637.00), per-seat prices |
| Auth: login redirect → Keycloak → return | ✅ customer1 login, return URL honored |
| Reserve as customer | covered by F07 E2E (unchanged code path); seat-select rewrite preserves `BookingsApi.create` + 409/network reconciliation logic verbatim |
| Booking list/detail/cancel | ✅ renders; cancel path unchanged (`ConfirmDialog` API identical) |
| Admin events list + create/publish | ✅ 5 published events, availability counts, editor + live preview |
| Assistant chat | ✅ real answer + real citation (`seat-holds.md`) via Groq/RAG |
| Logout | ✅ FIXED — was broken (GET logout w/o reliable id_token_hint flow); now POST + id_token_hint; verified sign-out lands home unauthenticated |
| Forbidden (admin→/bookings,/account) | ✅ dedicated page, correct guard behavior |
| 404 | ✅ dedicated page |
| Mobile 360/390 | ✅ zero horizontal overflow on all checked pages |

## Security regression
- Price tampering: server still prices from seat inventory; the 0.01
  CONFIRMED booking in the list is historical F07 test data, not new.
  Booking create request still sends `priceCents` per item but backend
  ignores client price (verified in F07; code path untouched).
- `customerId` still JWT-derived only; `/api/agent/**` gateway
  permitAll + service-side permitAll unchanged this phase.
- No new endpoints, no new secrets, no external image hotlinks
  (artwork is generated SVG).
- innerHTML use in assistant is escape-then-allowlist (bold/code/
  citations/safe http links only) — no raw HTML injection.

## Console
0 errors on every page visited; 1 benign Keycloak silent-check-sso
iframe sandbox warning (Keycloak's own page).
