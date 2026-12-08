# Task board

Statuses: TODO · IN_PROGRESS · IMPLEMENTED · TESTING · FAILED · IMPROVING · VERIFIED · DONE · BLOCKED

| ID | Description | Deps | Status | Acceptance criteria | Evidence |
|---|---|---|---|---|---|
| F00 | Research + planning docs | — | DONE | 9 docs in docs/frontend | docs/frontend/*.md |
| G-01 | Keycloak `eventflow-web` SPA client | — | DONE | Token via PKCE through gateway | EXECUTION_STATE.md |
| G-02 | Booking flow decision | — | DONE | Option A single-action reserve | DECISIONS.md |
| B-01 | Server-authoritative seat pricing | — | VERIFIED | Tampered priceCents ignored; total from Inventory | EXECUTION_STATE.md |
| B-02 | Orphaned HELD → FAILED on payment failure | — | IMPLEMENTED | Booking marked FAILED in catch | BookingService.java |
| G-03 | AI gateway route + service auth | — | VERIFIED | POST /api/agent/chat → 200 real Groq reply w/ RAG citation; guest-accessible + rate-limited, JWT optional | curl + browser assistant test |
| F01 | Angular foundation | G-01 | DONE | App compiles; tokens, auth, interceptors, guards, API services, shells | `npm run build` clean |
| F02 | Public experience | F01 | DONE | Home (4+1 events), explore w/ search `?q=`, detail | browser-verified |
| F03 | Seat selection | F02 | DONE | Real seats, a11y grid, summary, honest reserve CTA; no mobile overflow | browser-verified 390px |
| F04 | Booking management | F03 | DONE | Reserve → CONFIRMED (180400¢, seat labels) → list → detail → cancel (CANCELLED) | Playwright E2E |
| F05 | Admin | F01 | DONE | Role-gated shell; events list (5 published), create+publish verified | browser-verified as admin1 |
| F06 | AI assistant | G-03 | DONE | Chat UI, real reply "seat held 10 minutes" + source citation | browser-verified |
| F07 | Integration + QA | F02–F06 | IN_PROGRESS | Build, serve, browser-verify, responsive/a11y, docs | TEST_REPORT.md, VISUAL_QA.md |

| F09R | Artwork hardening | DONE | audit remediation A1–A7; 29 tests pass; F09-Remediated.zip |
| F10 | Admin artwork UI | DONE | dialog + upload/remove verified live as admin1 |
| F11 | Draft management + review fixes | DONE | /manage endpoint, adminView getById, lazy routes, review hardening |
