# REST interface baseline

These routes are the agreed MVP contract baseline. Exact request/response records and validation annotations will be added when each service is implemented. Internal routes must not be exposed directly to untrusted clients; use service authentication/network policy in addition to user JWT authorization.

## Catalog Service — port 8081

| Method | Route | Access | Purpose |
|---|---|---|---|
| POST | `/api/events` | ADMIN | Create draft event |
| GET | `/api/events` | Public read (published events only; admin draft visibility TBD) | Search published events |
| GET | `/api/events/{eventId}` | Public read (published events only; admin draft visibility TBD) | Published event details |
| PUT | `/api/events/{eventId}` | ADMIN | Update draft event |
| POST | `/api/events/{eventId}/publish` | ADMIN | Publish event and provision its seats |
| DELETE | `/api/events/{eventId}` | ADMIN | Delete draft event |

Event fields: `id`, `createdBy`, `title`, `description`, `date`, `status`. `date` is represented as `LocalDateTime` and stored as `event_date`.

Detailed contract: [CATALOG_REST.md](CATALOG_REST.md).

Seat provisioning on publish: `publish` generates the event's seats and sends them to Inventory (`POST /internal/events/{eventId}/seats`) before changing the status. The count is a random whole number from 70 to 100 (inclusive). Each seat gets a random price from 100 to 1000 currency units, stored as `priceCents` (units × 100). Seats are in section `GENERAL` with labels `A1`, `A2`, … in rows of 10. The random generator is seeded from the event id, so retrying publish sends identical seats and prices. The status changes to `PUBLISHED` only after Inventory confirms. If Inventory is unavailable, times out or fails, `publish` returns `503` and the event stays `DRAFT`.


## Inventory Service — port 8082

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/api/events/{eventId}/seats` | Authenticated | List seats |
| GET | `/api/events/{eventId}/availability` | Authenticated | Seat counts by status (no seat map) |
| POST | `/internal/events/{eventId}/seats` | Catalog service only | Provision generated seats when an event is published (idempotent) |
| POST | `/internal/holds/status` | Booking service only | Return the current status for requested seat IDs |
| POST | `/internal/holds` | Booking service only | Atomically hold multiple seats and return prices and expiry |
| POST | `/internal/holds/{bookingId}/confirm` | Booking service only | Confirm active hold; seats become SOLD |
| DELETE | `/internal/holds/{bookingId}` | Booking service only | Release active holds for booking |
| POST | `/internal/holds/{bookingId}/refund` | Booking service only | Release SOLD seats for a refunded confirmed booking |

`POST /internal/holds/status` request concept: `eventId`, `seatIds`. The response contains one
status for each requested seat. Booking proceeds only when every status is `AVAILABLE`.

`POST /internal/holds` request concept: `bookingId`, `eventId`, `seatIds`, and `expiresAt`.
Response concept: `bookingId`, a generated `holdId`, held seat details (`seatId`, `label`,
`priceCents`), and the authoritative `expiresAt`.

Booking stores only the returned `holdId` and price snapshots. Inventory owns the seat rows and
performs `AVAILABLE → HELD → SOLD` or `HELD → AVAILABLE` transitions.

`POST /internal/events/{eventId}/seats` request concept: `seats`, a list of `{ label, section, priceCents }`. Inventory creates all seats in one transaction as `AVAILABLE`. If the event already has seats, nothing changes and the call succeeds with `200`, so retrying publish is safe; a first provisioning returns `201`. Invalid input (empty list, duplicate labels, negative price) returns `400`. This route does not check the event status, because Catalog calls it before changing the status to `PUBLISHED`. Admins no longer create, update or delete seats through the API; Catalog is the only seat source.

Event check on holds: before creating a hold, Inventory calls Catalog `GET /api/events/{eventId}` and rejects the hold if the event is not found (that is, not `PUBLISHED`). The check runs before the hold transaction starts and uses bounded timeouts, so it does not extend database locks. If Catalog is unavailable, the hold request returns `503`.

## Booking Service — port 8083

| Method | Route | Access | Purpose |
|---|---|---|---|
| POST | `/api/bookings` | CUSTOMER | Create booking and request Inventory hold |
| GET | `/api/bookings/me` | CUSTOMER | List current customer's bookings |
| GET | `/api/bookings/{bookingId}` | Owner / ADMIN | Get booking details |
| POST | `/api/bookings/{bookingId}/confirm-payment` | Owner / CUSTOMER | Explicitly confirm simulated payment |
| DELETE | `/api/bookings/{bookingId}` | Owner / CUSTOMER | Cancel a booking; confirmed bookings are refunded and their seats released |

The customer ID is derived from the authenticated Keycloak JWT subject, never accepted from the request body.

## Payment Service — port 8084

| Method | Route | Access | Purpose |
|---|---|---|---|
| POST | `/internal/payments/simulate` | Booking service only | Create or return the single simulated result for a booking |
| GET | `/internal/payments/by-booking/{bookingId}` | Booking service only | Retrieve the simulation result |
| POST | `/internal/payments/refund/{bookingId}` | Booking service only | Refund a successful simulated payment (idempotent) |

The payment simulator does not connect to a real provider and does not move money. One unique payment record is allowed per booking. A successful simulated payment can transition to `REFUNDED`; repeating the refund is safe. The simulator's success/failure mode is controlled by server-side configuration/test profile, not by an untrusted customer request.

## AI Agent Service — port 8085

| Method | Route | Access | Purpose |
|---|---|---|---|
| POST | `/api/agent/chat` | Open for now (authentication arrives with T-050) | Send one message and get the assistant's reply |

Request: `{ "message": "text" }`. The message must not be blank and is limited to 2000 characters. Response `200`: `{ "reply": "text", "sources": [ { "number": 1, "source": "seat-holds.md", "section": "How long a hold lasts" } ] }`. An invalid request returns `400`. If the language model is unavailable, times out or rejects the call, the endpoint returns `503` with an RFC 7807 body. The endpoint keeps no conversation history. It can read published events through Catalog's MCP tools (T-062); it has no access to seats or bookings yet. Policy questions are answered from indexed policy documents (T-065), and `sources` lists the policy chunks the reply cited; it is empty when the reply cites none.

## Error handling baseline

- `400`: invalid request or invalid state transition.
- `401`: missing/invalid authentication.
- `403`: authenticated user lacks permission or does not own the booking.
- `404`: resource not found.
- `409`: seat/hold conflict or booking state conflict.
- `503`: dependent service unavailable or timed out.

All inter-service calls require bounded connect/read timeouts. Retries must be limited and used only for idempotent operations.

### Payment implementation details (T-041 / T-042)

POST `/internal/payments/simulate` requires `{ "bookingId": "UUID", "amountCents": 15000 }`.
It returns HTTP 200 and `{ id, bookingId, amountCents, status, createdAt }`.
Missing fields, malformed UUIDs or negative amounts return 400. Zero is allowed.
Identical retries return the original stored result. A different amount for an
existing booking returns 409; the existing result is unchanged. Concurrent
requests are deduplicated using the unique booking_id database constraint.
GET returns the same response, or 404 if the booking has no payment.
`PAYMENT_SIMULATION_RESULT` selects SUCCEEDED (default) or FAILED on the server.
These routes are implemented; service authentication is still pending and they
must remain restricted to trusted local development until it is integrated.

## Rate limiting (T-066)

`POST /api/agent/chat` is limited per client address (default 10 requests per minute). Above the limit the
service answers before any model call:

```
HTTP/1.1 429 Too Many Requests
Retry-After: 42
Content-Type: application/problem+json

{"type":"about:blank","title":"Too Many Requests","status":429,
 "detail":"Too many messages, please wait before sending another"}
```

`Retry-After` is the number of seconds until the client can send again.
