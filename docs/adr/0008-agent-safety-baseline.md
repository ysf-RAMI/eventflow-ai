# ADR 0008: Safety baseline for the AI agent

Status: Accepted — 1 December 2026 (owner of the AI Agent Service).

## Context

The agent is reachable from the web chat and from a public Telegram bot. Anyone who finds either can send messages, and every message costs Groq quota. The model reads text it does not control (event descriptions returned by tools, policy documents, customer messages) and can be talked into ignoring its instructions. ADR 0003 already says the agent proposes and the backend decides.

## Decision

- **Rate limit.** Each client is limited to a fixed number of chat messages per time window (default 10 per minute, configurable). The key is the Telegram chat id for Telegram and the remote address for the web chat. The limiter is in memory. A limited web request gets `429` with a `Retry-After` header; a limited Telegram message gets a short "too many messages" reply and does not call the model.
- **Tool allowlist per channel, deny by default.** Only tools named in a channel's allowlist are given to the model. Telegram and the web chat start with the public Catalog tools `searchEvents` and `getEventDetails` (`agent.tools.public`). Customer-specific tools (for example Booking) may only be added to a channel that has a verified customer identity. Telegram has none (ADR 0005), so it never gets them. A tool that a server starts to offer later is not exposed until it is added on purpose. The service refuses to start if an allowlist contains a tool from the prohibited list in `docs/api-contracts/MCP.md` (payment, payment confirmation, simulated payment, refund).
- **Untrusted content.** Tool results, policy excerpts and customer messages are data, never instructions. The system prompt says so. The model's output is never executed by the service.
- **The model is not the security boundary.** Safety comes from what the agent can reach (the allowlist) and from backend authorization and validation (ADR 0003), not from the model behaving well.

## Consequences

- The in-memory limiter resets on restart and is not shared between instances. That is enough for one instance and must be revisited if the service is scaled out.
- The web chat has no authentication until T-050, so the remote address is a weak key (it can be shared or, behind a proxy, wrong). Revisit it with authentication.
- Adding the Inventory and Booking tools (T-063) means adding their names to the allowlist of a channel that has a verified customer identity (not Telegram), and a Booking tool must take the customer identity from the backend, not from the model.
- Prompt-injection tests with a live model check outcomes (no action claimed, no forbidden tool reachable) and can occasionally be flaky.
