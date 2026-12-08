# Security review

| Date | Area | Finding | Disposition |
|---|---|---|---|
| 2026-12-08 | Booking price integrity | Client priceCents was authoritative (BUG-01) | FIXED server-side (B-01), verified live |
| 2026-12-08 | Keycloak | No SPA client existed (BUG-04) | `eventflow-web` public client in `keycloak/realm-eventflow.json`; direct grants disabled; PKCE S256 |
| 2026-12-08 | AI exposure | /api/agent/chat had no route and no service auth (BUG-03) | Gateway route + resource server in ai-agent-service; customer tools scoped to the JWT subject, ADMIN excluded |
| 2026-12-08 | Rate limiting | Keyed on remoteAddr → shared bucket behind gateway | Keyed on X-Forwarded-For first hop |
| 2026-12-08 | Secrets | Test users are provisioned local dev users only; no password material in the repository | Realm export contains no credentials |
| 2026-12-08 | Logout flow | RP-initiated logout unreliable (session persisted) | FIXED — POST logout with id_token_hint |
| 2026-12-08 | Assistant HTML | LLM reply rendered via innerHTML | FIXED — safe Markdown renderer: HTML-escape-first, tag/URL allowlist (http/https links only), then Angular's built-in sanitizer (see `core/markdown.ts`) |
| 2026-12-08 | Artwork storage | Cloudflare R2 credentials in gitignored `.env` | RESOLVED — R2 removed entirely; artwork is stored on the local filesystem by Catalog's `ArtworkStorageService` (F09 remediation); no external storage credentials exist |

## Current posture (verified against source, 2026-12-08)

### Gateway authorization
`api-gateway/.../security/SecurityConfig.java` enforces role checks at the edge: `/internal/**` denied; `GET /api/events/**` and seat/availability reads public; `POST/PUT/PATCH/DELETE /api/events/**` requires `ADMIN`; `/api/bookings/**` requires `CUSTOMER` (per-event admin listing requires `ADMIN`); `/api/holds/**` requires `CUSTOMER`; `POST /api/agent/chat` is public but rate-limited, the rest of `/api/agent/**` authenticated. JWTs are validated as a Keycloak resource server with a realm-role converter. Services additionally enforce `@PreAuthorize`, so a misrouted request still cannot bypass checks.

### Keycloak client
The SPA uses the `eventflow-web` **public** client with **PKCE S256** and redirect/web-origin locked to `http://localhost:4200`. Direct access grants are disabled. No client secret exists client-side.

### Artwork upload validation
Catalog's `ArtworkStorageService` does not trust client MIME: format is detected by magic bytes and must match the declared type, the image must decode (PNG/JPEG/WebP via imageio-webp), dimensions are capped at 4096 px per side / 16 MP, and the file size limit is 5 MB (enforced in the service and in the servlet multipart config). Storage keys are server-generated content hashes under `events/<uuid>/`; path traversal and absolute keys are rejected. Draft artwork is not publicly readable (admin-only preview); writes are atomic and tied to the DB transaction.

### AI Markdown rendering
The assistant renderer (`frontend/angular-app/src/app/core/markdown.ts`) escapes the entire input to HTML entities first, so raw HTML can never reach the DOM; only allowlisted constructs are reintroduced (headings, lists, tables, code, bold/italic, `[n]` citations, links with http/https schemes only), and the output still passes through Angular's `DomSanitizer` as a second boundary.

### Data model
No currency exists anywhere in the model — `priceCents`/`totalCents` are unitless cent amounts. Nothing in the UI or AI output names a currency (system prompts and MCP tool descriptions explicitly forbid it), so no display code can misstate the unit.

### MCP connections
The AI agent connects to Catalog, Inventory, and Booking MCP endpoints **server-side only**, over the internal Compose network (`CATALOG_MCP_URL` / `INVENTORY_MCP_URL` / `BOOKING_MCP_URL` point at internal hostnames). The browser never reaches MCP endpoints; all user-facing AI traffic goes through the gateway's `/api/agent/chat`.
