# Page Redesign Specs — F08

## Home (`/`)
Editorial hero: oversized Fraunces headline ("Find your next night out."),
live search-hero field, featured event (first published, hero artwork),
"Coming up" card grid, AI entry strip, footer. No fabricated stats or
organizer claims.

## Explore (`/events`)
Page head + search field synced to `?q=`, result count, clear-filters,
responsive card grid (3→2→1 cols), honest empty state. No unsupported
filters (location/category/price/popularity deliberately absent — backend
has none).

## Event detail (`/events/:id`)
Hero artwork (16:9), display title, date line (literal local time +
"(event local time)"), description, dashed AI-assist link carrying the
event title as a query param, sticky reservation panel with real
availability numbers + breakdown and primary "Choose seats" CTA.
Admin sessions see "Admins cannot book seats" instead of the CTA.

## Seat select (`/events/:id/seats`)
Event context header (thumb artwork + title + date), legend, refresh +
"n of m available", conflict banner, grid/list toggle seat grid, sticky
summary panel (desktop) / bottom reserve bar (mobile ≤767px). Selection
is local until the atomic create call; 409 → refresh + prune + retry copy;
network ambiguity → reconcile via booking list before allowing retry.

## Bookings (`/bookings`, CUSTOMER)
Ticket-wallet rows: artwork thumb, title, event date, mono ref + created
timestamp, total, status badge. Filter chips All/Upcoming/Past & other;
sections grouped Upcoming (active status + future event date) vs Past &
other. Empty state links to Explore.

## Booking detail (`/bookings/:id`)
Status badge + outcome title, copyable mono reference, linked event card,
facts list (status/total/created/hold-expiry only while HELD|PENDING),
seat labels only from navigation state (API doesn't expose items — stated
honestly), "Demo payment" note, cancel via confirm dialog for active
statuses.

## Assistant (`/assistant`)
Full-height column (reading width): welcome hero with EF brand mark +
5 real suggested prompts; message thread (user bubbles signal-filled,
assistant on surface, error bubble with retry); pending = three-dot
indicator; composer = auto-growing textarea + send button, Enter send /
Shift+Enter newline; char counter; rate-limit (429) countdown banner;
503/network → service-down banner + "browse events" link. Sources render
as a numbered panel only when the API returns them; reply text escapes
HTML then applies **bold**, `code`, [n] citation superscripts, safe links.
Stateless — UI copy says so.

## Account (`/account`, CUSTOMER)
Avatar initials, name/email, friendly role labels (CUSTOMER→Customer,
ADMIN→Administrator; realm internals like offline_access filtered out),
quick links, session card with sign out. Signed-out state offers sign-in.

## Admin (`/admin/*`, ADMIN)
Workspace rail (brand block, Manage nav with icons, public-site link,
admin identity footer); mobile collapses to top bar. Events list: real
table→row list with artwork thumb, title link, date, seats available/total
(fetched per event), status badge, Open ↗; client-side title filter when
>3 rows; honest drafts limitation banner. Event editor: two-column —
sectioned form (Basics / Publication) + sticky live preview using the
same generative artwork; char counters; inline validation; draft →
publish-or-delete in-session flow with beforeunload guard.

## States
404 and /forbidden are dedicated pages with recovery links; loading uses
geometry-matched skeletons; every list has empty + error + retry.
