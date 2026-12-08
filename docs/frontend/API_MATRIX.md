# API contract matrix — verified against source

Every row was read from a controller or config file in this repository on 2026-12-07. Nothing here is copied from `REST.md` without checking the code first. Where the doc and the code disagree, **the code wins** and the disagreement is recorded.

Legend for **Verified**: `code` = read in source this session · `doc` = documented only · `runtime` = observed running (none in this session).

## Base

| | |
|---|---|
| Gateway | `http://localhost:8080` |
| CORS origin | `${FRONTEND_URL:http://localhost:4200}`, credentials allowed |
| Auth | Keycloak realm `eventflow`, issuer `http://localhost:8180/realms/eventflow` |
| Content type | `application/json`; errors `application/problem+json` (RFC 7807) |
| IDs | UUID |
| Dates | `LocalDateTime`, ISO `yyyy-MM-dd'T'HH:mm:ss`, **no offset** |

## Catalog — `/api/events`

Source: `catalog-service/.../controller/rest/EventRestController.java`

| Method | Path | Gateway rule | Service rule | Verified |
|---|---|---|---|---|
| `GET` | `/api/events?q=&dateFrom=&dateTo=` | `permitAll` | none | code |
| `GET` | `/api/events/{id}` | `permitAll` | none | code |
| `POST` | `/api/events` | `hasRole('ADMIN')` | `@PreAuthorize hasRole('ADMIN')` | code |
| `PUT` | `/api/events/{id}` | `hasRole('ADMIN')` | `@PreAuthorize hasRole('ADMIN')` | code |
| `POST` | `/api/events/{id}/publish` | `hasRole('ADMIN')` | `@PreAuthorize hasRole('ADMIN')` | code |
| `DELETE` | `/api/events/{id}` | `hasRole('ADMIN')` | `@PreAuthorize hasRole('ADMIN')` | code |

**Request — create/update**
```json
{ "title": "string, 1..200, required",
  "description": "string|null, optional",
  "date": "2026-12-01T20:00:00" }
```
`createdBy` is **not** accepted from the client — taken from `jwt.getSubject()`.

**Response — `EventResponse`**
```json
{ "id": "uuid", "createdBy": "uuid", "title": "string",
  "description": "string|null", "date": "2026-12-01T20:00:00",
  "status": "DRAFT|PUBLISHED" }
```

**Search semantics**
- `q` — case-insensitive substring on `title`, trimmed.
- `dateFrom` / `dateTo` — inclusive `LocalDateTime`. `dateFrom > dateTo` → `400`.
- All optional, combined with AND. **Unpaginated**, ordered by `date` ascending.
- Returns `PUBLISHED` only. No matches → `[]`.

**Errors**

| Condition | Status |
|---|---|
| Blank/missing title, >200 chars, missing date, unreadable body | `400` |
| `dateFrom` after `dateTo`, unparsable date | `400` |
| Malformed UUID | `400` |
| Unknown id **or draft** | `404` |
| `PUT`/publish/`DELETE` on non-`DRAFT` | `400` |
| Publish with Inventory down/timeout/reject | `503`, event stays `DRAFT` |
| Missing/invalid token on protected route | `401` |
| Valid token, no `ADMIN` | `403` |

**Critical for the frontend:** a draft is `404`, indistinguishable from unknown. There is no draft read path. See `GAPS.md` G-01.

**Publish side effect:** generates 70–100 seats, section `GENERAL`, labels `A1..A10` per row, price `100..1000` units × 100 = `priceCents`, seeded from event id (deterministic on retry). Sent to Inventory before status flips. Admin cannot choose layout or price.

## Inventory — seats

Source: `inventory-service/.../controllerRest/InventoryRestController.java`

| Method | Path | Gateway rule | Service rule | Verified |
|---|---|---|---|---|
| `GET` | `/api/events/{eventId}/seats` | `permitAll` | `permitAll` | code |
| `GET` | `/api/events/{eventId}/availability` | `permitAll` | `permitAll` | code |

**Response — `SeatResponse[]`**
```json
{ "id": "uuid", "eventId": "uuid", "label": "A1",
  "section": "GENERAL", "priceCents": 45000, "status": "AVAILABLE|HELD|SOLD" }
```

**Response — `AvailabilityResponse`**
```json
{ "eventId": "uuid", "total": 87, "available": 80, "held": 4, "sold": 3 }
```

**Guest access is confirmed at all three layers.** No token needed to browse seats.

Routing note: the gateway matches `/api/events/*/seats` and `/api/events/*/availability` **before** the broader `/api/events/**` catalog route. Order matters; do not reorder.

## Booking — `/api/bookings`

Source: `booking-service/.../controllerRest/BookingController.java`

**This is where the documentation is wrong. Code is authoritative.**

| Method | **Actual path** | `REST.md` claims | Gateway | Service | Verified |
|---|---|---|---|---|---|
| `GET` | `/api/bookings` | `/api/bookings/me` | `hasRole('CUSTOMER')` | `CUSTOMER and !ADMIN` | code |
| `POST` | `/api/bookings/create` | `/api/bookings` | `hasRole('CUSTOMER')` | `CUSTOMER and !ADMIN` | code |
| `GET` | `/api/bookings/{bookingId}` | same | `hasRole('CUSTOMER')` | `CUSTOMER and !ADMIN` | code |
| `DELETE` | `/api/bookings/{bookingId}` | same | `hasRole('CUSTOMER')` | `CUSTOMER and !ADMIN` | code |
| `GET` | `/api/bookings/event/{eventId}` | not documented | `hasRole('ADMIN')` | `hasRole('ADMIN')` | code |
| `POST` | `/api/bookings/{bookingId}/confirm-payment` | documented | — | **DOES NOT EXIST** | code |

**Create request**
```json
{ "eventId": "uuid",
  "items": [ { "seatId": "uuid", "priceCents": 45000 } ] }
```

**Response — raw `Booking` entity (not a DTO)**
```json
{ "id": "uuid", "customerId": "uuid", "eventId": "uuid",
  "inventoryHoldId": "uuid|null", "status": "HELD|CONFIRMED|FAILED|CANCELLED|...",
  "totalCents": 45000, "holdExpiresAt": "2026-12-07T23:59:59Z",
  "createdAt": "2026-12-07T23:44:59Z" }
```
`customerId` and `inventoryHoldId` are leaked to the browser. **Never render, log or persist them.**

**Create is a single atomic chain** (verified in `BookingService.createBooking`):
```
validate → POST /internal/holds/status → save PENDING
        → POST /internal/holds (expiresAt = now + 900s)
        → save HELD → save items
        → POST /internal/payments/simulate
        → on SUCCEEDED: POST /internal/holds/{id}/confirm → save CONFIRMED
        → on not SUCCEEDED: DELETE /internal/holds/{id} → save FAILED
```
There is **no intermediate user-facing payment step**. See `GAPS.md` G-02.

**Create errors**

| Condition | Status | Body |
|---|---|---|
| `eventId` null, items empty, seatId null, price null/negative, duplicate seats | `400` | framework |
| Seat not in event | `404` | `SeatSelectionNotFoundException` |
| Any seat not `AVAILABLE` | `409` | `SeatUnavailableException` |
| Hold race lost | `409` | `SeatUnavailableException` |
| Payment service down | `503` (propagated) | — |
| Booking not found / not owner | `404` | `BookingNotFoundException` |

**Ownership:** a booking belonging to another customer returns `404`, not `403`. Deliberate; do not reveal existence.

**Cancel semantics** (`deleteBooking`)
- `CONFIRMED` → refund payment → release sold seats → `CANCELLED`. If refund is not `REFUNDED`, throws.
- `HELD` with a hold id → release hold → `CANCELLED`.
- Already `CANCELLED` → no-op, `204`.
- Other states → status set to `CANCELLED` with no side effects.

## Payment — internal only

`/internal/**` is `denyAll` at the gateway. The browser can never reach it. Listed for completeness only.

## AI Agent — `/api/agent/chat`

Source: `ai-agent-service/src/main/resources/application.yml`, `api-gateway/src/main/resources/application.yml`

| Item | Reality |
|---|---|
| Gateway route | **NONE.** No predicate matches `/api/agent/chat`. |
| Gateway fallback | `anyExchange().authenticated()` — not proxied to any service |
| Service security | **No security config in `ai-agent-service`** |
| Service port | 8085, not published by Compose |

**Verdict: unreachable from a browser.** See `GAPS.md` G-03.

**Contract (for when it is routed)**
```json
// request
{ "message": "string, not blank, <= 2000 chars" }

// 200
{ "reply": "string",
  "sources": [ { "number": 1, "source": "seat-holds.md",
                 "section": "How long a hold lasts" } ] }
```
- `400` blank or >2000 chars.
- `503` model unavailable (RFC 7807).
- `429` rate limited, `Retry-After: <seconds>`, 10 req/min per client address.
- **Stateless.** No conversation history, no streaming, no structured cards, no tool traces.
- Tools the model can reach: `searchEvents`, `getEventDetails`, `getAvailableSeats`, `checkSeatAvailability`, `getSeatDetails`. Customer tools exist but no channel supplies a verified identity, so they are never offered.
- No payment, hold, cancel or admin mutation tools exist.

## Frontend integration rules derived from this matrix

1. **Code paths, not doc paths.** `POST /api/bookings/create`, `GET /api/bookings`.
2. **Never send** `customerId`, `createdBy`, or any identity field. Server derives them.
3. **`priceCents` must be sent** (the contract requires it) but is not trustworthy — see G-04.
4. **Never hardcode hold duration.** Use `holdExpiresAt` from the response.
5. **No confirm-payment call.** It does not exist.
6. **Draft = 404.** No admin draft recovery is possible.
7. **AI is off.** Do not ship a chat entry point that cannot work.
8. **Guests can browse seats.** Do not gate seat viewing behind login.
9. **`404` on a booking means "not yours or not there".** Do not distinguish.
10. **Unpaginated lists.** Client-side filtering only with the complete set.
