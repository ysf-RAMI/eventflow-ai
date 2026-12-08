# Task board

Statuses mirror [EXECUTION_STATE.md](EXECUTION_STATE.md), which is authoritative. All milestones and remediation items are done; the only pending work is the honest follow-up list below.

| ID | Description | Status | Evidence |
|---|---|---|---|
| F00 | Research + planning docs | DONE | `docs/frontend/*.md` |
| G-01 | Keycloak `eventflow-web` SPA client | DONE | `keycloak/realm-eventflow.json` (public, PKCE S256) |
| G-02 | Booking flow decision (single-action reserve) | DONE | DECISIONS.md |
| B-01 | Server-authoritative seat pricing | DONE + VERIFIED | Booking total derived from Inventory hold response |
| B-02 | Orphaned HELD → FAILED on payment failure | DONE | BookingService catch marks FAILED |
| G-03 | AI gateway route + service auth | DONE + VERIFIED | `POST /api/agent/chat` live via gateway; rate-limited guest access, JWT-optional |
| F01 | Angular foundation | DONE | App compiles; tokens, auth, interceptors, guards, API services, shells |
| F02 | Public experience | DONE | Home, explore with `?q=`, event detail |
| F03 | Seat selection | DONE | Accessible grid, summary, reserve flow; no mobile overflow |
| F04 | Booking management | DONE | Reserve → CONFIRMED → list → detail → cancel |
| F05 | Admin workspace | DONE | Role-gated shell, events list, create + publish |
| F06 | AI assistant | DONE | Chat UI, RAG citations, MCP-backed lookups |
| F07 | Integration + QA | DONE | TEST_REPORT.md, VISUAL_QA.md, responsive + axe scans |
| F08 | Visual redesign V2 | DONE | Superseded by V3 migration (below) |
| F09 | Artwork storage (local filesystem) | DONE | `ArtworkStorageService`, versioned URLs, seed tooling |
| F09R | Artwork hardening | DONE | Audit remediation A1–A7; 29 tests pass |
| F10 | Admin artwork UI | DONE | Upload/replace/remove dialog verified live |
| F11 | Draft management + review fixes | DONE | `/manage` endpoint, admin draft read, lazy routes |
| R1 | Design System V3 white-theme migration | DONE | 2026-12-08 — token swap + component edits, AA contrast fixes |
| R2 | Keycloak login theme (V3) | DONE | 2026-12-08 — `keycloak/themes/` |
| R3 | Admin draft editing | DONE | 2026-12-08 — `/admin/events/:eventId/edit` |
| R4 | Safe AI Markdown rendering | DONE | 2026-12-08 — `core/markdown.ts` escape-first + allowlist |
| R5 | Currency rules (prompts, MCP descriptions, bare amounts) | DONE | 2026-12-08 |
| R6 | AA contrast fixes | DONE | 2026-12-08 — see COLOR_CONTRAST_REPORT.md |

## Pending

| ID | Description | Notes |
|---|---|---|
| P1 | Run `mvn test` for every backend service in this pass | Only the Catalog artwork suite run recently |
| P2 | Re-capture AI assistant reply containing a Markdown table | Verify through safe renderer; update VISUAL_QA.md |
| P3 | AI conversation persistence / streaming (optional, needs backend design) | See GAPS.md L-04 |

No other work is planned. Do not add tasks beyond P1–P3 without a tracked decision.
