# Test report

Tests are executed and recorded here. Nothing is claimed without evidence.

| Date | Suite | Command | Result | Evidence |
|---|---|---|---|---|
| 2026-12-08 | F08 redesign regression | `npm run build` + Playwright live pass | PASS | 0 console errors; 0 h-overflow at 360/390/768/1024/1440/1920; booking/auth/admin/AI flows verified; evidence `frontend/screenshots/iterations/v2-*` + `redesign/REGRESSION_TEST_REPORT.md` |
| 2026-12-08 | Logout | Header sign-out → Keycloak end-session | PASS (was FAIL) | Fixed via `logoutMethod:'POST'` (id_token_hint); verified session terminated |

## F09 remediation test results (2026-12-08)

`mvn -B test` in catalog-service (maven:3.9.9-eclipse-temurin-21-alpine container):

- ArtworkStorageServiceTest: 17/17 PASS — PNG/JPEG/WebP save+load, content-type
  mapping, immutable key reuse, MIME spoofing, invalid signatures, oversize,
  excessive dimensions, malformed image, traversal keys, delete, missing key.
- EventServiceArtworkTest: 12/12 PASS — draft artwork denied publicly /
  allowed for admin, published access, null/missing file, upload lifecycle
  (new key set, previous deleted, orphan cleanup on persistence failure),
  remove idempotency, event-delete file cleanup.
- Total: 29 tests, 0 failures. BUILD SUCCESS.

Live verification (docker compose stack):
- POST artwork as admin1 via UI -> 200, DB artwork_key updated to
  events/<id>/149151b0ac20.webp, file written under media bind mount.
- Previous flat file deleted only after commit (verified on disk).
- DELETE artwork -> artwork_key NULL, file removed post-commit, UI shows
  theme fallback.
- GET /api/events/{id}/artwork -> 200 image/webp for all 5 published events.
- Anonymous POST artwork -> 401 (unchanged).
- Angular production build: PASS (524.92 kB; pre-existing budget warnings).
