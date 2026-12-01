# ADR 0007: The Telegram channel uses long polling and a thin Bot API client

Status: Accepted — 30 November 2026 (owner of the AI Agent Service).

## Context

T-064 lets customers talk to the agent from Telegram (ADR 0005). Telegram offers two ways to receive messages: a webhook, which needs a public HTTPS URL, and long polling (`getUpdates`), where the service asks Telegram for new messages. The Java libraries for Telegram bots that offer Spring starters were built against older Spring Boot versions, and none was verified with Spring Boot 4.1.

## Decision

- The service uses long polling, so it needs no public URL and works on a developer machine behind NAT.
- The service calls the Telegram Bot API directly with Spring's `RestClient`, using only `getUpdates` and `sendMessage`, instead of a library. Two calls are cheap to maintain and to test, and avoid a compatibility risk with Spring Boot 4.1.
- The bot token comes from the `TELEGRAM_BOT_TOKEN` environment variable and is never committed. The channel is off unless `telegram.enabled=true` and a token is set.
- A Telegram chat is not a logged-in customer (ADR 0005). Until linking a chat to a customer is designed, the Telegram channel answers with the same public, read-only capabilities as the web chat (published events and policy documents) and never uses customer-scoped tools such as bookings.
- Only text messages are handled; other updates are ignored. Replies longer than Telegram's 4096-character limit are shortened.

## Consequences

- The polling loop runs inside the service. While the service is down, Telegram keeps undelivered messages for a limited time and the bot does not answer.
- Anyone who finds the bot can use it and spend the Groq quota. Rate limiting or an allowlist is not part of T-064 and belongs with the safety checks (T-066).
- The chat has no history: each Telegram message is answered on its own, as in the web chat.
- If the Bot API changes, the small client must be updated by us.
- The bot token is part of every request URL, and I/O errors include the URL. The client therefore masks the token in error messages, in plain and URL-encoded form, and does not keep the original exception as the cause.
- The polling offset is kept in memory, so after a restart Telegram may deliver the last unconfirmed message again.
