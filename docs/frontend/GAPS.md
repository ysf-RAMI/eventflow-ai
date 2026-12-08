# Gaps and blockers

Ordered by what stops the product from working. Every item names the evidence, the impact on the frontend, and the smallest change that unblocks it. Nothing here is something I will implement unilaterally: each needs a decision from you.

---

## G-01 — BLOCKER — No Keycloak SPA client

**Evidence.** `keycloak/realm-eventflow.json` contains one client:
```
clientId=eventflow-swagger  publicClient=true
redirectUris=[http://localhost:8080/swagger-ui/oauth2-redirect.html]
webOrigins=[http://localhost:8080]
```

**Impact.** No browser can obtain a token for `http://localhost:4200`. Every authenticated flow is dead: create booking, my bookings, cancel, admin create/publish/delete. The frontend can only ever be a public catalogue.

**Smallest unblock.** Add a public client to the realm export:

```json
{
  "clientId": "eventflow-web",
  "publicClient": true,
  "standardFlowEnabled": true,
  "directAccessGrantsEnabled": false,
  "protocol": "openid-connect",
  "redirectUris": [
    "http://localhost:4200/*"
  ],
  "webOrigins": ["http://localhost:4200"],
  "attributes": {
    "pkce.code.challenge.method": "S256",
    "post.logout.redirect.uris": "http://localhost:4200/*"
  }
}
```

**Decision needed:** approve this realm change, or tell me the client id and redirect URIs you want. This is a security configuration change, so I am not making it without your word.

---

## G-02 — BLOCKER — No two-step checkout exists

**Evidence.** `BookingController` has no `confirm-payment` mapping. `BookingService.createBooking` runs hold → payment → confirm inside one request.

**Impact.** The master plan's P05 (checkout page with a countdown and a "Confirm simulated payment" button) describes a flow the backend does not have. There is no moment where a booking waits in `HELD` for a user decision. Building P05 as written would mean inventing an endpoint.

**Options**

| Option | What it means | Cost |
|---|---|---|
| **A. Adapt the frontend** (recommended) | One explicit action: "Reserve and confirm (demo payment)". Result screen shows the outcome. No checkout page. Honest to the code. | Frontend only. Ships now. |
| B. Split the backend | Add `confirm-payment`, make create stop at `HELD`. | Backend change, new endpoint, new state handling, approval required. |

**Decision needed.** I will build A unless you say otherwise. A is not a downgrade: it is what the system actually does, and it still gives the user an explicit confirmation step before anything is created.

---

## G-03 — BLOCKER — AI chat has no gateway route

**Evidence.** `api-gateway/application.yml` route table has no predicate for `/api/agent/chat`. `ai-agent-service` has no security configuration.

**Impact.** The assistant cannot be reached from a browser at all. Any chat UI shipped now would be a dead button.

**Smallest unblock.** Add a gateway route plus an authorization decision:
```yaml
- id: ai-agent-service
  uri: lb://ai-agent-service
  predicates:
    - Path=/api/agent/chat
```
Then decide: public (rate-limited, as today) or `hasRole('CUSTOMER')`. Also needs service-level security before it is exposed, since the service currently trusts anyone who reaches it.

**Decision needed.** Route it publicly, route it behind `CUSTOMER`, or leave it off. I recommend **leave it off for F01–F05** and ship the assistant only when the route and service auth both exist. A disabled AI nav item is better than a broken one, and the master plan already says to omit it when unavailable.

---

## G-04 — HIGH — Client-supplied seat price is trusted

**Evidence.** `BookingService.createBooking`:
```java
if (itemRequest.priceCents() == null || itemRequest.priceCents() < 0)
    throw new IllegalArgumentException("seat price is required");
totalCents += itemRequest.priceCents();
```
The price is never re-read from Inventory. Inventory holds the seats and knows the real price.

**Impact.** A tampered client books a 900-unit seat for 1 cent. The payment simulator charges the tampered total. This is a real integrity defect in the money path, even with a simulator.

**Smallest fix (backend).** In `createBooking`, after fetching seat statuses, fetch the seats and sum `priceCents` server-side; ignore the client's value or reject a mismatch with `400`.

**Frontend position until fixed.** Send the true price from the seat list. Display the returned `totalCents` as the record of what was charged. Do not claim the displayed price is server-validated, because it is not.

**Decision needed.** This is yours to schedule. I will not touch the booking service.

---

## G-05 — HIGH — No admin draft read path

**Evidence.** `GET /api/events/{id}` returns `404` for drafts. No list-drafts route exists. `EventService.getById` returns published only.

**Impact.** An admin creates a draft, reloads, and the draft is unreachable forever. It cannot be edited, published or deleted through the API. The admin feature is create-and-publish-in-one-sitting or nothing.

**Smallest unblock.** A scoped admin read:
```
GET /api/admin/events?status=DRAFT|PUBLISHED   (ADMIN)
GET /api/admin/events/{id}                     (ADMIN, includes drafts)
```
Both `@PreAuthorize("hasRole('ADMIN')")`, gateway-routed, returning `EventResponse`.

**Frontend position until fixed.** F05 ships create + publish + delete in a single session, with an explicit notice: *"Drafts cannot be reopened after you leave this page. Publish or delete before navigating away."* No fake local draft list, no `localStorage` source of truth.

**Decision needed.** Approve the admin read API, or accept create-only admin.

---

## G-06 — MEDIUM — Orphaned `HELD` bookings on payment failure

**Evidence.** In `createBooking`, the booking is saved as `HELD` before `simulate(...)`. If `simulate` throws, the catch releases the hold and rethrows, but the booking row keeps `status = HELD`.

**Impact.** A failed create can leave a booking in "My bookings" stuck in `HELD` with a released hold and no confirm-payment endpoint to retry. The user sees a dead booking.

**Frontend handling.** Treat `HELD` as terminal-until-cancelled. Offer cancel, never retry. Label it "Hold released or expired" only when the server says so; otherwise "Held, awaiting confirmation" with a cancel action.

**Backend fix (yours).** Mark the booking `FAILED` in the catch block.

---

## G-07 — MEDIUM — No currency in the model

**Evidence.** `EventResponse` has no currency field. `priceCents` is a bare integer. Seat prices are random 100–1000 units.

**Impact.** The UI cannot honestly show `$`, `€` or `MAD`. Guessing from deployment geography would be fabrication.

**Frontend position.** Format as a bare amount with a runtime-configurable unit label, default empty. `tokens.json` carries `currency.label` as a config value, not a hardcoded symbol.

**Decision needed.** Name the display currency, or confirm "amount only, no symbol".

---

## G-08 — MEDIUM — No timezone in the model

**Evidence.** `Event.date` is `LocalDateTime`, no offset, no conversion. No timezone field anywhere.

**Impact.** "20:00" means nothing without a zone. Rendering it as browser-local silently lies to anyone outside that zone.

**Frontend position.** Render the raw local date-time with a visible qualifier from runtime config, e.g. `20:00 (event local time)`. Never convert.

**Decision needed.** Name the business timezone, or confirm "display as-is with a local-time qualifier".

---

## G-09 — MEDIUM — `ADMIN` is rejected by customer routes at the service layer

**Evidence.** `@PreAuthorize("hasRole('CUSTOMER') and !hasRole('ADMIN')")` on every booking route. Gateway lets an admin through (`hasRole('CUSTOMER')` is satisfied by a token with both roles); the service returns `403`.

**Impact.** Correct behaviour, but the frontend must hide customer affordances from admins rather than let them hit a `403`.

**Frontend handling.** Role-aware navigation. An admin sees the admin shell and no "My bookings" or seat-reserve CTA. Already planned; recorded here so it is not mistaken for a bug.

---

## G-10 — LOW — Unpaginated lists

**Evidence.** `GET /api/events` returns everything, ordered by date. No page/size params.

**Impact.** Client-side filtering and paging are only honest with the full set loaded. The UI must not imply server pages.

**Frontend handling.** Load all, filter locally, label counts as "of N loaded". Revisit if the catalogue grows.

---

## G-11 — LOW — Booking responses leak internal fields

**Evidence.** `BookingController` returns the `Booking` entity, which includes `customerId` and `inventoryHoldId`.

**Impact.** Internal identifiers reach the browser. Not exploitable on its own (ownership is still enforced server-side), but it is unnecessary exposure.

**Frontend handling.** Never render, log or persist those two fields. A `BookingResponse` DTO on the backend would be cleaner.

---

## G-12 — INFO — Stale documentation

`PROJECT_STATUS.md` line 54 says `createdBy` comes from an `X-User-Id` placeholder pending T-050. It does not: `EventRestController.create` reads `jwt.getSubject()`. The frontend must never send a creator id. Worth correcting in the status doc at some point; not a blocker.

---

## Summary

| ID | Severity | Blocks | Needs |
|---|---|---|---|
| G-01 | Blocker | All auth | Realm client (your approval) |
| G-02 | Blocker | Checkout shape | Your choice: adapt UI (A) or split backend (B) |
| G-03 | Blocker | AI | Gateway route + service auth (your decision) |
| G-04 | High | Money integrity | Backend fix (yours) |
| G-05 | High | Admin drafts | Admin read API (your approval) |
| G-06 | Medium | Failure UX | Backend fix (yours) |
| G-07 | Medium | Price display | Currency decision |
| G-08 | Medium | Date display | Timezone decision |
| G-09 | Medium | Admin UX | Frontend handling only |
| G-10 | Low | Scale | Frontend handling only |
| G-11 | Low | Hygiene | Backend DTO (optional) |
| G-12 | Info | — | Doc correction |

**Three decisions unblock almost everything:** G-01 (realm client), G-02 (checkout shape), G-05 (admin read). G-03 can stay closed for now.
