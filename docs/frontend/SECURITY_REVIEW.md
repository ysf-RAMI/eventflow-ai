# Security review

| Date | Area | Finding | Disposition |
|---|---|---|---|
| 2026-12-08 | Booking price integrity | Client priceCents was authoritative (BUG-01) | FIXED server-side (B-01), verified live |
| 2026-12-08 | Keycloak | No SPA client existed (BUG-04) | eventflow-web created; direct grants disabled; PKCE S256 |
| 2026-12-08 | AI exposure | /api/agent/chat had no route and no service auth (BUG-03) | Gateway authenticated() + resource server in ai-agent-service; customer tools only for CUSTOMER non-ADMIN via JWT sub |
| 2026-12-08 | Rate limiting | Keyed on remoteAddr → shared bucket behind gateway | Keyed on X-Forwarded-For first hop |
| 2026-12-08 | Secrets | Test credentials are container-only, not committed | Realm export must not contain passwords |
| 2026-12-08 | Logout flow | RP-initiated logout unreliable (session persisted) | FIXED — POST logout with id_token_hint |
| 2026-12-08 | Assistant HTML | LLM reply rendered via innerHTML | MITIGATED — escape-then-allowlist (bold/code/citations/safe links only) |
| 2026-12-08 | R2 credentials | Cloudflare token + S3 keys stored in gitignored `.env` | ACCEPTED for local dev; R2 not yet enabled on account (dashboard action required) |

## F09 addendum — artwork storage hardening

- Artwork GET now enforces publication status: drafts return 404 to public,
  ADMIN role required for preview (verified in unit tests; anonymous POST
  still 401 via @PreAuthorize + gateway).
- Upload validation no longer trusts client MIME: magic bytes identify the
  format, declared type must match, ImageIO must decode, dimensions capped at
  4096px/16MP, 5MB limit enforced in service AND servlet multipart config.
- Keys are server-generated content hashes under events/<uuid>/ — clients
  cannot supply paths; resolve() rejects traversal/absolute keys.
- Filesystem writes are atomic (tmp + move); old artwork deleted only after
  DB commit; rollback removes the new file — no dangling references.
- Versioned artworkUrl (?v=<content-hash>) prevents stale-cache serving.
