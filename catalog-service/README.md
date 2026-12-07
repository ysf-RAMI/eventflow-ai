# catalog-service

Owns event creation, update, publication, search, and event details. It does not own seats, bookings, or users.

- Port: `8081`
- Database: `catalog_db` (Compose host port `15432`; local PostgreSQL default `5432`)
- Stack: Java 21, Spring Boot 4.1, Spring Cloud OpenFeign, Spring AI MCP server, PostgreSQL 16, Flyway
- API interfaces: REST for application/admin operations; read-only MCP tools for the future AI agent; GraphQL later.

## API documentation

Use the combined Swagger UI at `http://localhost:8080/swagger-ui.html` and select the Catalog API.
The service's OpenAPI document is available through the Gateway at
`http://localhost:8080/catalog/v3/api-docs`.

## Event model

`Event` fields: `id`, `createdBy`, `title`, `description`, `date`, `status`.

- `date`: Java `LocalDateTime`, stored in SQL as `event_date`.
- `createdBy`: Keycloak JWT subject of the authenticated admin.
- `EventStatus`: `DRAFT`, `PUBLISHED`, `CANCELLED`, `COMPLETED`.
- No venue fields, starts/ends pair, cancellation policy, or event audit timestamps in the approved MVP model.

Lifecycle rules live in the entity:

- A new event always starts as `DRAFT`.
- `update` and delete are allowed on `DRAFT` events only.
- `publish` moves `DRAFT` to `PUBLISHED`. `EventService` provisions the event's seats in Inventory first; if that fails, the event stays `DRAFT` (see "Seat provisioning on publish").
- Titles are required and limited to 200 characters; the date is required.

`CANCELLED` and `COMPLETED` exist in the enum but have no endpoints yet.

## Java structure

```text
 domain/Event.java
 domain/EventStatus.java
 repository/EventRepository.java
 service/EventService.java
 controller/rest/EventRestController.java
 controller/mcp/EventMcpTools.java      (MCP tools)
 exception/EventNotFoundException.java
 exception/GlobalExceptionHandler.java
 dto/CreateEventRequest.java       (record)
 dto/UpdateEventRequest.java       (record)
 dto/EventResponse.java            (record)
 service/SeatGenerator.java
 client/InventoryClient.java            (OpenFeign interface)
 dto/ProvisionSeatsRequest.java         (record)
 dto/SeatSpec.java                      (record)
 exception/SeatProvisioningException.java
```

`EventMcpTools` is an MCP tool component, not an MVC REST controller. MCP tools are read-only. Admin CRUD uses REST and requires `ADMIN` (enforcement pending, see Security status).

`EventService` returns `EventResponse` records, never entities, so the future MCP tools can reuse it.

## Database

Initial schema: `src/main/resources/db/migration/V1__create_events.sql`. No schema changes were needed for T-012.

## Run locally

```bash
docker compose up -d catalog-db
cd catalog-service
mvn spring-boot:run
```

Database settings are in `src/main/resources/application.yml`. Flyway applies `V1__create_events.sql` at startup. The local configuration uses PostgreSQL on `localhost:5432`; to use the Compose database from a locally run app, override `SPRING_DATASOURCE_URL` with `jdbc:postgresql://localhost:15432/catalog_db`. Publishing an event calls Inventory at `inventory.base-url` (default `http://localhost:8082`).

## REST API

| Method | Route | Access | Purpose |
|---|---|---|---|
| POST | `/api/events` | ADMIN | Create a draft event (returns 201) |
| GET | `/api/events` | Public | Search published events |
| GET | `/api/events/{eventId}` | Public | Published event details |
| PUT | `/api/events/{eventId}` | ADMIN | Update a draft event |
| POST | `/api/events/{eventId}/publish` | ADMIN | Publish a draft event |
| DELETE | `/api/events/{eventId}` | ADMIN | Delete a draft event (returns 204) |

Request body for create and update: `title` (required, max 200 characters), `description` (optional), `date` (required, ISO date-time such as `2026-12-01T20:00:00`).

Search parameters on `GET /api/events`: `q` (case-insensitive title match), `dateFrom` and `dateTo` (ISO date-time, inclusive). Either date can be left out. Results are sorted by date, soonest first, and contain `PUBLISHED` events only.

Status codes:

- `200` success, `201` event created, `204` event deleted.
- `400` invalid body, malformed UUID, `dateFrom` after `dateTo`, or an action not allowed for the event's status (update, publish or delete on a non-draft event).
- `404` event does not exist, or is a draft on `GET /api/events/{eventId}`.

Full contract, response fields and error formats: `docs/api-contracts/CATALOG_REST.md`.

## API usage

Use the combined Swagger UI at `http://localhost:8080/swagger-ui.html`. Its **Authorize** button lets a
trusted user with the `ADMIN` role create and publish events. Public search does not require login.

```bash
curl 'http://localhost:8080/api/events?q=jazz&dateFrom=2026-12-01T00:00:00'
```

Event creation and publishing require the `ADMIN` role; use the combined Swagger UI's **Authorize**
button to authenticate before calling those routes. The public search route works without a token.

## Seat provisioning on publish

Seats are generated by Catalog, not created by admins. When an admin publishes an event:

1. `SeatGenerator` creates 70 to 100 seats (inclusive) in section `GENERAL`, with labels `A1`, `A2`, … in rows of 10. Each seat gets a random price from 100 to 1000 currency units, stored as `priceCents` (units × 100). The generator is seeded from the event id, so a retry produces identical seats.
2. `InventoryClient`, an OpenFeign client, sends them to Inventory (`POST /internal/events/{eventId}/seats`) with a 2 second connect timeout and a 30 second read timeout, and no automatic retries. The longer read timeout accommodates cold-start JWT validation and bulk provisioning. Inventory ignores the call if the event already has seats.
3. Only after Inventory confirms does the event become `PUBLISHED`.

If Inventory is unavailable, times out or rejects the request, publish returns `503` and the event stays `DRAFT`. The admin can retry. Contract details: `docs/api-contracts/REST.md`.

## MCP tools (T-013)

Catalog hosts a read-only MCP server (Spring AI MCP server starter, Streamable HTTP) at `/mcp` inside the Compose network for the AI agent. `EventMcpTools` exposes two tools that call `EventService`: `searchEvents(query?, dateFrom?, dateTo?)` and `getEventDetails(eventId)`. They return published events only; a draft or unknown event is reported as an error. No write tools exist. Details: `docs/api-contracts/MCP.md`.

## Security

- Public event reads do not require a token. Mutations require the `ADMIN` realm role.
- `createdBy` is taken from the validated JWT `sub`, never a caller-controlled header.
- The Compose setup exposes only the Gateway to API clients; keep Catalog's internal service port unpublished.
- The read-only MCP endpoint is available only inside the Compose network and is not routed through the Gateway.

## Status

Implemented (T-012): Event domain rules (`update`, `publish`, `requireDeletable`), DTO records, the search query, `EventService`, `EventRestController`, and error handling. The six REST routes above were checked manually with curl against a local PostgreSQL. No automated tests exist yet.

Implemented (T-014): seat generation and the OpenFeign Inventory client, used by `publish`. Verified manually against a fake Inventory server (success, connection failure, `500`, and timeout, all leaving the event `DRAFT`). Not yet tested against the real Inventory service.

Implemented (T-013): the Catalog service now runs on Spring Boot 4.1.2 and Spring Cloud 2025.1.5 (the same versions as Booking), which the Spring AI MCP starter requires, and hosts the read-only `EventMcpTools` at `/mcp`. Verified manually: the existing REST checks still pass after the upgrade, and a JSON-RPC script checked the tool list, searches, details and error cases. No automated tests exist yet.

Still pending: production identity-provider hardening and Google sign-in. The Compose stack uses
Keycloak email/password registration and the `CUSTOMER`/`ADMIN` realm roles.