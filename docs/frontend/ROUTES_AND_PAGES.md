# Routes and pages

Client routes are Angular routes. They are **not** backend endpoints. Every page below states what it reads, what it can do, and what it refuses to show because the data does not exist.

## Shells

| Shell | Routes | Character |
|---|---|---|
| **Public** | `/`, `/events`, `/events/:id`, `/events/:id/seats` | Editorial header, canvas background, footer with demo-payment notice |
| **Customer** | `/bookings`, `/bookings/:id`, `/account` | Same header, tighter column, transactional typography |
| **Admin** | `/admin`, `/admin/events`, `/admin/events/new` | 220px rail, compact controls, table-first |

Guests reach seats without signing in (verified: all three layers permit public seat reads). Sign-in is required only at the moment of committing.

## Route table

| Route | Access | Reads | Can do | Refuses |
|---|---|---|---|---|
| `/` | Public | `GET /api/events` (no params) | Browse, search, open detail | No price, venue, category, "trending" or availability claims |
| `/events` | Public | `GET /api/events?q=&dateFrom=&dateTo=` | Search, filter by date, clear | No server-side paging claim; no location/price filters |
| `/events/:eventId` | Public | `GET /api/events/:id` | View, go to seats | No invented location, organiser, currency or "from" price |
| `/events/:eventId/seats` | Public to view; CUSTOMER to reserve | `GET /api/events/:id/seats`, `GET .../availability` | Select seats, see total, reserve | No physical venue map, no stage, no seat categories |
| `/bookings` | CUSTOMER | `GET /api/bookings` | List, open detail | No QR codes, downloads, email delivery claims |
| `/bookings/:bookingId` | CUSTOMER owner | `GET /api/bookings/:id` | View state, cancel when allowed | No refund-of-real-money language; no other user's data |
| `/account` | Authenticated | Token claims only | View identity, sign out | No profile mutation (no API) |
| `/admin` | ADMIN | `GET /api/events` | Land on create | No fake KPIs |
| `/admin/events` | ADMIN | `GET /api/events` | List published, open public page | No draft list (no API) |
| `/admin/events/new` | ADMIN | — | Create draft, publish, delete | No seat layout, price, capacity, category, image, venue |
| `/forbidden` | All | — | Recover | No sensitive detail |
| `**` | All | — | Return to Explore | — |

**Not routed in F01–F05:** `/assistant`. No gateway route exists (`GAPS.md` G-03). A nav item that cannot work is worse than no nav item.

**Not routed at all:** `/checkout/:bookingId`. There is no payment step to host (`GAPS.md` G-02). The reservation action and its result live on the seats page and the booking detail page.

## Page specifications

### P01 — Discovery home `/`

- Header: logo, Explore, My bookings (customer only), account menu.
- Hero: display type "Find your next event." One supporting line. Inline search field + "Explore events" as a quiet text link (Luma's measured filled-CTA + text-link pairing, not two competing buttons).
- Content begins in the first viewport on desktop. 3-column card grid ≥1024, 2 at 768, 1 at <640.
- Card: decorative artwork (4:3, deterministic from id), date, title. Whole card is one `<a>`.
- States: skeleton matching card geometry · empty ("No upcoming events yet" + link to all events) · error (retry, never an empty grid).
- **No** availability badges. That would be one request per card.

### P02 — Explore `/events`

- Page title, search field, date presets (All / Upcoming / This week / Custom range).
- URL is the state: `?q=&dateFrom=&dateTo=`. Back/forward restores results.
- Debounce 300ms, cancel in-flight on new input.
- Result count: "N events" from the actual response. Unpaginated, so no page controls.
- Date validation before the request: `dateFrom > dateTo` shows a field error, does not fire.
- States: no results (clear filters) · no events at all · API failure (retry) · malformed date (field error).
- Mobile: filter drawer with Apply / Clear.

### P03 — Event detail `/events/:eventId`

- Two columns ≥1024: artwork + title + date + description (reading column 680px) | sticky reservation panel.
- Reservation panel: date with timezone qualifier, seat availability from `/availability` (real numbers), "Choose seats" primary action.
- Description: plain text, line breaks preserved, escaped. No HTML rendering.
- Guests: "Choose seats" works. Sign-in is requested at reserve time, not here.
- Admin viewing: no reserve CTA.
- `404`: "This event isn't available" + return to Explore. A draft and an unknown id are identical by design; the copy must not imply otherwise.

### P04 — Seat selection `/events/:eventId/seats`

The highest-risk page. Rules in `DESIGN.md` §5.

- Header: event title, date, back link.
- Main: seat grid grouped by section, rows derived from labels. Legend: available, selected, held, sold, each with a glyph.
- Right (≥1024) / bottom sheet (<1024): selection summary. Seat labels, per-seat price, total, remove, clear, primary action.
- Notice, always visible: **"Not reserved until confirmed by the system."**
- Availability refresh: on entry, on window focus, and a 15s bounded poll that pauses when hidden. Shows "Updated HH:MM" and a manual refresh.
- `409` on reserve: re-fetch, drop unavailable seats, keep still-valid ones, explain, require a fresh explicit click. Never auto-resubmit.
- Ambiguous timeout: reconcile via `GET /api/bookings` before any retry. No blind POST.
- List view toggle for assistive tech and narrow widths.
- Primary action label: **"Reserve and confirm (demo payment)"**. This is the honest name for a single-call flow (`GAPS.md` G-02).

### P05 — Reservation result (on `/bookings/:bookingId`)

Replaces the master plan's checkout page, because no checkout step exists.

- After a successful create, navigate to `/bookings/:bookingId`.
- Shows: status, event, seats, total charged, "Demo payment, no money was charged".
- `CONFIRMED` → success treatment, link to My bookings.
- `FAILED` → failure treatment, no charge, reselect link.
- `HELD` → held treatment with cancel action and "awaiting confirmation" language. Never a retry, because no confirm endpoint exists.
- The page always re-fetches. It never renders from local state.

### P06 — My bookings `/bookings`

- Heading, status filter tabs derived from the real enum (`all`, `active` = HELD, `confirmed`, `other` = FAILED/EXPIRED/CANCELLED).
- Rows: reference (short id), event title (resolved via Catalog, with a reference-only fallback if the event is gone), seat count, total, status badge, "View details".
- Client-side filter only: the endpoint returns all bookings for the customer.
- Empty: "No bookings yet" + Explore link.
- **No** QR, download, email or admission claims.

### P07 — Booking detail `/bookings/:bookingId`

- Status title, copyable reference, event + seats + total, demo-payment explanation, timestamps.
- Actions by state: `HELD` → cancel · `CONFIRMED` → cancel (simulated refund, labelled as such) · terminal states → no action.
- Cancel uses a confirm dialog stating the consequence. For `CONFIRMED`: *"This cancels the booking and reverses the simulated payment. No real money is involved."*
- `404` covers both "not found" and "not yours". Copy: "Booking not found." No hint of existence.

### P08 — Assistant — **not built**

Deferred until `GAPS.md` G-03 is resolved. When it is, the page is specified in `USER_FLOWS.md` §5 and is honest about being stateless: no fake streaming, no fake history, no fake tool traces.

### P09 — Admin events `/admin/events`

- Rail: Events, Create event, View public site.
- Header: "Published events", Create event primary.
- Table: title, date, status, action (open public page). Published rows are read-only.
- Count computed from the actual response, labelled "N published events".
- **Explicit notice:** *"Draft events cannot be listed or reopened. The API does not expose drafts. Create and publish in one session."* This is a documented limitation, not a bug.
- Mobile: stacked rows, accessible menu.

### P10 — Admin create `/admin/events/new`

- One form: title (required, ≤200, live counter), date-time (required), description (optional).
- Timezone qualifier on the date field.
- Actions: **Save draft** → shows the returned id and a publish action · **Publish** → provisions seats, explains that seats and prices are generated automatically and cannot be chosen · **Delete** (draft only, confirm dialog).
- Publish `503`: draft retained, form preserved, explicit retry. Never optimistic.
- Navigation-away warning while a draft is unsaved or unpublished.
- After publish: read-only summary + public event link. Published events cannot be edited or deleted through the API.
- No upload, category, organiser, currency, location, pricing, capacity or seat-layout controls. None of those fields exist.

### P11 — Account `/account`

- Verified identity from token claims only: name, email, roles.
- Sign out. Link to the Keycloak account console if configured.
- No profile edits: no API exists.

## Shared states

| Code | Treatment |
|---|---|
| `401` | Attempt one silent refresh, then sign-in with a safe return path. Never loop. |
| `403` | Forbidden page. No retry. Admin on a customer route is prevented by navigation, not by error. |
| `404` | Useful navigation. For bookings, deliberately ambiguous. |
| `400` | Field-level or state explanation. Preserve input. |
| `409` | Conflict recovery: refresh, explain, require a new explicit action. |
| `429` | Retry cooldown from `Retry-After`. |
| `503` | "Service unavailable" + retry for reads; for publish, keep the draft. |
| Offline | Block mutations, show a clear banner, require reconciliation before retry. |
