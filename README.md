# EventFlow AI

EventFlow is a distributed event-reservation platform with an AI booking assistant. It is implemented end to end: an Angular frontend, Spring Boot microservices behind an API gateway, Keycloak authentication, and a local Docker Compose stack.

Stack: Java 21, Spring Boot, Angular 21, PostgreSQL 16, Keycloak, REST between services, MCP tools for authorized AI access. No message broker; notifications are out of scope.

## Architecture

| Component | Port | Database | Scope |
|---|---:|---|---|
| Angular frontend | 4200 | none | Public site, customer booking, admin workspace, AI assistant UI |
| Discovery Service (Eureka) | 8761 | none | Service registry |
| Config Server | 8888 | none | Serves `config-repo/` (native profile) |
| API Gateway | 8080 | none | Routing, Keycloak JWT validation, role checks |
| Catalog Service | 8081 | `catalog_db` (host 15432) | Events, drafts, artwork storage |
| Inventory Service | 8082 | `inventory_db` (host 15433) | Seat availability, holds, provisioning |
| Booking Service | 8083 | `booking_db` (host 15434) | Booking orchestration |
| Payment Service | 8084 | `payment_db` (host 15435) | Simulated payments (internal only) |
| AI Agent Service | 8085 | `ai_db` (host 15436, pgvector) | Chat assistant: RAG + MCP tools |
| Keycloak | 8180 | — | Identity, `eventflow` realm, themed login |

Each business service owns its database; cross-service identifiers are UUIDs with no cross-database foreign keys. Only the Gateway, Keycloak, and the development databases are exposed on host ports; the Gateway is the public API entry point (`/internal/**` is denied there), and the combined Swagger UI is at `http://localhost:8080/swagger-ui.html`.

## Run locally

```bash
docker compose up -d          # full backend stack + Keycloak
cd frontend/angular-app
npm install
npm start                     # ng serve on http://localhost:4200
```

The default stack builds and starts PostgreSQL, Keycloak, Eureka, Config Server, the four business services, and the API Gateway. The AI Agent requires a Groq API key, so it is behind the `ai` profile:

```bash
cp .env.example .env          # add your Groq key (or provision via Infisical)
docker compose --profile ai up -d ai-agent-service
```

Keycloak imports the `eventflow` realm from `keycloak/realm-eventflow.json`, with the `eventflow-web` public client (PKCE S256, redirect `http://localhost:4200/*`) and a themed login page. Self-registration assigns `CUSTOMER`; promote a trusted account to `ADMIN` in the Keycloak Admin Console using the `KEYCLOAK_ADMIN` credentials from `.env` — the repository contains no password material. Secrets are managed in Infisical (`.infisical.yaml`, dev environment); `.env` and `infisical-dev-import.env` are git-ignored. Public event and seat reads need no token; booking requires `CUSTOMER`; event create/update/publish/delete and artwork upload require `ADMIN`.

Rebuild a changed service with `docker compose up -d --build <service>`. `docker compose down` preserves named volumes; `down -v` deletes them.

## Key features

- **Event discovery** — home, explore with search, and event detail pages over published events from Catalog.
- **Seat selection with holds** — accessible seat grid; selecting seats creates a server-side hold, and the total is derived server-side from Inventory's hold response (client prices are never trusted).
- **Simulated payment** — reservation is a single action: Booking holds the seats, calls Payment to record a deterministic simulation result, and confirms the hold on success. On failure the booking is marked `FAILED` and the hold is released. No real money is collected.
- **Admin workspace** — `/admin/events/manage` lists all events including drafts; drafts are editable (`PUT /api/events/{id}`, title/description/date) and publishable; published events are immutable. Artwork management uploads, replaces, and removes per-event images (PNG/JPEG/WebP, ≤ 5 MB), stored on the local filesystem by Catalog with content-addressed keys.
- **AI assistant** — `/admin` and public chat at `/assistant`, backed by RAG over platform policy documents and MCP tools that query Catalog, Inventory, and Booking server-side. Replies render through a safe Markdown renderer (HTML-escape-first, tag/URL allowlist, Angular sanitizer) with policy citations. Guest chat is rate-limited; a signed-in customer's identity unlocks their own booking lookups only.
- **Money display** — the data model has no currency: `priceCents`/`totalCents` are unitless integer cent amounts. The frontend renders bare amounts and the AI system prompts and MCP tool descriptions forbid naming any currency.

The UI uses Design System V3 ("Pure Light / Editorial White") — a light theme with self-hosted Fraunces, Inter, and JetBrains Mono (see [docs/frontend/DESIGN_SYSTEM_V3.md](docs/frontend/DESIGN_SYSTEM_V3.md)).

## Testing

- Frontend unit tests: `npm test` (`ng test` with vitest) in `frontend/angular-app`.
- Backend: `mvn test` per service. All eight services pass; the ai-agent-service run excludes six live-integration classes that call the real Groq API and running services (see the QA evidence package for the verification matrix).

## Documentation

- [Design System V3](docs/frontend/DESIGN_SYSTEM_V3.md), [component guidelines](docs/frontend/COMPONENT_GUIDELINES.md) and [tokens](docs/frontend/tokens.json)
- [Architecture](docs/architecture/README.md), [REST baseline](docs/api-contracts/REST.md), [MCP baseline](docs/api-contracts/MCP.md), [database model](docs/database/README.md), [decision log](docs/frontend/DECISIONS.md)
- [Security review](docs/frontend/SECURITY_REVIEW.md)
- QA evidence (test matrices, accessibility/responsive/dark-residue reports, screenshots, historical design docs) is maintained outside the repository in the delivery QA workspace.

## Known limitations

- Payments are a deterministic simulation; no real payment provider is integrated.
- Published events are immutable by design; only drafts can be edited.
- The domain model has no currency field: amounts are unitless integer cents.
- The AI assistant is stateless: no conversation persistence, streaming, or memory; the agent degrades gracefully when the optional `ai` profile is off.
- Single-node development setup: no clustering, scaling, or object storage.
- Keycloak reset-password emails require SMTP configuration (not wired in the dev realm).

## Git workflow

- `master`: integration branch.
- `feature/<task-id>-short-name`: feature work, Conventional Commits referencing the task ID.
