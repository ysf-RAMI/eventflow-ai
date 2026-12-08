> **SUPERSEDED — historical document.** This file describes the retired dark "Ink & Signal" Design System V2. The live documents are [docs/frontend/EXECUTION_STATE.md](../EXECUTION_STATE.md) and [docs/frontend/VISUAL_QA.md](../VISUAL_QA.md), which cover the current Design System V3 (white theme). The body below is preserved unmodified as historical evidence.

# F08 Execution State

Last updated: 2026-12-08 (post-implementation verification pass).

## Status: implementation complete, verification pass done

### Done
- Audit + reference research + 3 directions + decision doc (previous phase).
- Design System V2 tokens in `styles.scss`; fonts Fraunces/Inter/JB Mono.
- Rewritten: header, footer, public layout, home, explore, event-detail,
  seat-select, seat-grid, seat-legend, selection-summary, bookings,
  booking-detail, assistant, account, admin-events, admin-event-new,
  admin-layout, confirm-dialog, event-card, event-artwork, state-block,
  status-badge.
- Logout bug FIXED (`logoutMethod:'POST'` → id_token_hint flow) and
  verified end-to-end.
- Build passes; live DOM verification across 6 viewports; screenshots in
  `frontend/screenshots/iterations/`.
- Docs: all redesign deliverables written (see directory listing).

### Verified live
- 0 console errors all pages; 0 horizontal overflow 360→1920.
- Real Groq/RAG answer with citation; real booking data; admin flows.

### Not done / optional follow-ups
- Keycloak login theme (realm-default).
- axe-core CI integration.
- Assistant CSS budget warning (4.73 vs 4 kB).
- `final/` populated (17 accepted captures), `comparisons/` documented in
  VISUAL_QA.md, `eventflow-premium-redesign-screenshots.zip` built (11.9 MB),
  F07 docs updated with F08 addenda.

### Resume pointer
If session restarts: run `npm run build` in `frontend/angular-app`,
dev server `ng serve` on :4200, stack via docker compose.
**Open blocker:** Cloudflare R2 must be enabled in the dashboard
(account `0bfb3404a18bdbdc6e08a6243937dc90`, bucket `eventflow-media`,
creds in `.env` as `R2_*`). Once enabled: upload editorial event images,
then extend catalog Event with an image field and update
`event-artwork.ts` to prefer the real image with generative fallback.

## F09 addendum (2026-12-08) — media storage milestone

- R2 abandoned per user direction; local FS storage implemented instead.
- catalog-service: `ArtworkStorageService` + `V2__add_event_artwork.sql`
  (applied), `POST/GET /api/events/{id}/artwork`, `artworkUrl` in
  EventResponse. Upload ADMIN-only (401 anon verified); GET public.
- docker-compose: `${EVENTFLOW_MEDIA_HOST_DIR:-./data/eventflow-media}`
  → `/app/media`; `.env` points at `C:/Users/i/Desktop/DO/storage/eventflow-media`.
- Frontend: `app-event-artwork` chain = stored artwork → theme WebP
  (5 original illustrations in public/artwork/) → typographic fallback.
- All 5 published events seeded with per-event WebP artwork; verified
  serving + rendering (0 broken images on home).
- Deliverable: `DO-deliverables/EventFlow-F09-Storage-Integration.zip`
  (31.2 MB) with DELIVERY_MANIFEST.md + CHANGELOG.md + .env.example.

## F09 remediation + F10 admin artwork (2026-12-08, continued)

Independent-audit fixes, all verified:

- A1 draft artwork: `artwork(id, adminView)` throws EventNotFoundException
  for non-PUBLISHED unless caller has ROLE_ADMIN; controller derives the flag
  from Authentication authorities. Unit-tested both ways.
- A2 real validation: magic-byte format detection + declared-MIME match +
  ImageIO decode + dimension/pixel caps (4096px, 16MP) + 5MB limit;
  TwelveMonkeys imageio-webp added so WebP decodes. Spring multipart limits
  configured (5MB file / 6MB request); 413 handler added.
- A3 cache: keys are content-addressed `events/<uuid>/<sha256-12>.<ext>`;
  artworkUrl embeds `?v=<version>` so re-uploads get a new URL. Verified live:
  upload -> artworkUrl changed -> old file deleted post-commit.
- A4 tx consistency: new file saved first, DB updated, old file deleted in
  afterCommit; rollback deletes the new file; saveAndFlush failure deletes
  orphan immediately; event delete cleans file afterCommit.
- A5 tests: spring-boot-starter-test added; 29 tests (17 storage + 12
  service) — ALL PASS via `mvn test` in maven:3.9.9-eclipse-temurin-21-alpine
  with eventflow-m2 cache volume.
- A6 screenshots: f09-* final captures (desktop+mobile+dialog); sticky-header
  mid-page confirmed as fullPage-capture artifact, documented in INDEX.md.
- A7 packaging: scripts/eventflow-media/seed.mjs + seed-manifest.json
  reproduce media seeding; zip excludes .idea, nested zips, secrets.
- F10 admin UI: ArtworkDialog (pick/validate/preview/progress/replace-confirm/
  remove) wired into admin events rows; EventsApi.uploadArtwork (reportProgress)
  + removeArtwork; verified live as admin1: upload webp -> DB key
  events/<id>/149151b0ac20.webp -> public GET 200 -> UI updated; remove ->
  artwork_key NULL -> theme fallback; re-upload restored.
