# F08 — Current-state visual audit

Baseline: `frontend/screenshots/baseline/` (18 PNGs, desktop 1440 + mobile 390), captured 2026-12-08 against the live stack.

Overall verdict: the app is a clean, functional CRUD-style prototype. It has honest states and decent a11y scaffolding, but no distinctive identity: generic blue-on-off-white SaaS styling, placeholder SVG-pattern "artwork", a bare assistant page, an admin area that looks like an internal tool, and several composition problems (sparse hero, uniform card grid, table-like bookings).

Severity: **C**ritical / **H**igh / **M**edium / **L**ow.

## Global / shell

| # | Sev | Finding | Evidence | Correction | Acceptance |
|---|---|---|---|---|---|
| A1 | H | No brand identity — plain text "EventFlow" wordmark, generic Inter/Space Grotesk, default-blue accent `#3044D5` | baseline/01-home.png, styles.scss | New type system (display serif + grotesk + mono), distinctive accent, wordmark treatment | Recognisable brand at a glance; consistent tokens everywhere |
| A2 | H | Header is a thin utility bar; no AI entry point; mobile has no menu strategy | baseline/m01-home.png | Refined nav: brand, Explore, Assistant (AI), Bookings, account menu; mobile bottom-nav or compact menu | All primary destinations reachable ≤2 taps on mobile |
| A3 | M | Footer is a single disclaimer line | all baselines | Structured footer: brand, nav columns, demo-payment notice | Footer balances page; disclaimer retained |
| A4 | M | Light-only flat surfaces, 1px borders everywhere — no elevation/depth system | all baselines | Elevation + surface tokens, darker canvas option | Clear figure/ground separation without shadow spam |

## Home

| # | Sev | Finding | Evidence | Correction | Acceptance |
|---|---|---|---|---|---|
| H1 | C | Hero is a left-aligned text block + search box on a plain background — reads like a docs page, not a product entrance | baseline/01-home.png | Editorial hero: large display type, featured event artwork, AI discovery CTA, value proposition | First viewport communicates product + next action |
| H2 | H | Uniform 3-col card grid directly under hero; cards are image+two text lines | baseline/01-home.png | Featured event treatment + curated sections (e.g. "Coming up" rail/list) | Clear hierarchy: one hero event, then discovery |
| H3 | M | No AI assistant discoverability anywhere on home | baseline/01-home.png | Persistent "Ask the assistant" entry | Assistant reachable from home hero and nav |

## Event artwork / cards

| # | Sev | Finding | Evidence | Correction | Acceptance |
|---|---|---|---|---|---|
| W1 | C | `event-artwork` = 6 flat pastel SVG patterns (bars/grid/diag/dots/rings/split) + date — explicitly called out as placeholder | baseline/04-event-detail.png, event-artwork.ts | Generative editorial poster system: duotone gradients keyed to event character, grain, display typography; deterministic per event | Each event has a distinct, intentional poster; no two seeds alike |
| W2 | M | Card = artwork + date + title only; no status/availability cue | baseline/02-explore.png | Card gains status/availability metadata where API provides it | Cards communicate more than title |

## Explore

| # | Sev | Finding | Evidence | Correction | Acceptance |
|---|---|---|---|---|---|
| E1 | H | Filters live in a boxed panel that dominates the page; date presets as a bare `<select>` | baseline/02-explore.png | Integrated search bar + refined filter row (chips/segmented), result count, clear-filters | Filters feel like discovery tools, not a form |
| E2 | M | Grid identical to home — no editorial list option | baseline/02-explore.png | Date-grouped editorial list (Luma-style) as alternative to grid | Both views supported, persisted preference optional |
| E3 | L | "Custom range" exposes raw datetime-local pair — clunky | baseline/02-explore.png | Keep but restyle; validate inline | Unchanged function, better presentation |

## Event detail

| # | Sev | Finding | Evidence | Correction | Acceptance |
|---|---|---|---|---|---|
| D1 | H | Artwork is a small banner above the title; page reads as a form, not an event page | baseline/04-event-detail.png | Hero composition: large poster, oversized title, date/time as editorial meta, sticky reservation panel | Event identity dominates; reservation always reachable |
| D2 | M | Availability shown as raw total/available/held/sold numbers — "held" is meaningless to customers | baseline/04-event-detail.png | Simplify to "N seats available" + optional detail disclosure | Customers see actionable info only |
| D3 | M | No path to assistant from event context | baseline/04-event-detail.png | "Ask about this event" entry point | Contextual AI assist |

## Seat selection

| # | Sev | Finding | Evidence | Correction | Acceptance |
|---|---|---|---|---|---|
| S1 | H | Seats are 52×44 bordered boxes in rows — reads as a spreadsheet; no venue/stage context (correctly, since backend lacks geometry) but presentation is flat | baseline/05-seat-select.png | Restyle as tactile seat chips with price-aware affordances; keep honest labels; better empty/legend presentation | Selection feels premium and unambiguous |
| S2 | M | Summary panel is plain; "Reserve and confirm (demo payment)" is long and clinical | baseline/05-seat-select.png | Ticket-style summary: seats, price each, total, honest demo note | Confident purchase moment |
| S3 | M | Mobile: grid scrolls horizontally inside `.grid-scroll`; workable but toolbar/legend crowd | baseline/m04-seat-select.png | Sticky compact summary bar on mobile; legend collapsible | Reserve CTA always visible on mobile |

## Bookings

| # | Sev | Finding | Evidence | Correction | Acceptance |
|---|---|---|---|---|---|
| B1 | H | Booking list is a data table (ref/date/total/status) — administrative feel | baseline/08-my-bookings.png | Card-based "tickets": event artwork thumb, title, date, ref, total, status; upcoming/past grouping | Reads like a wallet, not a DB export |
| B2 | H | Booking detail is a dl of fields; no confirmation moment design | baseline/09-booking-detail.png | Confirmation panel: status hero, event context, ref, total, seats (when known), actions | Reassuring, ticket-like |
| B3 | M | Tabs (All/Active/Confirmed/Other) are functional but plain | baseline/08-my-bookings.png | Retain grouping semantics, restyle as segmented control | Same function, better craft |
| B4 | L | "Hold expires" shown for confirmed bookings — spec says don't emphasize it as a deadline | booking-detail.ts | Show hold expiry only for HELD/PENDING | No misleading deadline |

## Assistant

| # | Sev | Finding | Evidence | Correction | Acceptance |
|---|---|---|---|---|---|
| C1 | C | Assistant = heading + empty bordered box + textarea. No welcome, no suggestions, no identity | baseline/06-assistant.png | Full AI-native screen: hero prompt state with suggestion chips, conversation surface, composer, sources, states | Feels like a product feature, not a form |
| C2 | H | `canChat()` requires auth but copy says "Sign in to use the assistant" — while backend now permits guests; verify intended contract | assistant.ts, gateway | Align: guest chat works (permitAll) — show sign-in nudge only for customer-scoped questions | Consistent auth story |
| C3 | M | Reply renders as plain pre-wrap text; backend returns markdown-ish tables | live reply observed | Minimal safe markdown rendering (bold, lists, tables→simple) or styled plain text | Readable long answers |

## Account / auth

| # | Sev | Finding | Evidence | Correction | Acceptance |
|---|---|---|---|---|---|
| A5 | H | Account shows raw realm roles (`offline_access`, `default-roles-eventflow`) — leaks internals | account.ts | Show name/email + meaningful labels only ("Customer", "Administrator") | No technical role names |
| A6 | H | **Logout appears broken** — sign-out click did not terminate session in scripted flow | BUG (observed F08) | Investigate keycloak-js logout + end-session redirect; verify refresh-after-logout | Real logout verified end-to-end |

## Admin

| # | Sev | Finding | Evidence | Correction | Acceptance |
|---|---|---|---|---|---|
| AD1 | H | Sidebar rail is 220px of plain links; no workspace feel | baseline/11-admin-events.png | Linear-style workspace: icon nav, section labels, user card, active states | Reads as a professional ops tool |
| AD2 | M | Events table is bare; no artwork, no search, no per-row context | baseline/11-admin-events.png | Table with artwork thumb, date, status, actions; optional filter | Scannable management |
| AD3 | H | Create-event is a bare 640px form; "Save draft" creates an unreopenable draft — misleading dead end | admin-event-new.ts, G-05 | Honest workflow: either backend draft-list support or remove standalone draft action; add live preview | No unrecoverable actions |
| AD4 | M | No breadcrumbs / page context in admin | baseline/12-admin-event-new.png | Header w/ breadcrumb + description of the task | Orientation |

## States / motion

| # | Sev | Finding | Evidence | Correction | Acceptance |
|---|---|---|---|---|---|
| ST1 | M | Loading = generic shimmer blocks; errors are banners | all | Polished skeletons matched to layout; designed empty/error states | States look intentional |
| ST2 | M | Almost no motion; hover states minimal | all | Restrained transitions: cards, buttons, nav, dialog, seat select | Motion supports comprehension |
| ST7 | L | 404/forbidden functional but plain | baseline/07-not-found.png, 13 | Designed state pages with brand + recovery | Consistent with system |
