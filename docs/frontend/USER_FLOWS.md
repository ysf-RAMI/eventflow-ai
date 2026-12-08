# User flows and lifecycle

Every flow below is written against the code as it exists (`API_MATRIX.md`), not the documentation. Where the master plan assumed a step the backend does not have, the flow is corrected and the correction is noted.

## 1. Guest discovery

```mermaid
flowchart TD
  A[Land on /] --> B[GET /api/events]
  B -->|200| C[Card grid]
  B -->|error| D[Error + retry]
  C --> E[Open /events/:id]
  E --> F[GET /api/events/:id]
  F -->|200| G[Detail + availability]
  F -->|404| H[Not available + back to Explore]
  G --> I[Choose seats]
  I --> J[GET seats + availability]
```

No token at any step. Verified: gateway and both services permit public event and seat reads.

## 2. Seat selection and reservation

This is the flow the master plan got wrong. It assumed hold → checkout → pay. The code does all three in one request.

```mermaid
flowchart TD
  A[Seats page] --> B[Select seats locally]
  B --> C{Selection empty?}
  C -->|yes| B
  C -->|no| D[Signed in?]
  D -->|no| E[Keycloak sign in with return path]
  E --> F[Re-fetch seats, restore valid selection]
  F --> D
  D -->|yes| G[Click Reserve and confirm]
  G --> H[POST /api/bookings/create]
  H -->|201 CONFIRMED| I[/bookings/:id success]
  H -->|201 FAILED| J[/bookings/:id failure, no charge]
  H -->|409| K[Re-fetch, drop unavailable, keep valid, explain, require new click]
  H -->|404| L[Seat not in event, refresh]
  H -->|503| M[Reconcile via GET /api/bookings before any retry]
  K --> B
  M --> N{Booking exists?}
  N -->|yes| I
  N -->|no| B
```

**Key properties**
- Selection is local and says so. Nothing is held until the POST.
- The POST is the only mutation. There is no second payment call.
- `409` never auto-resubmits. The user must click again.
- `503` reconciles before retrying, so a slow success is not duplicated.

## 3. Booking lifecycle

```mermaid
stateDiagram-v2
  [*] --> PENDING: booking row saved
  PENDING --> HELD: Inventory hold created
  HELD --> CONFIRMED: payment SUCCEEDED + hold confirmed
  HELD --> FAILED: payment not SUCCEEDED, hold released
  HELD --> CANCELLED: user cancels, hold released
  CONFIRMED --> CANCELLED: user cancels, simulated refund + seats released
  FAILED --> [*]
  EXPIRED --> [*]
  CANCELLED --> [*]
```

Notes from the code:
- `PENDING` is transient inside one request. The browser will essentially never see it.
- `EXPIRED` exists in the enum but no code path sets it. The scheduler releases holds; the booking row is not updated. Treat `EXPIRED` as a possible-but-unobserved state with a read-only fallback.
- `HELD` can be orphaned on a payment exception (`GAPS.md` G-06). The UI offers cancel, never retry.
- `CANCELLED` is a no-op if already cancelled.

## 4. Cancellation

```mermaid
flowchart TD
  A[Booking detail] --> B{Status}
  B -->|HELD| C[Confirm dialog: release hold]
  B -->|CONFIRMED| D[Confirm dialog: simulated refund]
  B -->|FAILED / CANCELLED / EXPIRED| E[No action]
  C --> F[DELETE /api/bookings/:id]
  D --> F
  F -->|204| G[Re-fetch, show CANCELLED]
  F -->|404| H[Not found, no existence hint]
  F -->|error| I[Keep prior status, show error, allow retry]
```

The confirmed-booking dialog must say *simulated refund, no real money*. The API does reverse the simulated payment; it does not move money.

## 5. Admin create and publish

```mermaid
flowchart TD
  A[/admin/events/new] --> B[Fill title, date, description]
  B --> C{Action}
  C -->|Save draft| D[POST /api/events]
  D -->|201| E[Show returned id + publish action]
  D -->|400| F[Field errors, preserve input]
  C -->|Publish| G[POST /api/events/:id/publish]
  G -->|200| H[Read-only summary + public link]
  G -->|503| I[Draft retained, form preserved, explicit retry]
  G -->|400| J[Not a draft or invalid, explain]
  E --> G
  E --> K[DELETE /api/events/:id]
  K -->|204| L[Back to published list]
```

**The trap:** once the admin leaves `/admin/events/new`, a saved draft is unreachable. `GET /api/events/:id` returns `404` for drafts and there is no draft list. The page must warn before navigation and must not fake persistence in `localStorage`.

## 6. AI assistant — deferred

Not built. When `GAPS.md` G-03 is resolved, the flow is:

```mermaid
flowchart TD
  A[Ask AI entry point] --> B{Feature enabled?}
  B -->|no| C[Omit nav entirely]
  B -->|yes| D[POST /api/agent/chat]
  D -->|200| E[Reply + source chips]
  D -->|429| F[Cooldown from Retry-After, message preserved]
  D -->|503| G[Unavailable, offer manual browsing]
  D -->|400| H[Message too long or blank, inline error]
```

Honest constraints, from the actual contract:
- Single message, stateless. The transcript is UI-only and labelled as such.
- No streaming. No typing animation pretending to stream.
- Sources are `{number, source, section}` metadata. No fabricated URLs.
- No tool traces. No structured cards.
- The model cannot pay, hold, cancel or mutate anything. If a user asks it to, it routes them to the normal UI.

## 7. Identity change

```mermaid
flowchart TD
  A[Sign out or user switch] --> B[Clear all customer-scoped state]
  B --> C[Clear selected seats, booking cache, transcript]
  C --> D[Redirect to public home]
```

No customer data survives an identity change. This is a hard rule: caches are keyed by subject, and a subject change invalidates everything.

## 8. Failure matrix by flow

| Flow | Failure | User sees | System does |
|---|---|---|---|
| Discovery | `503` | "Events are unavailable" + retry | No cache poisoning |
| Detail | `404` | "Not available" + back | No existence hint |
| Seats | `409` | "Some seats were taken" + updated grid | Drops invalid, keeps valid, no auto-submit |
| Reserve | `503` | "Couldn't confirm" + reconcile | GET bookings before any retry |
| Reserve | timeout | "Checking your booking…" | Reconcile, then decide |
| Booking detail | `404` | "Booking not found" | No ownership leak |
| Cancel | error | Prior status retained + error | No optimistic state |
| Admin publish | `503` | "Publishing failed, draft kept" + retry | No status change |
| Any | offline | Banner, mutations blocked | Reconcile on reconnect |
