# catalog-service

Owns event creation, update, publication, search, and event details. It does not own seats, bookings, or users.

- Port: `8081`
- Database: `catalog_db` (host port `5432`)
- Stack: Java 21, Spring Boot 4.1, Spring Cloud OpenFeign, Spring AI MCP server, PostgreSQL 16, Flyway
- API interfaces: REST for application/admin operations; read-only MCP tools for the future AI agent; GraphQL later.

## API documentation

With the service running, open Swagger UI at `http://localhost:8081/swagger-ui.html`.
The OpenAPI document is available at `http://localhost:8081/v3/api-docs`.

## Event model

`Event` fields: `id`, `createdBy`, `title`, `description`, `date`, `status`.

- `date`: Java `LocalDateTime`, stored in SQL as `event_date`.
- `createdBy`: Keycloak JWT subject of the admin (temporarily the `X-User-Id` header, see Security status).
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

Database settings are in `src/main/resources/application.yml`. Flyway applies `V1__create_events.sql` at startup. Publishing an event calls Inventory at `inventory.base-url` (default `http://localhost:8082`). Until Inventory provides the seat provisioning route (T-025), publish returns `503` and the event stays `DRAFT`.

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
- `400` invalid body, missing `X-User-Id` on create, malformed UUID, `dateFrom` after `dateTo`, or an action not allowed for the event's status (update, publish or delete on a non-draft event).
- `404` event does not exist, or is a draft on `GET /api/events/{eventId}`.

Full contract, response fields and error formats: `docs/api-contracts/CATALOG_REST.md`.

## API usage

The commands below create a draft, publish it, then search for it. `X-User-Id` is a temporary placeholder header, not authentication.

```bash
ID=$(curl -s -X POST localhost:8081/api/events \
  -H 'Content-Type: application/json' \
  -H 'X-User-Id: 11111111-1111-1111-1111-111111111111' \
  -d '{"title":"Jazz Night","description":"Live","date":"2026-12-01T20:00:00"}' \
  | sed -E 's/.*"id":"([^"]+)".*/\1/')

curl -X POST localhost:8081/api/events/$ID/publish

curl 'localhost:8081/api/events?q=jazz&dateFrom=2026-12-01T00:00:00'
```

The first command is an `ADMIN` route and stores the new event's id. The second publishes it (also `ADMIN`). The third searches published events and is public.

## Seat provisioning on publish

Seats are generated by Catalog, not created by admins. When an admin publishes an event:

1. `SeatGenerator` creates 70 to 100 seats (inclusive) in section `GENERAL`, with labels `A1`, `A2`, … in rows of 10. Each seat gets a random price from 100 to 1000 currency units, stored as `priceCents` (units × 100). The generator is seeded from the event id, so a retry produces identical seats.
2. `InventoryClient`, an OpenFeign client, sends them to Inventory (`POST /internal/events/{eventId}/seats`) with a 2 second connect timeout and a 5 second read timeout, and no automatic retries. Inventory ignores the call if the event already has seats.
3. Only after Inventory confirms does the event become `PUBLISHED`.

If Inventory is unavailable, times out or rejects the request, publish returns `503` and the event stays `DRAFT`. The admin can retry. Contract details: `docs/api-contracts/REST.md`.

## MCP tools (T-013)

Catalog hosts a read-only MCP server (Spring AI MCP server starter, Streamable HTTP) at `http://localhost:8081/mcp` for the future AI agent. `EventMcpTools` exposes two tools that call `EventService`: `searchEvents(query?, dateFrom?, dateTo?)` and `getEventDetails(eventId)`. They return published events only; a draft or unknown event is reported as an error. No write tools exist. Details: `docs/api-contracts/MCP.md`.

## Security status

- `X-User-Id` is a temporary header used only to fill `createdBy` on create. It is not authentication: anyone can send any value.
- No role check exists yet, so the `ADMIN` routes are open. Keycloak and role-based authorization arrive with T-050.
- Do not expose this service directly to untrusted clients until T-050 is done.
- The MCP endpoint (`/mcp`) has no authentication either. It exposes only published events, the same data as `GET /api/events`, but it must not be routed publicly before T-050.

## Status

Implemented (T-012): Event domain rules (`update`, `publish`, `requireDeletable`), DTO records, the search query, `EventService`, `EventRestController`, and error handling. The six REST routes above were checked manually with curl against a local PostgreSQL. No automated tests exist yet.

Implemented (T-014): seat generation and the OpenFeign Inventory client, used by `publish`. Verified manually against a fake Inventory server (success, connection failure, `500`, and timeout, all leaving the event `DRAFT`). Not yet tested against the real Inventory service.

Implemented (T-013): the Catalog service now runs on Spring Boot 4.1.2 and Spring Cloud 2025.1.5 (the same versions as Booking), which the Spring AI MCP starter requires, and hosts the read-only `EventMcpTools` at `/mcp`. Verified manually: the existing REST checks still pass after the upgrade, and a JSON-RPC script checked the tool list, searches, details and error cases. No automated tests exist yet.

Still pending: Inventory's provisioning endpoint (T-025, owned by Inventory), and Keycloak enforcement and the real `createdBy` source (T-050).