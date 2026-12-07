# MCP tool baseline (later AI phase)

MCP is a tool interface for the future AI Agent Service. It is not a replacement for REST and does not duplicate business logic. Each tool calls the owning service's application/service layer or its secured internal API.

## Catalog MCP tools — read only

- `searchEvents(query?, dateFrom?, dateTo?)`
- `getEventDetails(eventId)`

Implemented in `catalog-service` (T-013) as `EventMcpTools`. The Catalog service hosts an MCP server over Streamable HTTP at `http://localhost:8081/mcp` (Spring AI MCP server starter, protocol `STREAMABLE`). Both tools are marked read-only and call `EventService`, the same service layer as the REST API, so they follow the same rules: only `PUBLISHED` events are returned, and a draft or unknown event is reported as an error.

- `searchEvents`: all parameters are optional. `query` is a case-insensitive title match. `dateFrom` and `dateTo` are ISO date-time strings such as `2026-12-01T00:00:00`, inclusive. Returns a list of events (`id`, `createdBy`, `title`, `description`, `date`, `status`) ordered by date, soonest first. It is not paginated.
- `getEventDetails`: `eventId` is a UUID string. Returns one event.
- Invalid input (a bad UUID, a bad date, or `dateFrom` after `dateTo`) and an unknown or draft event are reported as errors, and the server keeps working.

The endpoint has no authentication until T-050. It exposes the same public data as `GET /api/events`, so do not route `/mcp` publicly before authentication exists. No write tools exist, and `tools/list` returns exactly these two tools. Verified manually with a JSON-RPC script (initialize, tools/list, tools/call); there is no automated test.

## Inventory MCP tools — read only

- `getAvailableSeats(eventId)`
- `checkSeatAvailability(eventId, seatIds)`
- `getSeatDetails(seatId)`

## Booking MCP tools — customer identity from the backend (ADR 0009)

Implemented in `booking-service` (T-035) as `BookingMcpTools`, served over Streamable HTTP at `http://localhost:8083/mcp`.

- `getMyBookings()` — no parameters. Returns the bookings of the current customer.
- `getBookingStatus(bookingId)` — returns one booking of the current customer.

The current customer is not a tool parameter. It is read from the MCP request metadata (`_meta.customerId`), which the agent fills from a verified identity. A call without it, or with a `customerId` only in the arguments, is an error. A booking that belongs to someone else is reported as `Booking not found`, exactly like a missing one. Both tools return a view (`id`, `status`, `eventId`, `totalCents`, `holdExpiresAt`) instead of the entity, and both are marked read-only.

Until service authentication exists (T-050), anyone who can reach `/mcp` can claim any identity, so this endpoint is for trusted local development only. The agent does not offer these tools to the model on any channel yet, because no channel has a verified customer identity (ADR 0009).

The `createBooking`, `payBooking`, and confirmation operations remain REST-only.

## AI Agent Service as MCP client

The AI Agent Service (T-062) is the MCP client. It connects to the Catalog server at `http://localhost:8081/mcp` (override with `CATALOG_MCP_URL`) and to the Inventory server at `http://localhost:8082/mcp` (override with `INVENTORY_MCP_URL`). Its chat client gets exactly five public tools: `searchEvents` and `getEventDetails` from Catalog, and `getAvailableSeats`, `checkSeatAvailability` and `getSeatDetails` from Inventory. They are the tools on `agent.tools.public-tools`, and a test checks that no other tool is visible to the model. `getAvailableSeats` returns every available seat of an event, so the system prompt tells the model to summarise long lists. The Booking connection comes with the rest of T-063 (customer tools, ADR 0009); until then the agent has no access to bookings.

## Prohibited tools

- No `payBooking`, `confirmPayment`, `simulatePayment`, or `refundBooking` tool.
- No direct Inventory hold tool for the agent; hold creation must go through Booking.
- No admin event mutation tools exposed to a customer agent.
- No cancellation of confirmed bookings until cancellation rules are defined.

The agent must run under the authenticated user's identity. Tool parameters and model output are untrusted; authorization and business validation are performed by the backend. MCP server handlers are components/tools, not ordinary Spring MVC `@RestController` endpoints.

## Agent as a client of Booking (T-063)

The AI Agent connects to the Booking MCP server on port 8083 over the same legacy STREAMABLE protocol as Catalog, only when the `booking` profile is active.

- Booking tools are hidden from the agent's default tools. Only the tools on `agent.tools.customer-tools` are offered, and only on a request with a verified customer identity.
- The agent sends the customer id as `_meta.customerId` on the tool call. Booking takes the identity only from there and ignores any id in the tool arguments (ADR 0009).
- A call without an identity must be refused by Booking.
- Booking MCP is trusted for local development only until service authentication exists (T-050).
