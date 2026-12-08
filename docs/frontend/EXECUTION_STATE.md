# Execution state

Updated at each meaningful checkpoint so the mission can resume accurately.

| | |
|---|---|
| **Last updated** | 2026-12-08 (V3 migration complete) |
| **Current phase** | Design System V3 migration — **complete and verified** |
| **Overall** | V3 shipped; remaining: final integration package |

## Environment (verified this session)

| Component | Status | Evidence |
|---|---|---|
| Docker stack | **Running, all healthy** | `docker compose ps` — 14 containers |
| Gateway | `http://localhost:8080` → `200` | `GET /api/events` returned `[]` |
| Keycloak | `http://localhost:8180`, realm `eventflow` | Admin token obtained |
| Catalog | 4 published events, 76–90 seats each | `GET /api/events` |
| Node / npm | `v24.13.1` / `11.8.0` | `node -v` |
| Java (host) | 1.8 only — **not usable for builds** | `java -version` |
| Maven (host) | not installed | `mvn -v` failed |
| Backend builds | via Docker only | `docker compose build` |

**Consequence:** backend changes must be built through Docker, not the host toolchain. Frontend builds use the host Node.

## Keycloak setup (done this session)

| Item | Value |
|---|---|
| SPA client | `eventflow-web` — public, PKCE S256, redirect `http://localhost:4200/*`, web origin `http://localhost:4200` |
| Test client | `eventflow-test` — public, direct grants enabled (test only, not shipped) |
| Customer user | `customer1@eventflow.test` / `Customer123!` — role `CUSTOMER` |
| Admin user | `admin1@eventflow.test` / `Admin123!` — roles `ADMIN` + `CUSTOMER` |
| Customer sub | `ec60b079-4441-4d8f-b2d6-1b9b826cb5ed` |
| Admin sub | `59439a58-4d5b-4b9c-891e-3d0c6da71449` |

**Note:** these exist in the running Keycloak container only. They are not yet in `keycloak/realm-eventflow.json`. Committing them to the realm export is a follow-up task (test credentials must not be committed; the `eventflow-web` client definition should be).

## Seed data (created this session)

| Event | Date | Id |
|---|---|---|
| Late Night Jazz Quartet | 2027-01-22T21:00 | `c4c9e711-126a-42e7-afaa-bcc1fa2fbd13` |
| Neon Harbour Live | 2027-02-14T20:00 | `92e80fc8-0ffc-4581-908f-4111665b1362` |
| Design Systems Summit | 2027-03-05T09:30 | `2c7e5159-017c-4876-a49d-d0b3a79923cf` |
| Independent Film Weekend | 2027-04-11T14:00 | `70d4fcb7-faa7-46aa-915d-d909fb5ab33b` |

All `PUBLISHED` with provisioned seats (76–90 each, section `GENERAL`, labels `A1..`).

## Backend changes made

### B-01 — Authoritative seat pricing (G-04) — **VERIFIED**

| | |
|---|---|
| Files | `booking-service/.../feign/InventoryServiceRestClient.java`, `booking-service/.../service/BookingService.java` |
| Change | `HoldResponse` now deserialises Inventory's `seats[]` (`seatId`, `label`, `priceCents`). The booking total and every `BookingItem.priceCents` are derived from that server response. The client's `priceCents` is accepted in the DTO for compatibility but **never used**. |
| Proof of defect | Before fix: seat A1 real price `46800`, sent `priceCents=1` → `CONFIRMED` with `totalCents=1`. |
| Proof of fix | After fix: seat A2 real price `56600`, sent `priceCents=1` → `CONFIRMED` with `totalCents=56600`. |
| Build | `docker compose build booking-service` — compiled clean |

### B-02 — Orphaned HELD bookings (G-06) — **IMPLEMENTED, not yet regression-tested**

| | |
|---|---|
| File | `booking-service/.../service/BookingService.java` |
| Change | The `catch (RuntimeException)` block now sets `FAILED` and saves before rethrowing, so a failed chain never leaves a booking stranded in `HELD`. |

## Task board summary

| Phase | Status |
|---|---|
| F00 research + planning | **DONE** — 9 docs in `docs/frontend/` |
| G-01 Keycloak SPA client | **DONE** — client created and token verified through gateway |
| G-02 booking flow decision | **DONE** — Option A adopted |
| B-01 price integrity | **DONE + VERIFIED** |
| B-02 orphaned HELD | **IMPLEMENTED** |
| F01 Angular bootstrap | **IN_PROGRESS** |
| F02–F07 | TODO |

## Resume instructions

1. Read this file, then `TASK_BOARD.md`.
2. Docker stack should already be running; verify with `docker compose ps`.
3. Test tokens: use client `eventflow-test` with the users above.
4. Continue from the first `IN_PROGRESS` or `TODO` task in `TASK_BOARD.md`.

## F08 addendum (2026-12-08)

- **DONE**: full visual redesign (Design System V2 "Ink & Signal"), all pages rewritten, generative event artwork, assistant/booking/admin/account redesigns, mobile overflow fix, logout fix.
- **Verified**: build passes; 0 console errors; 0 overflow at 6 viewports; live booking/auth/admin/AI flows.
- **BLOCKED (external)**: Cloudflare R2 storage for real event images — account `0bfb3404…dc90` has R2 disabled ("Please enable R2 through the Cloudflare Dashboard"). Creds staged in `.env` (`R2_*`, bucket `eventflow-media`). Needs one-time dashboard enablement, then artwork integration can proceed.
- **Deliverables**: `docs/frontend/redesign/*` (14 docs), `frontend/screenshots/{baseline,references,iterations,final,comparisons}`, `frontend/eventflow-premium-redesign-screenshots.zip` (17 final + 30 iteration captures).

## F10 addendum (2026-12-08, later)

- Independent review (subagent) of artwork stack: 0 HIGH; fixed MEDIUM
  (imgSrc URL-scheme whitelist vs javascript:/file:), LOW (encoded-traversal
  test coverage, object-URL revoke on dialog close). 29/29 tests still pass.
- Performance: all page routes converted to lazy loadComponent — initial
  bundle 524.92 kB -> 334.19 kB (500 kB budget warning resolved).
- MCP smoke: catalog /mcp initialize OK inside compose network; ai-agent
  CATALOG_MCP_URL/INVENTORY_MCP_URL/BOOKING_MCP_URL env-configured.
- Data audit: 1-cent CONFIRMED booking verified as pre-reprice test data;
  price-at-hold snapshot correct; retained.

## F11 addendum (2026-12-08) — draft management + review fixes

- New `GET /api/events/manage` (ADMIN) returns all events incl. drafts;
  `GET /api/events/{id}` now lets admins fetch drafts (adminView flag, same
  pattern as artwork). Public/customer behavior unchanged (404 for drafts).
- Admin events page uses /manage — drafts listed with Draft badge, artwork
  manager works on drafts (adminView), banner updated.
- Verified: anon GET /manage → 401; admin list shows 5 events; artwork
  thumbnails load with ?v= content-hash URLs.
- Independent review fixes applied (URL-scheme whitelist, object-URL revoke,
  traversal tests); 29/29 tests pass; Angular build 334 kB initial.

## V3 addendum (2026-12-08) — Design System V3 migration: COMPLETE + VERIFIED

- **Done**: whole-app migration from dark "Ink & Signal" V2 to light
  "Pure Light / Editorial White" V3. Token API preserved (value swap in
  `styles.scss`); all 18 mandatory + 7 conditional component edits from
  `V3_MIGRATION_AUDIT.md` landed; `--canvas-glass` chrome; charcoal primary
  buttons; AA `--ink-faint #68727E` and `--signal-text #5A7000`.
- **Fonts**: self-hosted variable Fraunces / Inter / JetBrains Mono (woff2).
- **Keycloak**: login theme restyled to V3 (class-mapping + `login.css`, no
  FTL forks); `eventflow-web` public PKCE S256 client persisted.
- **Verified**: axe-core 0 violating nodes (10 runs: 5 pages × desktop 1440 +
  mobile 390); no horizontal overflow 320–1920 (`RESPONSIVE_CHECK.md`);
  dark-residue audit clean (`DARK_RESIDUE_AUDIT.md` — only directive-compliant
  charcoal buttons, skip-link, status dot); live flows confirmed (booking ref
  `9A8B9BC2`, AI chat via MCP). Two visual review passes; screenshots in
  `frontend/screenshots/v3/` and `v3-responsiveness/` (`VISUAL_QA.md`).
- **Docs**: new V3 spec + guidelines (`DESIGN_SYSTEM_V3.md`,
  `DESIGN_DECISIONS.md`, `COMPONENT_GUIDELINES.md`, `COLOR_CONTRAST_REPORT.md`,
  `RESPONSIVE_GUIDELINES.md`, `MOTION_GUIDELINES.md`); V2 redesign docs marked
  superseded.
- **REMAINS**: final integration package only (bundle the V3 deliverables;
  R2 artwork enablement still blocked externally — see F08 addendum).
