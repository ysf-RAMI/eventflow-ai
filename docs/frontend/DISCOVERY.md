# F00 — Discovery report

| | |
|---|---|
| **Repository** | `ysf-RAMI/eventflow-ai` |
| **Branch / commit** | `master` @ `034f4cfce4b04456a0dd94372fa7aa3072481410` (2026-12-07 23:21:59 +0000) |
| **Last commit** | `Merge pull request #76 from ysf-RAMI/feature/T-063-mcp-client-inventory` |
| **Audit date** | 2026-12-07 |
| **Scope** | Frontend audit only. No backend files changed. No builds, tests or runtime checks run. |

## 1. Headline finding

**There is no Angular application.** `frontend/angular-app/` contains exactly one file:

```
frontend/angular-app/README.md   (402 bytes, 5 lines)
```

Its full content states the client is *"planned"*, lists planned screens, names port `4200`, and ends: *"Not implemented in this repository baseline."*

This is not a "improve the existing frontend" task. F01 is a greenfield bootstrap. Every statement in the master plan that assumes an existing app to inspect, preserve or extend does not apply. Nothing exists to regress.

Consequence for planning: there is no existing Angular version, no lockfile, no CLI config, no routing, no design tokens, no components. Version selection is an open decision, not a discovery result.

## 2. Working-tree state (uncommitted)

```
 D AGENT_PROMPT.md                                  <- deleted, not staged
?? .perch/
?? catalog-service/src/main/resources/db/migration/V2__.sql.disabled
?? inventory-service/src/main/resources/db/migration/V3__.sql.disabled
?? payment-service/src/main/resources/db/migration/V2__.sql.disabled
?? start.ps1
```

`AGENT_PROMPT.md` is deleted in the working tree but present at `HEAD` (read via `git show HEAD:AGENT_PROMPT.md`). Its constraints were read from the committed version. **The deletion is uncommitted work I did not make and will not touch.** Flagging it because the master plan instructs the agent to read that file, and on disk it does not exist.

The three `.disabled` migrations are also untracked pre-existing work. Not touched.

## 3. Verified-in-code inventory

Everything below was read from source in this session. "Verified" here means *read in code*, never *observed running*.

### 3.1 Services present

| Service | Port | State |
|---|---|---|
| `catalog-service` | 8081 | Domain, REST, MCP tools, seat provisioning |
| `inventory-service` | 8082 | Seats, holds, scheduler, MCP tools |
| `booking-service` | 8083 | Booking orchestration, MCP tools |
| `payment-service` | 8084 | Simulator, internal routes only |
| `ai-agent-service` | 8085 | Chat, RAG, MCP client, Telegram |
| `api-gateway` | 8080 | Routing + JWT authorization |
| `discovery-service` | 8761 | Eureka |
| `config-server` | 8888 | Config |
| Keycloak | 8180 | Realm `eventflow` |
| **Angular** | **4200** | **Does not exist** |

### 3.2 Actual DTOs

```java
// catalog EventResponse
record EventResponse(UUID id, UUID createdBy, String title,
                     String description, LocalDateTime date, EventStatus status)

// inventory SeatResponse
record SeatResponse(UUID id, UUID eventId, String label, String section,
                    long priceCents, SeatStatus status)

// inventory AvailabilityResponse
record AvailabilityResponse(UUID eventId, long total, long available,
                            long held, long sold)

// booking CreateBookingRequest
record CreateBookingRequest(UUID eventId, List<BookingItemRequest> items)
record BookingItemRequest(UUID seatId, Long priceCents)
```

`SeatStatus`: `AVAILABLE`, `HELD`, `SOLD`.
`BookingStatus`: `PENDING`, `HELD`, `CONFIRMED`, `FAILED`, `EXPIRED`, `CANCELLED`.
`EventStatus`: `DRAFT`, `PUBLISHED` (+ `CANCELLED`/`COMPLETED` in domain, no route).

### 3.3 Actual booking response shape

`BookingController` returns the **JPA entity**, not a DTO:

```java
class Booking {
  UUID id; UUID customerId; UUID eventId; UUID inventoryHoldId;
  BookingStatus status; Long totalCents; Instant holdExpiresAt; Instant createdAt;
}
```

This leaks `customerId` and `inventoryHoldId` to the browser. Recorded as a gap; the frontend must simply not render or persist them.

## 4. Contradictions resolved

The master plan listed eight. Each is now resolved against code, not documentation.

### 4.1 Hold duration — RESOLVED, and both docs are wrong

- `inventory-service/application.yml`: `hold.duration: PT10M`
- `BookingService.createBooking`: `Instant expiresAt = Instant.now().plusSeconds(900);` → **15 minutes**

Booking *requests* 15 minutes and passes `expiresAt` to Inventory; Inventory's `PT10M` default is not what governs a booking-created hold. The authoritative value is `HoldResponse.expiresAt` returned by Inventory and stored on the Booking.

**Frontend rule:** never hardcode 10 or 15 minutes. Compute countdown as `holdExpiresAt - now`. If `holdExpiresAt` is absent, block payment and offer refresh.

### 4.2 Seat read access — RESOLVED: public

Three layers agree:
- Gateway: `GET /api/events/**` → `permitAll`
- Inventory service: `GET /api/events/*/seats`, `/availability` → `permitAll`
- Catalog service: `GET /api/events/**` → `permitAll`

**Guests can browse events, seats and availability without a token.** Authentication is required only for booking creation, lookup and cancellation. This is better than the REST baseline suggested and the frontend should use it: no sign-in wall before seat selection.

### 4.3 Refunds — RESOLVED: simulated refund exists

`BookingService.deleteBooking` on a `CONFIRMED` booking calls `paymentServiceRestClient.refund(...)` and `inventoryServiceRestClient.refundConfirmedHold(...)`, then sets `CANCELLED`. If the refund does not return `REFUNDED` it throws.

**Frontend rule:** cancellation of a confirmed booking is a *simulated* refund. Label it exactly that. Never say "money has been returned".

### 4.4 Admin draft reads — CONFIRMED GAP

`GET /api/events/{id}` returns `404` for drafts, identical to unknown ids (`CATALOG_REST.md` §4.3, and `EventService.getById` only returns published). There is no draft list route and no draft get route.

**Consequence:** an admin who creates a draft and reloads the page **cannot get back to it**. The draft is orphaned in the database with no API path to read, edit, publish or delete it.

This is the single most damaging admin gap. The frontend cannot paper over it. F05 must ship create-only with an explicit, honest limitation notice, and `GAPS.md` must carry a scoped proposal for `GET /api/admin/events` + draft-inclusive get.

### 4.5 AI route — CONFIRMED BLOCKED at two layers

- `api-gateway/application.yml` route table: **no route matches `/api/agent/chat`.** Requests fall to `anyExchange().authenticated()` and are not proxied anywhere.
- `ai-agent-service` has **no security configuration at all** — the endpoint is open on 8085, but 8085 is not published by Compose.

**Consequence:** AI chat is unreachable from a browser today. Not "needs a flag" — needs a gateway route plus an authorization decision. F06 is gated on backend work I must not do unilaterally.

### 4.6 Date semantics — CONFIRMED: no offset, no timezone

`Event.date` is `LocalDateTime`, stored as `event_date`, no offset, no conversion (`CATALOG_REST.md` §2). There is no timezone field anywhere in the model.

**Frontend rule:** render dates with an explicit timezone label supplied by runtime config. Do not silently treat as UTC or as browser-local. Until a business timezone is agreed, display the raw local date-time with a visible "local time" qualifier.

### 4.7 Currency — CONFIRMED: absent from the model

`EventResponse` has no currency. `priceCents` is a bare integer. Seat prices are random 100–1000 units × 100 (`REST.md`).

**Frontend rule:** no `$`, no `€`, no `MAD`. Format as a bare amount with a configurable unit label, defaulting to a neutral suffix. `GAPS.md` carries the decision.

### 4.8 Stale documentation found

`PROJECT_STATUS.md` line 54 says `createdBy` still comes from an `X-User-Id` placeholder header pending T-050. **This is stale.** `EventRestController.create` reads `jwt.getSubject()`:

```java
return eventService.create(
    UUID.fromString(Objects.requireNonNull(jwt.getSubject(), "JWT subject is required")),
    request);
```

`createdBy` is JWT-derived today. The frontend must never send a creator id.

## 5. New contradictions the master plan did not list

These are more consequential than several of the original eight.

### 5.1 CRITICAL — There is no two-step checkout

The master plan's entire P05 depends on: create hold → show countdown → user clicks "Confirm simulated payment" → `POST /api/bookings/{id}/confirm-payment`.

**That endpoint does not exist.** `BookingController` has no `confirm-payment` mapping.

`BookingService.createBooking` performs the whole chain synchronously in one request:

```
validate → check seat statuses → save PENDING → hold seats → save HELD
        → save items → simulate payment → confirm hold → save CONFIRMED
```

So `POST /api/bookings/create` **creates, holds, pays and confirms in a single call**. There is no user-facing moment where a booking sits in `HELD` awaiting payment.

**This reshapes the product.** The honest build is:

- Seat selection → review panel → one explicit "Reserve and confirm (demo payment)" action → result screen.
- No checkout page with a payment button, because there is nothing to pay *later*.
- No hold countdown as a decision deadline, because the hold is consumed inside the same request.

The master plan's P05 must be rewritten, not implemented as written. Implementing it as written would require inventing a backend endpoint, which is forbidden.

### 5.2 CRITICAL — Route names differ from the documented contract

| `REST.md` says | Code actually serves |
|---|---|
| `POST /api/bookings` | `POST /api/bookings/create` |
| `GET /api/bookings/me` | `GET /api/bookings` |
| `POST /api/bookings/{id}/confirm-payment` | **does not exist** |
| `GET /api/bookings/{id}` | `GET /api/bookings/{id}` ✓ |
| `DELETE /api/bookings/{id}` | `DELETE /api/bookings/{id}` ✓ |

The frontend must code to the code, not the doc. `API_MATRIX.md` records the real routes.

### 5.3 HIGH — Seat price is client-supplied and trusted

`CreateBookingRequest.items[].priceCents` comes from the browser. `BookingService` sums it directly into `totalCents`:

```java
if (itemRequest.priceCents() == null || itemRequest.priceCents() < 0) throw ...
totalCents += itemRequest.priceCents();
```

The server never re-reads the price from Inventory. A tampered client can book a 900-unit seat for 1 cent, and the payment simulator is charged that amount.

**This is a backend integrity defect, not a frontend one.** I will not fix it in the frontend and will not pretend the displayed total is authoritative. `GAPS.md` records it as the highest-priority backend item. The frontend must still send the true price from the seat list, and must treat the returned `totalCents` as the record of what was charged.

### 5.4 HIGH — Orphaned `HELD` bookings on payment failure

In `createBooking`, the booking is saved as `HELD` before payment. If `simulate(...)` throws (e.g. `503`), the `catch (RuntimeException)` releases the hold and rethrows, but the booking row is **never updated**. It stays `HELD` in the database with a released hold and no payment.

**Frontend consequence:** a failed create can still leave a booking visible in "My bookings" in `HELD` with no path forward (no confirm-payment endpoint exists to retry). The UI must treat `HELD` as a terminal-until-cancelled state and offer cancel, not retry.

### 5.5 MEDIUM — `ADMIN` is excluded from every customer route at the service layer

Controller-level: `@PreAuthorize("hasRole('CUSTOMER') and !hasRole('ADMIN')")` on all booking routes.

Gateway-level: `/api/bookings/**` → `hasRole("CUSTOMER")`, which an admin token with both roles satisfies.

So an admin passes the gateway and is rejected by the service with `403`. The master plan's "admin cannot use customer transactions" rule is **already enforced**, but the frontend must hide those affordances rather than let an admin discover the 403.

### 5.6 MEDIUM — No pagination anywhere

`GET /api/events` returns the full unpaginated result set, ordered by date. Client-side filtering/paging is only honest if the full set is loaded. The UI must not imply server pages.

### 5.7 LOW — `GET /api/bookings/event/{eventId}` exists but is undocumented in the frontend plan

Admin-only, returns all bookings for an event. Useful for a future admin view; out of core scope. Recorded, not built.

## 6. Authentication reality

`keycloak/realm-eventflow.json` contains exactly **one** client:

```
clientId=eventflow-swagger  publicClient=true
redirectUris=http://localhost:8080/swagger-ui/oauth2-redirect.html
webOrigins=http://localhost:8080
```

Realm roles: `CUSTOMER`, `ADMIN`. No users are seeded in the realm export.

**There is no SPA client.** Nothing accepts a redirect to `http://localhost:4200`. Until a public client with PKCE and the correct redirect URIs and web origins exists, **no browser can obtain a token**, and therefore no booking, cancellation or admin action can be performed by the frontend.

This is a hard blocker for F01's auth slice. It is a Keycloak realm change, which the master plan classifies as requiring approval. `GAPS.md` carries the exact proposed client definition.

Gateway CORS is already correct for the frontend:

```yaml
allowed-origins: ${FRONTEND_URL:http://localhost:4200}
allow-credentials: true
```

## 7. Competitor research — evidence collected

Method: live pages in the embedded browser, computed styles read via `getComputedStyle`, screenshots at 1568×980. Values below are **measured**, not remembered. Where a page was inaccessible, that is stated.

| Reference | Access | Measured evidence | Transferable | Rejected |
|---|---|---|---|---|
| **DICE** `dice.fm` | Full landing | Display type `Foggy` 106px / weight 400 / line-height 88px. Body `Favorit` 16px/22.4px. Cards 241×349 (≈2:3 portrait), `border-radius: 0`. CTA 38px tall, 0 radius, transparent bg. | Editorial scale contrast (106px display vs 16px body). Zero-radius discipline. Portrait event artwork. Date+title+venue+price in one compact meta line. | Music personalisation, artist following, resale. |
| **Luma** `luma.com` | Full landing | H1 80px / weight 500 / line-height 73.6px / letter-spacing **-0.8px**. System sans stack. Primary CTA 45px tall, `border-radius: 100px`, white on near-black. Cards 226–228 wide, `border-radius: 11–12px`, `box-shadow: none`. Secondary "Discover Events" is a plain 16px text link with arrow. | Negative tracking on large type. One filled pill CTA + one quiet text link. Flat cards, no shadow. | Cover-image upload, calendars, guest lists (no API). |
| **Ticketmaster** help | Full article | Interactive seat map: seats are individually selectable; **selection is explicitly not a reservation until the system confirms it**; a side panel holds the selection; a legend distinguishes states. | The core rule: local selection ≠ held. Legend with distinct states. Persistent selection summary panel. | Real venue maps, dynamic pricing, presale queues, virtual waiting room. |
| **Hi.Events** `hi.events` | Full landing | Admin-first marketing surface; order and event management framed as a dense operational tool, not a consumer storefront. | Separation of admin shell from consumer shell. Operational clarity over decoration. | Real payments, scanning, organiser teams. |
| **Linear** `linear.app` | Full landing | Dense left rail navigation, content column, right properties panel. Compact control heights. Calm monochrome surface with one accent. | Admin shell geometry: ~220px rail + main + optional right panel. Compact 36px controls. Restrained accent. | Issue-management complexity, keyboard-shortcut sprawl. |
| **Claude** `claude.ai` | **Landing only — authenticated chat surface NOT accessible** | Redirected to `/login`. Only the marketing/login surface was observable: centred single-column layout, one composer entry point, quiet neutral palette. | Quiet single-column assistant, one composer, low visual noise, explicit plan/limitation copy. | Streaming, history, tool traces (none observable, none claimed). |

**Honest limitation:** the Claude chat UI could not be inspected behind authentication. I did not bypass it. Any claim about Claude's in-product transcript, citation chips or composer behaviour would be invented, so none is made. The assistant design in `DESIGN.md` is derived from the *measured* patterns above plus the actual `POST /api/agent/chat` contract, not from an unobserved Claude screen.

Screenshots were not saved to the repository: the pages are third-party and their imagery is protected. Measurements and pattern notes are recorded here instead.

## 8. What the frontend can actually do today

| Capability | Status | Basis |
|---|---|---|
| Browse published events | **Available** | Public GET, verified in code |
| Search by title/date | **Available** | `q`, `dateFrom`, `dateTo` |
| View event detail | **Available** | Public GET |
| View seats + availability | **Available to guests** | Public GET |
| Sign in | **BLOCKED** | No SPA client in realm |
| Create booking | **Blocked by auth**; single-call semantics | Route exists, needs token |
| View my bookings | **Blocked by auth** | Route exists |
| Cancel booking | **Blocked by auth** | Route exists |
| Admin create/publish/delete | **Blocked by auth** + no draft read | Routes exist |
| Admin draft list/edit | **BLOCKED** | No API |
| AI chat | **BLOCKED** | No gateway route |
| Real payment | **Out of scope** | Simulator only |

## 9. F00 exit condition

- No invented API: every route in `API_MATRIX.md` was read from a controller in this session.
- Gate list documented: `GAPS.md`.
- Design decisions documented: `DESIGN.md` + `tokens.json`.
- Research evidence recorded with measured values and stated limitations.

**Not done, and not claimed:** no `npm install`, no Angular scaffold, no build, no test, no runtime call to any service. Nothing in this repository has been executed.
