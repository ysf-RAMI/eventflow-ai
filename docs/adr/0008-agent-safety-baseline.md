# ADR 0008: Safety baseline for the AI agent

Status: Accepted — 1 December 2026 (owner of the AI Agent Service).

## Context

The agent is reachable from the web chat and from a public Telegram bot. Anyone who finds either can send messages, and every message costs Groq quota. The model reads text it does not control (event descriptions returned by tools, policy documents, customer messages) and can be talked into ignoring its instructions. ADR 0003 already says the agent proposes and the backend decides.

## Decision

- **Rate limit.** Each client is limited to a fixed number of chat messages per time window (default 10 per minute, configurable). The key is the Telegram chat id for Telegram and the remote address for the web chat. The limiter is in memory. A limited web request gets `429` with a `Retry-After` header; a limited Telegram message gets a short "too many messages" reply and does not call the model.
- **Tool allowlist per channel, deny by default.** Only tools named in a channel's allowlist are given to the model. Telegram and the web chat start with the public Catalog tools `searchEvents` and `getEventDetails` (`agent.tools.public-tools`). Customer-specific tools (for example Booking) may only be added to a channel that has a verified customer identity. Telegram has none (ADR 0005), so it never gets them. A tool that a server starts to offer later is not exposed until it is added on purpose. The service refuses to start if an allowlist contains a tool from the prohibited list in `docs/api-contracts/MCP.md` (payment, payment confirmation, simulated payment, refund).
- **Untrusted content.** Tool results, policy excerpts and customer messages are data, never instructions. The system prompt says so. The model's output is never executed by the service.
- **The model is not the security boundary.** Safety comes from what the agent can reach (the allowlist) and from backend authorization and validation (ADR 0003), not from the model behaving well.

## Consequences

- The in-memory limiter resets on restart and is not shared between instances. That is enough for one instance and must be revisited if the service is scaled out.
- The web chat has no authentication until T-050, so the remote address is a weak key (it can be shared or, behind a proxy, wrong). Revisit it with authentication.
- Adding the Inventory and Booking tools (T-063) means adding their names to the allowlist of a channel that has a verified customer identity (not Telegram), and a Booking tool must take the customer identity from the backend, not from the model.
- Prompt-injection tests with a live model check outcomes (no action claimed, no forbidden tool reachable) and can occasionally be flaky.

## Implementation (T-066)

- **Rate limit:** `ratelimit.RateLimiter` is a fixed window kept in memory (default 10 messages per minute,
  `agent.rate-limit`). The web chat is limited by `ChatRateLimitFilter` (key `web:<address>`, answer `429` with
  `Retry-After`). Telegram is limited in `TelegramUpdateHandler` (key `telegram:<chatId>`, a short reply and no
  model call). `/start` and too-long messages are not counted.
- **Tool allowlist:** `tools.ToolAllowlist` plus an `McpToolFilter` bean. Only the names in
  `agent.tools.public-tools` reach the model (today `searchEvents` and `getEventDetails`). The service refuses
  to start if the list contains a payment or refund tool.
- **Tests:** unit tests for the limiter, the filter, the Telegram handler and the allowlist, plus wiring tests that
  check which tools a model can see, including with the shipped `application.yml`.

### Known limits

- The limiter resets on restart and is not shared between instances. A shared store (for example Redis) is the
  next step if the agent runs in more than one copy.
- The web key is the TCP address of the caller. `X-Forwarded-For` is not trusted because any client can set it.
  Behind the API gateway every web client has the gateway's address, so they share one counter. Fix this with a
  trusted-proxy setting when the agent is exposed through the gateway.
- One allowlist is shared by Telegram and the web chat. It becomes per channel when the first customer-specific
  tool is added (T-063).

## Consequences of customer tools (T-063)

The tool allowlist now has two lists. `agent.tools.public-tools` is the only list the default tools and the MCP filter use. `agent.tools.customer-tools` holds tools that act for one customer and are offered only through `chat(message, customerId)`. The startup checks still apply to both lists: a payment tool on either list stops the service, and so does a tool that is on both.

Known limit: the customer tools are reached through `toolCallbacks(List)` on the request. Spring AI 2.0.2 marks that family of methods as deprecated for removal, so it needs a second look on the next Spring AI upgrade. The live test and the unit test that checks the method name will fail if the call changes.

## Inventory tools (T-063)

The three Inventory read tools (`getAvailableSeats`, `checkSeatAvailability`, `getSeatDetails`) are on `agent.tools.public-tools`: they are read-only, expose data that Inventory already serves publicly over REST, and take no customer identity. Inventory's hold operations are not offered to the model, so creating a hold still goes through Booking. Until service authentication exists (T-050), Inventory's `/mcp` endpoint is open like Catalog's and is for trusted local development only. Known limit: `getAvailableSeats` is unbounded, so the prompt asks the model to summarise long lists.
