# Inventory Service

`inventory-service` is the source of truth for event seat inventory, pricing (`priceCents`), seat lifecycle states (`AVAILABLE`, `HELD`, `SOLD`), and temporary reservation holds in **EventFlow AI**.

## Responsibilities & Boundaries

- **Owns:** `event_seat` and `seat_hold` tables in PostgreSQL (`inventory_db`).
- **Provisions seats** idempotently when `catalog-service` publishes an event (`POST /internal/events/{eventId}/seats`).
- **Serves seat lists and availability counts** to the UI (`GET /api/events/{eventId}/seats`, `GET /api/events/{eventId}/availability`).
- **Manages atomic holds** for `booking-service` (`status`, `hold`, `confirm`, `release`, `refund`) using pessimistic row locks ordered by seat UUID, optimistic versioning (`@Version`), and a partial unique index (`uk_seat_hold_one_active_per_seat`).
- **Verifies event publication** via OpenFeign (`CatalogClient`) against `catalog-service` (`GET /api/events/{eventId}`) *before* opening a hold transaction.
- **Expires unpaid holds** automatically via `HoldExpiryScheduler` (default hold duration `PT10M`, sweep interval `PT30S`).
- **Exposes read-only MCP tools** (`InventoryMcpTools`) over Streamable HTTP at `/mcp` (`getAvailableSeats`, `checkSeatAvailability`, `getSeatDetails`).
- **Does not** own events, bookings, or payments, and exposes no admin seat mutation routes (ADR 0004).

## Tech Stack & Configuration

| Setting | Value |
|---|---|
| Port | `8082` |
| Database | PostgreSQL `inventory_db` (Compose host port `15433`; local PostgreSQL default `5432`) |
| Stack | Java 21, Spring Boot 4.1.2, Spring Data JPA, Flyway, Spring Cloud OpenFeign (`2025.1.5`), Spring AI MCP Server WebMVC (`2.1.0`) |
| Hold defaults | `inventory.hold.duration=PT10M`, `inventory.hold.sweep-interval=PT30S` |
| Catalog client | `catalog.base-url=http://localhost:8081` (`connect-timeout: 2000ms`, `read-timeout: 5000ms`) |
| MCP endpoint | `POST /mcp` (`spring.ai.mcp.server.protocol=STREAMABLE`, `type=SYNC`) |

Swagger UI: `http://localhost:8082/swagger-ui.html`

OpenAPI JSON: `http://localhost:8082/v3/api-docs`

## Implemented Endpoints & MCP Tools

### REST API
| Method | Path | Caller | Description |
|---|---|---|---|
| `POST` | `/internal/events/{eventId}/seats` | Catalog | Idempotently provision seats (`201` created, `200` already provisioned, `400` invalid) |
| `GET` | `/api/events/{eventId}/seats` | UI | List seats sorted naturally by row letter and seat number (`200`) |
| `GET` | `/api/events/{eventId}/availability` | UI | Return only seat counts (`total`, `available`, `held`, `sold`); use `/seats` for the map (`200`) |
| `POST` | `/internal/holds/status` | Booking | Return ordered JSON array of `SeatStatus` values for requested seat IDs (`200`, `400`, `404`) |
| `POST` | `/internal/holds` | Booking | Verify event is `PUBLISHED` in Catalog, then atomically hold seats (`200`, `400`, `404`, `409`, `503`) |
| `POST` | `/internal/holds/{bookingId}/confirm` | Booking | Confirm active unexpired holds and mark seats `SOLD` (`204`, `404`, `409`) |
| `DELETE` | `/internal/holds/{bookingId}` | Booking | Release active holds and return seats to `AVAILABLE` (`204`, idempotent) |
| `POST` | `/internal/holds/{bookingId}/refund` | Booking | Refund a confirmed hold and return sold seats to `AVAILABLE` (`204`, idempotent) |

### MCP Tools (`/mcp`)
All MCP tools are strictly read-only (`readOnlyHint = true`, `destructiveHint = false`). Hold creation, confirmation, and release are intentionally excluded per `docs/api-contracts/MCP.md`.

- `getAvailableSeats(eventId)` — Returns all `AVAILABLE` seats for an event.
- `checkSeatAvailability(eventId, seatIds)` — Returns ordered statuses (`AVAILABLE`, `HELD`, `SOLD`) for the given seat IDs.
- `getSeatDetails(seatId)` — Returns `SeatResponse` details for a single seat.

## Running Locally

The local application configuration connects to PostgreSQL on `localhost:5432`. To start only the Compose database from the repository root, run `docker compose up -d inventory-db`. It is published on host port `15433`; to use it from the locally run service, set `SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:15433/inventory_db`.

Run the service from its module directory:

```bash
cd inventory-service
mvn spring-boot:run
```