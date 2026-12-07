# ai-agent-service

The AI agent for EventFlow AI. It answers customer messages with an LLM (Groq, through Spring AI) and calls the Catalog service's read-only MCP tools (more services will follow), answers policy questions from indexed policy documents (RAG) with citations, and talks to customers through Telegram (private chats, public information only). It owns only its own database, `ai_db`, and never holds business source-of-truth data. See ADR 0003 and ADR 0005.

- Port: `8085`
- Database: `ai_db` (Compose host port `15436`), PostgreSQL 16 with the pgvector extension
- Stack: Java 21, Spring Boot 4.1, Spring AI 2.0 (Groq through the OpenAI-compatible client), local ONNX embeddings, pgvector, Flyway

## Local run

From the repository root:

```bash
docker compose --profile ai up -d ai-db
cd ai-agent-service
cp .env.example .env        # then put your own Groq API key in .env
set -a; source .env; set +a
mvn spring-boot:run
```

The Catalog service must be running on port 8081 (`cd catalog-service && mvn spring-boot:run`), because the agent connects to its MCP server at startup. Startup with Catalog stopped has not been tested.

At startup the service downloads the local embedding model from GitHub, so it needs internet access. The log showed Spring AI saving the model in a temporary folder, so expect the download on each start (about 15 seconds the first time we measured).

Health: http://localhost:8085/actuator/health

Swagger UI: http://localhost:8085/swagger-ui.html

OpenAPI JSON: http://localhost:8085/v3/api-docs

## Chat endpoint

`POST /api/agent/chat`

```json
{ "message": "Say hello in one short sentence." }
```

Response `200`: `{ "reply": "...", "sources": [ { "number": 1, "source": "seat-holds.md", "section": "How long a hold lasts" } ] }`. `sources` lists the policy chunks the reply cited as `[1]`, `[2]`; it is empty when the reply cites none, for example for an events question.

| Case | Response |
|---|---|
| Message is blank or longer than 2000 characters | `400` |
| The language model is unavailable, times out or rejects the call | `503` with an RFC 7807 body |

The endpoint keeps no conversation history and has no authentication yet (T-050). Since T-062 the model can look up published events through Catalog's MCP tools `searchEvents` and `getEventDetails`, and it can check seat availability through Inventory's `getAvailableSeats`, `checkSeatAvailability` and `getSeatDetails`; it has no access to bookings yet and cannot book or pay. The system prompt includes today's date and tells the model not to invent events. Architecture: REST controller, `AgentChatService`, Spring AI `ChatClient` with the MCP tool callbacks.

## Policy documents (RAG)

The agent answers policy questions from the markdown files in `src/main/resources/policies/` (seat holds, payment and confirmation, cancellations and refunds). Their content follows the SRS and ADR 0003; edit them when the team changes a rule.

- At startup `PolicyDocumentIngestor` splits each file into one chunk per `##` section, embeds the chunks locally (ONNX `all-MiniLM-L6-v2`, 384 dimensions, ADR 0006) and stores them in the `vector_store` table (Flyway `V2`). It clears the table first, so restarts do not duplicate chunks. If ingestion fails, the error is logged and the service still starts.
- For each chat message the service searches the chunks, keeps up to 3 above the similarity threshold `agent.rag.similarity-threshold` (default `0.45`) and passes them to the model with the question. The model is told to answer policy questions only from them and to cite `[n]`. The response `sources` contains only the cited chunks.
- In our manual checks, policy questions scored between 0.46 and 0.65 and an events question found nothing above 0.45. The margin is small: lower the threshold if a policy question finds nothing (the log line `Policy search found N excerpts, scores=[...]` shows the scores).
- Groq has no embedding model on the project's key (testing found none, and `gpt-oss-120b` rejects the embeddings endpoint), which is why embeddings are local.

## Telegram channel

The agent can answer on Telegram (ADR 0005, ADR 0007). It is off by default.

- Create a bot with `@BotFather` (`/newbot`) and put the token in `ai-agent-service/.env` as `TELEGRAM_BOT_TOKEN`. Set `TELEGRAM_ENABLED=true` and start the service (Catalog must be running).
- The service long-polls Telegram's `getUpdates`, so no public URL is needed. It answers one message at a time.
- Only text messages in **private chats** are answered; groups and other updates are ignored. `/start` returns a welcome message. A message over 2000 characters is refused, a model failure gives "unavailable right now", and replies over 4096 characters (Telegram's limit) are shortened. Replies are plain text, so the `[1]` citation markers and any `**bold**` markers appear literally.
- A Telegram chat is not a logged-in customer, so the channel uses the same public capabilities as the web chat (published events and policy documents). There are no bookings or other customer-specific tools, and linking a chat to a customer is not designed.
- Anyone who finds the bot can use it and spend the Groq quota. There is no rate limit or allowlist yet (T-066).
- Telegram puts the bot token in every request URL, so the client masks the token in error messages, including its URL-encoded form (`%3A` for the colon). Message text is not logged.
- The polling offset is kept in memory, so after a restart Telegram may deliver the last unconfirmed message again. While the service is down, the bot does not answer.

## Configuration and secrets

| Variable | Purpose | Default |
|---|---|---|
| `GROQ_API_KEY` | Groq API key. Required: the service does not start without it. | none |
| `GROQ_MODEL` | Groq model ID | `openai/gpt-oss-120b` |
| `CATALOG_MCP_URL` | Base URL of Catalog's MCP server (the endpoint is `/mcp`) | `http://localhost:8081` |
| `TELEGRAM_ENABLED` | Turns the Telegram channel on | `false` |
| `TELEGRAM_BOT_TOKEN` | Bot token from `@BotFather`. Required when the channel is on: the service does not start without it. | none |

Create your own key at https://console.groq.com/keys. For shared development, store `GROQ_API_KEY` in the Infisical Development environment; for local-only use, put it in your `.env` file or terminal environment. `.env` is ignored by git and must never be committed; `.env.example` shows the variable names. The Telegram bot token follows the same rule. If it leaks, send `/revoke` to `@BotFather` to get a new one.

Groq retired `llama-3.3-70b-versatile` on 16 August 2026, so do not use it. Check Groq's model list when changing `GROQ_MODEL`.

Groq rejects the `reasoning_content` field when it is sent back with a tool call (error `400`, `property 'reasoning_content' is unsupported`). `spring.ai.openai.chat.replay-reasoning-content` is therefore `false` in `application.yml`; do not remove it.

## Tests

```bash
cd ai-agent-service
set -a; source .env; set +a
mvn test
```

Thirty-one tests, in `ChatApiIntegrationTest`, `ChatApiErrorHandlingTest`, `CatalogToolsIntegrationTest`, `PolicyDocumentIngestorTest`, `AgentChatServiceTest`, `PolicyQuestionIntegrationTest`, `TelegramClientTest`, `TelegramUpdateHandlerTest` and `TelegramPollerTest`:

- a valid message returns `200` with a non-empty reply (this makes a **real call to Groq**, so it needs `GROQ_API_KEY` and uses a few tokens),
- a blank message returns `400`,
- a message over 2000 characters returns `400`,
- a simulated model failure returns `503` (the service is mocked, no Groq call),
- exactly the five public tools are registered (`searchEvents` and `getEventDetails` from Catalog, `getAvailableSeats`, `checkSeatAvailability` and `getSeatDetails` from Inventory),
- asking for the published events returns a reply that mentions a real Catalog event (**real Groq call**).

The last two tests need Catalog (port 8081, with at least one published event) and Inventory (port 8082) running; they are skipped when either is not reachable. `InventoryLiveToolsTest` has the same condition and calls the Inventory tools directly, without Groq. `ChatApiIntegrationTest` turns the MCP client off, so it does not need Catalog.

The RAG tests: chunk splitting, stable ids and the real policy files (`PolicyDocumentIngestorTest`, no Spring), citation extraction and prompt building (`AgentChatServiceTest`, no Spring), and `PolicyQuestionIntegrationTest`, which checks that chunks are stored at startup, that ingesting twice does not duplicate them, and that "How long does a seat hold last?" gets an answer mentioning 10 that cites `seat-holds.md` (**real Groq call**, needs `ai_db` and the embedding model).

The Telegram tests need no network and no bot: `TelegramClientTest` uses a mocked HTTP server (updates are parsed, the reply is posted as JSON, and an error never contains the token, plain or URL-encoded), `TelegramUpdateHandlerTest` checks `/start`, normal answers, ignored group chats and empty updates, long messages, model failures and long replies, and `TelegramPollerTest` checks the offset and that one failing update does not block the others.

The integration tests also start the application against the local `ai_db`, so run `docker compose --profile ai up -d ai-db` first. In IntelliJ, set `GROQ_API_KEY` in the JUnit run configuration.

## Current status

Implemented (T-060): the skeleton, the pgvector database and the health endpoint.

Implemented (T-061): the Groq chat endpoint with validation and `503` handling, and the four tests above, which passed.

Implemented (T-062): the MCP client connected to Catalog, the two read-only event tools given to the chat client, and two tests.

Implemented (T-065): policy documents, local embeddings, the `vector_store` table, ingestion at startup, answers with citations, and the RAG tests.

Implemented (T-064): the Telegram channel (client, polling loop, handler) and its tests.

Implemented (T-063, Inventory part): the connection to Inventory (`INVENTORY_MCP_URL`) and its three read-only seat tools.

Pending: Booking tools (T-063).

## Safety limits

See ADR 0008. The model is not the security boundary: the backend decides what it can do.

| Setting | Default | Meaning |
| --- | --- | --- |
| `agent.rate-limit.max-requests` | `10` | Chat messages allowed per client in one window |
| `agent.rate-limit.window` | `1m` | Length of the window |
| `agent.tools.public-tools` | `searchEvents`, `getEventDetails`, `getAvailableSeats`, `checkSeatAvailability`, `getSeatDetails` | The only tools the model can use. An empty list means none |

- The web chat answers `429` with a `Retry-After` header. A Telegram chat gets a short message. Neither calls the model.
- The service will not start if `agent.tools.public-tools` contains `payBooking`, `confirmPayment`,
  `simulatePayment` or `refundBooking`.
- Any setting can be changed with an environment variable, for example `AGENT_RATE_LIMIT_MAX_REQUESTS=2`.

### Running the tests

The integration tests call the real Groq API, so load your `.env` first. Turn Telegram off, otherwise the tests
start the real bot and can take a message meant for a running app:

```bash
set -a; source .env; set +a
TELEGRAM_ENABLED=false mvn test
```

## Customer tools (T-063)

Some tools act for one customer, for example `getMyBookings` and `getBookingStatus` on the Booking MCP server. They are handled separately from the public tools (ADR 0009):

- `agent.tools.customer-tools` lists them. It is a separate list from `agent.tools.public-tools`. The service refuses to start if a tool is on both lists or if a payment tool is on either.
- The `booking` Spring profile connects the agent to Booking (`BOOKING_MCP_URL`, default `http://localhost:8083`). Without the profile nothing changes. Start it with `SPRING_PROFILES_ACTIVE=booking` while Booking is running.
- The customer tools are held by `CustomerTools`, which is deliberately not a `ToolCallbackProvider` bean. The default ChatClient never offers them.
- `AgentChatService.chat(message, customerId)` offers them, and only when the id is not null. The id travels as call metadata (`_meta.customerId`), never as text the model can write. `chat(message)` is the public path.
- No channel can verify a customer yet, so web chat and Telegram call `chat(message)` and the customer tools stay unreachable from them.

`BookingLiveToolsTest` checks the live connection. It needs Catalog on 8081 and Booking on 8083 and skips itself otherwise.
