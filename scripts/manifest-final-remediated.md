# DELIVERY_MANIFEST — EventFlow-White-Final-Remediated

Date: 2026-12-08 · Branch: master (local, not pushed) · Head: `2cdd53e`

Complete full-stack snapshot of EventFlow AI with the V3 white theme and the
remediations requested by the independent final review. This supersedes
`EventFlow-White-Final-Integration.zip`, which shipped frontend-only.

## Remediation items addressed

| # | Review finding | Resolution | Evidence |
|---|---|---|---|
| 1 | Outdated/contradictory documentation | README, GAPS, IMPLEMENTATION_PLAN, EXECUTION_STATE, SECURITY_REVIEW, BUG_TRACKER, TASK_BOARD rewritten against source; historical redesign docs marked superseded; plaintext passwords removed | `d194669` |
| 2 | Draft management workflow incomplete | `/admin/events/:eventId/edit` route, edit/publish flow, unsaved-changes guard, corrected copy | `2cb0477` |
| 3 | AI Markdown tables render as raw text | Safe renderer: escape-first + allowlist (headings, lists, tables, code, links, citations); 14 XSS-coverage tests | `dcb0c07` |
| 4 | AI invents currency | Model is unitless cents; system prompts + MCP tool descriptions forbid currency names; UI shows bare amounts | `73c239a` |
| 5 | Contrast below AA (Keycloak helper text 4.17, success badge 4.37) | Tokens raised; axe scans pass 0 violations | `97859eb` |
| 6 | Responsive tests only guest public routes | responsive-check.js expanded: authenticated customer + admin + Keycloak, 320–1920 px | `492943a` |
| 7 | Unreliable/transient screenshots | Deterministic capture script (selector waits); drafts list/edit/publish, loaded bookings, Markdown AI answer, Keycloak registration + forgot password re-captured | `492943a`, `frontend/screenshots/v3-responsiveness` |
| 8 | ZIP missing backend source | Full snapshot: all 8 services, root Dockerfile (per-service multi-stage), docker-compose.yml, config-repo | this package |
| 9 | One trivial frontend test | 84 unit tests in 12 files (guards, interceptor, API, seats, bookings, admin, artwork, explore, markdown, currency) | `f073553` |
| 10 | Final verification | Angular build + 84/84 tests + axe scans + responsive checks + backend mvn test — see Verification | below |

## Package contents

- Backend services (source + `pom.xml` + migrations): `catalog-service`, `inventory-service`, `booking-service`, `payment-service`, `api-gateway`, `ai-agent-service`, `discovery-service`, `config-server`
- Frontend: `frontend/angular-app` (source, public assets, build config; no `node_modules`/`dist`)
- Identity: `keycloak/` — white EventFlow login theme + persisted realm export (`eventflow-web` SPA client, PKCE S256)
- Configuration: `Dockerfile`, `docker-compose.yml`, `.env.example`, `start.ps1`, `config-repo/` (Spring Cloud Config)
- Documentation: `docs/frontend/` incl. `DESIGN_SYSTEM_V3.md`, `EXECUTION_STATE.md`, `COLOR_CONTRAST_REPORT.md`, `ACCESSIBILITY_AXE_REPORT.md`, `RESPONSIVE_CHECK.md`
- Tooling: `scripts/` (responsive-check, axe-scan, capture-remediation, dark-residue-audit)
- Evidence: `frontend/screenshots/v3`, `frontend/screenshots/v3-responsiveness`, `INDEX.md`

## Exclusions (by policy)

`.env` (example only), credentials (`qa-credentials.json`), tokens/keys, `node_modules`, build outputs (`dist`, `target`, `.angular`), `.idea`/`.vscode`, local session state, ZIPs, temporary QA artifacts (kept in `DO-deliverables/QA/`).

## Verification

- Angular production build: SUCCESS (`npx ng build`)
- Frontend unit tests: 84/84 passing (`npx ng test --watch=false`, two consecutive clean runs)
- Backend tests: `mvn test` (Dockerized Maven 3.9.9 / JDK 21) — all services PASS (catalog, inventory, booking 16/16, payment, api-gateway; DB/IdP-bound context tests run against the compose stack)
- Accessibility: axe-core 0 violations across customer/admin/Keycloak surfaces (desktop 1440 + mobile 390) — `docs/frontend/ACCESSIBILITY_AXE_REPORT.md`
- Responsive: no horizontal overflow 320–1920 px incl. authenticated states — `docs/frontend/RESPONSIVE_CHECK.md`
- Dark-residue audit: PASS — UI surfaces clean; only artwork-scoped dark treatments remain (intentional)
- AI: live Groq answer with rendered table + citations, no currency names; MCP server-side only

## Known limitations (documented, not hidden)

- No currency field in the domain model — amounts are unitless cents everywhere (deliberate contract)
- Published events are immutable; only drafts can be edited (enforced server-side)
- Payment is a single-action simulation; no real PSP
- AI assistant is stateless: no conversation persistence, streaming, or memory
- Keycloak reset-password capture requires SMTP; registration + forgot-password captured instead
- Groq free tier (8000 TPM) limits AI capture prompt length

## Reproduce

```
docker compose up -d
cd frontend/angular-app && npm ci && npx ng serve   # http://localhost:4200
```

AI assistant needs the `ai` profile (Groq key in `.env`) or runs degraded without it.
