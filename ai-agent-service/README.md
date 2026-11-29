# ai-agent-service

The AI agent for EventFlow AI. It answers customer messages with an LLM (Groq, through Spring AI) and calls the Catalog service's read-only MCP tools (more services will follow), answer policy questions from indexed documents (RAG), and talk to customers through Telegram. It owns only its own database, `ai_db`, and never holds business source-of-truth data. See ADR 0003 and ADR 0005.

- Port: `8085`
- Database: `ai_db` (host port `5436`), PostgreSQL 16 with the pgvector extension
- Stack: Java 21, Spring Boot 4.1, Spring AI 2.0 (Groq through the OpenAI-compatible client), Flyway

## Local run

From the repository root:

```bash
docker compose up -d ai-db
cd ai-agent-service
cp .env.example .env        # then put your own Groq API key in .env
set -a; source .env; set +a
mvn spring-boot:run
```

The Catalog service must be running on port 8081 (`cd catalog-service && mvn spring-boot:run`), because the agent connects to its MCP server at startup. Startup with Catalog stopped has not been tested.

Health: http://localhost:8085/actuator/health

## Chat endpoint

`POST /api/agent/chat`

```json
{ "message": "Say hello in one short sentence." }
```

Response `200`: `{ "reply": "..." }`.

| Case | Response |
|---|---|
| Message is blank or longer than 2000 characters | `400` |
| The language model is unavailable, times out or rejects the call | `503` with an RFC 7807 body |

The endpoint keeps no conversation history and has no authentication yet (T-050). Since T-062 the model can look up published events through Catalog's MCP tools `searchEvents` and `getEventDetails`; it has no access to seats or bookings yet and cannot book or pay. The system prompt includes today's date and tells the model not to invent events. Architecture: REST controller, `AgentChatService`, Spring AI `ChatClient` with the MCP tool callbacks.

## Configuration and secrets

| Variable | Purpose | Default |
|---|---|---|
| `GROQ_API_KEY` | Groq API key. Required: the service does not start without it. | none |
| `GROQ_MODEL` | Groq model ID | `openai/gpt-oss-120b` |
| `CATALOG_MCP_URL` | Base URL of Catalog's MCP server (the endpoint is `/mcp`) | `http://localhost:8081` |

Create your own key at https://console.groq.com/keys. Put it only in your local `.env` file or your terminal environment. `.env` is ignored by git and must never be committed; `.env.example` shows the variable names. The Telegram bot token will follow the same rule.

Groq retired `llama-3.3-70b-versatile` on 16 August 2026, so do not use it. Check Groq's model list when changing `GROQ_MODEL`.

Groq rejects the `reasoning_content` field when it is sent back with a tool call (error `400`, `property 'reasoning_content' is unsupported`). `spring.ai.openai.chat.replay-reasoning-content` is therefore `false` in `application.yml`; do not remove it.

## Tests

```bash
cd ai-agent-service
set -a; source .env; set +a
mvn test
```

Six tests, in `ChatApiIntegrationTest`, `ChatApiErrorHandlingTest` and `CatalogToolsIntegrationTest`:

- a valid message returns `200` with a non-empty reply (this makes a **real call to Groq**, so it needs `GROQ_API_KEY` and uses a few tokens),
- a blank message returns `400`,
- a message over 2000 characters returns `400`,
- a simulated model failure returns `503` (the service is mocked, no Groq call),
- exactly the two Catalog tools are registered (`searchEvents`, `getEventDetails`),
- asking for the published events returns a reply that mentions a real Catalog event (**real Groq call**).

The last two tests need Catalog running on port 8081 with at least one published event; they are skipped when Catalog is not reachable. `ChatApiIntegrationTest` turns the MCP client off, so it does not need Catalog.

The integration tests also start the application against the local `ai_db`, so run `docker compose up -d ai-db` first. In IntelliJ, set `GROQ_API_KEY` in the JUnit run configuration.

## Current status

Implemented (T-060): the skeleton, the pgvector database and the health endpoint.

Implemented (T-061): the Groq chat endpoint with validation and `503` handling, and the four tests above, which passed.

Implemented (T-062): the MCP client connected to Catalog, the two read-only event tools given to the chat client, and two tests.

Pending: Inventory and Booking tools (T-063), Telegram (T-064), RAG (T-065), safety checks (T-066).
