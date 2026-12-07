# Project status — architecture handoff

## Scope of this handoff

This branch contains the corrected architecture, database, and core domain/persistence baseline for EventFlow AI. It is not a claim that every REST adapter or end-to-end workflow is implemented or executable.

## Approved MVP decisions

- Catalog, Inventory, Booking, and Payment are separate services.
- Each core service owns one PostgreSQL database.
- Inter-service communication is synchronous REST.
- Booking orchestrates the reservation workflow.
- Payment is a simulation only; no real provider and no refund workflow.
- Notification is deferred.
- RabbitMQ, Kafka, Outbox, Inbox, and AsyncAPI are excluded from the MVP.
- Keycloak owns users, credentials, and `CUSTOMER` / `ADMIN` roles.
- DTOs are Java records; JPA entities are regular classes.
- REST controllers and MCP tools are separate; MCP is a later AI integration.
- GraphQL is future scope.
- No Customer/Admin/Role JPA entities and no cross-service JPA relationships.

## Current repository baseline

- Inventory has the Seat and SeatHold domain models, repositories, migrations, and PostgreSQL configuration.
- Catalog has the Event domain model, repository, application skeleton, migration, and PostgreSQL configuration.
- Booking has the Booking and BookingItem domain models, repositories, application skeleton, migration, and PostgreSQL configuration.
- Payment has the Payment domain model, repository, application skeleton, migration, and PostgreSQL configuration.
- API Gateway, Angular, AI Agent, and Notification are planned/deferred components.

## Tests and verification

No new tests are created as part of this handoff. No tests, Maven build, Docker startup, Flyway execution, or end-to-end flow are run as part of this handoff. Existing test files are preserved unchanged. Do not describe the repository as fully compiled, tested, or production-ready.

Testing and runtime verification belong to a later, explicitly approved QA phase.

## Next implementation phase

1. Review the UML `.mmd` files and `docs/classes/CLASS_DESIGN.md`.
2. Compare each SQL migration with its class design.
3. Implement one service at a time.
4. Keep service ownership and REST contracts aligned.
5. Do not add deferred technologies or features without an explicit architecture decision.

## Payment implementation follow-up (T-041 / T-042)

Payment now includes its DTO records, deterministic simulator, application service
and internal REST controller. Duplicate booking requests return the stored result;
conflicting amounts return 409. PostgreSQL keeps one row per booking when requests arrive together. No schema changes were needed. Booking integration and internal endpoint
authentication remain pending. This update does not establish end-to-end readiness.


## Catalog implementation follow-up (T-012)

Catalog now includes Event update/delete rules, DTO records, a title and date-range search query, `EventService`, `EventRestController` and error handling. The six REST routes were verified manually with curl against a local PostgreSQL; no automated tests were added. The detailed contract is `docs/api-contracts/CATALOG_REST.md`. `ADMIN` enforcement and the real `createdBy` source (Keycloak JWT) are pending with T-050; until then `X-User-Id` is a placeholder header. MCP tools (T-013) were pending at that point (see the T-013 section below). No schema changes were needed. This update does not establish end-to-end readiness.

## Catalog–Inventory seat provisioning (design change)

The team decided that Catalog generates an event's seats and prices when the event is published and sends them to Inventory (`POST /internal/events/{eventId}/seats`), and that Inventory checks the event is published before opening a hold. Admin seat management in Inventory is removed. See `docs/adr/0004-catalog-provisions-seats-on-publish.md`. SRS FR-011, `REST.md`, `CLASS_DESIGN.md` and `BACKLOG.md` (T-014, T-025, T-026) are updated.The Catalog side is implemented in T-014 (below); Inventory's side (T-025, T-026) is pending. This update does not establish end-to-end readiness.

## Catalog implementation follow-up (T-014)

Catalog generates an event's seats and prices on publish and sends them to Inventory through an OpenFeign client (`POST /internal/events/{eventId}/seats`, 2 second connect timeout, 30 second read timeout, no retries). If provisioning fails, `publish` returns `503` and the event stays `DRAFT`. This was verified manually against a fake Inventory server and the real Compose Inventory service. Inventory's provisioning endpoint is implemented; automated integration tests remain deferred.

## Catalog implementation follow-up (T-013)

Catalog now hosts read-only MCP tools (`searchEvents`, `getEventDetails`) at `/mcp`, using the Spring AI MCP server starter over Streamable HTTP. The tools call `EventService` and return published events only. To use the starter, Catalog was upgraded to Spring Boot 4.1.2 and Spring Cloud 2025.1.5, the same versions Booking uses; the existing REST and seat-provisioning checks were rerun and passed after the upgrade. A JSON-RPC script verified the tool list, searches, details and error cases; no automated tests were added. The `/mcp` endpoint has no authentication until T-050. The Inventory and Booking MCP tools are not implemented. This update does not establish end-to-end readiness.


## AI Agent skeleton (T-060)

`ai-agent-service` now exists as a Spring Boot 4.1 skeleton on port 8085 with its own `ai_db` (PostgreSQL 16 with pgvector, port 5436). Flyway applies one migration that installs the `vector` extension. Verified manually: the application starts, health is UP, and the extension is installed. There are no endpoints, LLM calls, tools or tests yet. Groq is the agreed LLM provider (ADR 0005); linking a Telegram chat to a customer is not designed yet. This update does not establish end-to-end readiness.

## AI Agent chat endpoint (T-061)

`ai-agent-service` now answers `POST /api/agent/chat` through a Groq model using Spring AI 2.0.2. The default model is `openai/gpt-oss-120b` (Groq retired `llama-3.3-70b-versatile` on 16 August 2026). The API key comes from the `GROQ_API_KEY` environment variable and is not committed. A blank message or one over 2000 characters returns `400`, and a model failure returns `503`. Four automated tests pass: a real Groq chat request, the two validation cases, and a simulated model failure. The real-request test needs a Groq API key. The endpoint has no authentication, conversation history or tools yet. This update does not establish end-to-end readiness.

## AI Agent MCP client (T-062)

`ai-agent-service` now connects to Catalog's MCP server (`http://localhost:8081/mcp`, Streamable HTTP, URL set by `CATALOG_MCP_URL`) with the Spring AI MCP client starter and gives the chat client the `searchEvents` and `getEventDetails` tools, so the agent answers event questions from published Catalog data. The system prompt includes today's date and tells the model not to invent events. Groq rejects `reasoning_content` when it is sent back with a tool call, so `spring.ai.openai.chat.replay-reasoning-content` is `false`. Verified manually with real Groq requests (an events question, an unknown event, a booking request that the agent declines) and by two integration tests that are skipped when Catalog is not running; six tests pass. The service expects Catalog to be running at startup; startup with Catalog stopped has not been tested. Inventory and Booking tools, a tool allowlist and authentication are not done. This update does not establish end-to-end readiness.

## AI Agent policy RAG (T-065)

`ai-agent-service` now answers policy questions from three markdown documents (seat holds, payment and confirmation, cancellations and refunds) written from the SRS. Embeddings are computed locally with the ONNX `all-MiniLM-L6-v2` model (384 dimensions) because testing found no embedding model on the project's Groq key (ADR 0006). A Flyway migration (`V2`) creates the `vector_store` table; at startup the documents are split into one chunk per section, embedded and stored, replacing the previous chunks. For each chat message the service retrieves up to 3 chunks above a similarity threshold (`0.45`), gives them to the model and returns the chunks the reply cited as `sources`. Verified manually with real requests (hold duration, refunds, paying for a booking, and an events question that retrieves nothing) and by 17 automated tests; the policy-question test makes a real Groq call. The embedding model is downloaded from GitHub at each start, so the service needs internet access. The threshold margin is small and has only been checked against a few questions. Telegram, the Inventory and Booking tools and the safety checks are not done. This update does not establish end-to-end readiness.

## AI Agent Telegram channel (T-064)

`ai-agent-service` can now answer on Telegram. A small client calls the Bot API (`getUpdates` and `sendMessage`) with Spring's `RestClient`, a polling loop long-polls Telegram on its own thread, and a handler answers text messages in private chats through the same chat service as the web chat, so the bot uses the Catalog event tools and the policy documents (ADR 0007). `/start` returns a welcome message; groups and non-text updates are ignored; messages over 2000 characters are refused; replies are shortened to Telegram's 4096-character limit. The channel is off unless `TELEGRAM_ENABLED=true` and `TELEGRAM_BOT_TOKEN` is set, and the service refuses to start if it is enabled without a token. The token is masked in error messages, including its URL-encoded form; the tests found that the first version of the masking missed the encoded form. Verified by 31 automated tests (the Telegram ones need no network) and manually with a real bot in a private chat: `/start`, an events question, a policy question and a booking request that the bot declines. A Telegram chat is not linked to a customer, so there are no bookings or other customer-specific tools. Rate limiting and a tool allowlist were added afterwards (T-066). Replies are plain text, so citation markers and `**bold**` appear literally. This update does not establish end-to-end readiness.

Safety baseline (ADR 0008): `ai-agent-service` now limits how much each client can use the agent. A fixed-window rate limiter kept in memory allows 10 messages per minute per client (`agent.rate-limit`). The web chat answers `429` with `Retry-After`, and a Telegram chat gets a short message; neither calls the model, and `/start` and too-long messages are not counted. The model also only sees the tools on a deny-by-default allowlist (`agent.tools.public-tools`: `searchEvents` and `getEventDetails`), and the service refuses to start if the list contains a payment or refund tool. Verified by 53 automated tests, including wiring tests that check which tools the model can see; the limit has not yet been checked by hand against the real bot. Known limits: the limiter resets on restart, is not shared between instances, and the web key is the caller's TCP address, so clients behind the API gateway would share one counter. One allowlist is shared by both channels until customer tools (T-063) need per-channel lists. This update does not establish end-to-end readiness.




### `inventory-service` (Port `8082`) — Implemented (Manually Verified)

All planned backlog tasks for `inventory-service` (**T-020** through **T-026**) have been implemented and merged:

- **T-020 & T-021 (Database & Domain):** PostgreSQL schema (`event_seat`, `seat_hold` with partial unique active-hold index) managed by Flyway (`V1`, `V2`); `Seat` and `SeatHold` domain state machines verified via `SeatTest`.
- **T-025 (Seat Provisioning):** `POST /internal/events/{eventId}/seats` implemented idempotently (`201` / `200`) and verified manually with PostgreSQL and `catalog-service` publish.
- **T-022 (Seat Queries & Hold Lifecycle):** `GET /api/events/{eventId}/seats`, `GET /api/events/{eventId}/availability`, `POST /internal/holds/status`, `POST /internal/holds`, `POST /internal/holds/{bookingId}/confirm`, and `DELETE /internal/holds/{bookingId}` implemented with pessimistic row locking (`ORDER BY id`) and verified manually against PostgreSQL.
- **T-023 (Automated Hold Expiry):** `HoldExpiryScheduler` (`@Scheduled`, default `PT10M` hold duration, `PT30S` sweep interval) implemented and verified manually against PostgreSQL.
- **T-026 (Published-Event Verification):** `CatalogClient` (Spring Cloud OpenFeign) checks `GET /api/events/{eventId}` outside the hold transaction; verified manually (`200` for `PUBLISHED`, `404` for `DRAFT`/unknown, `503` when Catalog is unavailable).
- **T-024 (Read-Only MCP Tools):** `InventoryMcpTools` exposes `getAvailableSeats`, `checkSeatAvailability`, and `getSeatDetails` over Streamable HTTP at `/mcp` (`readOnlyHint = true`, no mutating tools); verified manually via JSON-RPC `initialize`, `tools/list`, and `tools/call`.

**Remaining Gaps:**
- Automated integration and concurrency tests (Testcontainers) are deferred.
- Not yet tested end-to-end against `booking-service` or `ai-agent-service`; current manual checks do not establish end-to-end readiness.

## Booking MCP tools (T-035)

`booking-service` exposes two read-only MCP tools, `getMyBookings` and `getBookingStatus` (ADR 0009). The customer is no longer a tool parameter: it is read from the request metadata (`_meta.customerId`), so the model cannot ask for another customer's bookings. A booking of another customer is reported exactly like a missing one. The tools return a small view instead of the entity and are marked read-only. The service now listens on port 8083 (it used 8081, Catalog's port) and serves MCP over Streamable HTTP like Catalog, because a legacy client such as the agent's cannot call the `MODERN` protocol it used before. Verified by 11 automated tests and by hand against the running service: the handshake works, the tool schemas have no `customerId`, a call without identity or with the id only in the arguments is an error, and an identity in the metadata works. Not done: the agent does not connect to Booking yet (T-063), the Booking REST endpoints still return any booking to any caller (T-033, T-050), and until service authentication exists the `/mcp` endpoint must stay restricted to trusted local development. This update does not establish end-to-end readiness.

## Agent customer tools (T-063)

The agent side of the Booking connection is in place: an optional `booking` profile, a separate customer tool allowlist, a `CustomerTools` holder kept out of the default tools, and `chat(message, customerId)`, which offers those tools only with an identity. The public chat path is unchanged. The system prompt now describes the real tools and asks for [n] citations of policy excerpts.

Not done yet: no channel verifies a customer, so nothing calls `chat(message, customerId)` and customers cannot ask about their bookings. The live test `BookingLiveToolsTest` needs Catalog and Booking running and still has to be run by hand. The Inventory seat tools are connected (next section).

## AI Agent Inventory tools (T-063)

`ai-agent-service` now connects to Inventory's MCP server (`http://localhost:8082/mcp`, URL set by `INVENTORY_MCP_URL`) and gives the model three read-only seat tools: `getAvailableSeats`, `checkSeatAvailability` and `getSeatDetails`. They are on the public allowlist because seat information is already public in Inventory's REST API, and they need no customer identity. The system prompt now says the agent can check seats, keeps seat lists short and asks for [n] citations. Hold creation stays out of the agent (ADR 0003). The Catalog integration test now expects the five public tools, and `InventoryLiveToolsTest` calls the Inventory tools directly; both skip themselves when Catalog or Inventory is not running. Known limits: `getAvailableSeats` returns every available seat of an event, so a large event produces a long answer for the model (an availability summary tool on the Inventory side would fix it), and startup with Inventory stopped has not been checked. A real-model check of seat questions is not done. This update does not establish end-to-end readiness.
