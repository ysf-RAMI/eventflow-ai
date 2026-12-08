# Gaps and known limitations

Current state as of 2026-12-08: the platform is implemented end to end (Angular frontend, all backend services, Keycloak, AI assistant). This file lists only limitations that are real today. Previously tracked blockers — missing Keycloak SPA client, missing AI gateway route/service auth, missing admin draft read path, client-supplied seat pricing — are all resolved (see [EXECUTION_STATE.md](EXECUTION_STATE.md) and [BUG_TRACKER.md](BUG_TRACKER.md)).

## Resolved

| Gap | Resolved |
|---|---|
| Keycloak SPA client for the frontend (`eventflow-web`, public, PKCE S256) | 2026-12-08 — client in `keycloak/realm-eventflow.json`; V3-themed login page in `keycloak/themes/` |
| AI assistant gateway route + service auth | 2026-12-08 — `POST /api/agent/chat` routed and rate-limited; resource-server security in `ai-agent-service` |
| Admin draft read path | 2026-12-08 — `GET /api/events/manage` (ADMIN) and admin access to draft details |
| Admin draft editing + publish | 2026-12-08 — `PUT /api/events/{id}` and `POST /api/events/{id}/publish`; edit UI at `/admin/events/:eventId/edit` |
| Client-supplied seat price trusted | 2026-12-08 — booking total derived server-side from Inventory's hold response |
| Cloudflare R2 artwork storage | 2026-12-08 — R2 removed; artwork stored on the local filesystem via Catalog's `ArtworkStorageService` |

## Real limitations today

### L-01 — No currency in the data model
`priceCents` / `totalCents` are unitless integer cent amounts; no currency field exists anywhere. The frontend renders bare amounts, and the AI system prompts and MCP tool descriptions forbid naming any currency. Any currency symbol in the UI or AI output would be fabrication.

### L-02 — Published events are immutable
Only `DRAFT` events can be edited or re-opened (`Event.update` throws unless the event is `DRAFT`); publishing also provisions seats and cannot be undone. Admin UI offers editing for drafts only.

### L-03 — Payment is simulated
Payment Service records one deterministic simulation result per booking. No payment provider, no real money movement.

### L-04 — AI assistant is stateless
No conversation persistence and no streaming: each request is independent, the assistant does not remember prior turns, and replies arrive as a single response.

### L-05 — Single-node development setup
Docker Compose targets a single machine: one instance per service, one Keycloak, local filesystem artwork storage. No horizontal scaling, clustering, or object storage is configured.
