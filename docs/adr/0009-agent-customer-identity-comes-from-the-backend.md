# ADR 0009: The customer identity for agent tools comes from the backend

Status: Proposed — 5 December 2026 (needs the agreement of the Booking owner).

## Context

ADR 0003 says the agent uses allowlisted tools under the authenticated customer's identity, and ADR 0005 says a Telegram chat is not a customer. The Booking service already exposes two MCP tools, and they do not follow this:

- `getMyBookings(customerId)` takes the customer id as a tool parameter. The model chooses it, so anyone can ask for another customer's bookings by typing an id.
- `getBookingStatus(bookingId)` does not check who owns the booking.
- Both return the raw `Booking` entity, including `customerId`, `inventoryHoldId`, `holdExpiresAt` and `totalCents`, which the model does not need.

There is no authentication yet (T-050), so neither the web chat nor Telegram has a verified customer.

## Decision

- A customer-specific tool has no `customerId` parameter. The Booking server reads the customer id from the MCP request metadata (`_meta`). The agent fills that metadata from a verified identity that the backend holds, using Spring AI's tool context. The model never sees it and cannot change it.
- The agent offers customer tools to the model only on a request that has a verified identity. Today no channel has one, so the model gets only the public Catalog tools (ADR 0008).
- The Booking server checks ownership. A booking that belongs to someone else is reported as not found, so its existence is not revealed.
- Booking MCP tools return small view objects (`id`, `status`, `eventId`, `totalCents`, `holdExpiresAt`), not entities.
- Until service-to-service authentication exists (T-050), anyone who can reach Booking's `/mcp` endpoint can claim any identity in the metadata. The endpoint is for trusted local development only and must not be exposed, the same rule as the Payment simulation routes.
- The Booking MCP server uses Streamable HTTP like Catalog, on port 8083 (the README value, not Catalog's 8081). The Spring AI version of the client and the servers must be compatible; this is checked with a connection test.

## Alternatives considered

- Keep `customerId` as a parameter and tell the model in the prompt to use only the current customer. Rejected: the prompt is not a security boundary (ADR 0008).
- One MCP connection per customer. Rejected: heavy, and the identity still has to come from the backend.

## Consequences

- The two existing Booking tools change shape. Anything that calls `getMyBookings` with a `customerId` must be updated.
- The web chat gets an identity when T-050 provides a JWT subject. Telegram needs the chat-to-customer linking that ADR 0005 asks for. Until then customer tools stay hidden on both.
- The metadata approach is only as strong as the trust between the agent and Booking. It becomes safe to expose only with service authentication.
- `docs/api-contracts/MCP.md` must describe the new tool shapes.
- The agent memory feature, planned as ADR 0009, becomes ADR 0010.
