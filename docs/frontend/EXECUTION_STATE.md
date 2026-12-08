# Execution state

**Authoritative milestone status for the EventFlow frontend and its integration.** Updated at each meaningful checkpoint.

| | |
|---|---|
| **Last updated** | 2026-12-08 (all milestones complete; remediation pass done) |
| **Current phase** | Complete — only the follow-ups below remain |
| **Environment** | Docker Compose stack (14 containers), Angular dev server on `:4200`, Keycloak `eventflow` realm at `:8180` |

## Milestones F00–F11 — all complete

| Milestone | What shipped |
|---|---|
| F00 | Research + planning docs in `docs/frontend/` (design baseline, API matrix, user flows, QA plan) |
| F01 | Angular foundation — strict standalone app, tokens, Keycloak auth adapter, interceptors, guards, typed API clients, layout shells, lazy routes |
| F02 | Public experience — home, explore with `?q=` search, event detail, event artwork |
| F03 | Seat selection — accessible seat grid, availability, selection summary, server-derived total, reserve action with conflict/error recovery |
| F04 | Booking management — result page, my-bookings list, booking detail, cancellation |
| F05 | Admin workspace — role-gated shell, event list, create + publish, artwork management |
| F06 | AI assistant — chat UI at `/assistant`, RAG answers with policy citations, MCP-backed event/seat/booking lookups, rate-limited guest access |
| F07 | Integration + QA — builds, live flows verified, responsive/a11y checks, test and QA reports |
| F08 | Full visual redesign ("Ink & Signal" V2) — all pages rewritten, generative artwork, mobile fixes, logout fix (superseded by V3) |
| F09 | Artwork storage — local-filesystem `ArtworkStorageService` in Catalog, upload/remove API, versioned content-hash URLs, seed tooling |
| F10 | Admin artwork UI — upload/replace/remove dialog with validation, preview, and progress, verified live |
| F11 | Draft management — `GET /api/events/manage`, admin draft read, route/lazy-load hardening, review fixes |

## Remediation items — complete 2026-12-08

| Item | What was done |
|---|---|
| Design System V3 migration | Whole-app switch from dark V2 to light "Pure Light / Editorial White" (`styles.scss` token swap + component edits); self-hosted Fraunces / Inter / JetBrains Mono; initial bundle 524.92 kB → 334.19 kB via lazy `loadComponent` routes |
| Keycloak login theme | `keycloak/themes/` V3 login theme (class mapping + `login.css`, no FTL forks); `eventflow-web` public PKCE S256 client persisted in `keycloak/realm-eventflow.json` |
| Admin draft editing | `/admin/events/manage` lists drafts; `/admin/events/:eventId/edit` edits title/description/date via `PUT /api/events/{id}`; publish via `POST /api/events/{id}/publish`; only `DRAFT` events editable (enforced in `Event.update`) |
| Safe AI Markdown rendering | `core/markdown.ts` — HTML-escape-first, tag/URL allowlist (headings, lists, tables, code, http(s) links), still passed through Angular's sanitizer; covers headings/lists/tables/code |
| Currency rules | No currency exists in the data model (`priceCents`/`totalCents` are unitless cents); AI system prompts and MCP tool descriptions forbid naming any currency; frontend renders bare amounts |
| AA contrast fixes | `--ink-faint` and `--signal-text` adjusted to AA-compliant values; axe-core scans clean (see `COLOR_CONTRAST_REPORT.md`, `ACCESSIBILITY_AXE_REPORT.md`) |

## Final remediation verification — 2026-12-08

- Backend tests: `catalog-service` `mvn test` (Dockerized Maven 3.9.9 / JDK 21) — PASS.
- Frontend: production build SUCCESS; unit tests 84/84 across 12 files.
- Accessibility: axe-core scans across guest, customer, admin (incl. draft editor, artwork dialog) and Keycloak (login, registration, forgot password) surfaces at 1440 and 390 — **0 violations** after fixing the mobile nav link name, the 768px admin row overflow, and the Keycloak back-to-sign-in touch target.
- Responsive: no horizontal overflow and no console errors at 320–1920 px including authenticated customer and admin states (`RESPONSIVE_CHECK.md`).
- Dark-residue audit: only intentional V3 elements remain (charcoal primary buttons, skip-link, semantic dots, artwork-scoped treatments).

## Remaining follow-ups (honest list)

1. **AI answer with table not yet re-captured** — verify a live assistant reply containing a Markdown table through the safe renderer and update `VISUAL_QA.md` (capture script exists; Groq TPM limits make live LLM runs intermittent).
2. Backend test runs for the remaining services (inventory, booking, payment, gateway) — catalog suite verified this pass.
3. AI conversation persistence/streaming (currently stateless) — backend design required first.
4. Single-node dev setup: no scaling, clustering, or object storage configured.

Historical design-phase documents live in `docs/frontend/redesign/` and are marked superseded; they describe the retired dark V2 design.

For detailed bug history see [BUG_TRACKER.md](BUG_TRACKER.md); for current limitations see [GAPS.md](GAPS.md); for the task view see [TASK_BOARD.md](TASK_BOARD.md).
