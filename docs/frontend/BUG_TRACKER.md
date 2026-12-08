# Bug tracker

| ID | Severity | Description | Status | Fix |
|---|---|---|---|---|
| BUG-01 | Critical | Client-supplied `priceCents` trusted for booking total | FIXED | B-01: total derived from Inventory hold response |
| BUG-02 | Medium | Failed create leaves booking stranded in HELD | FIXED (impl) | B-02: catch sets FAILED and saves |
| BUG-03 | Blocker | No gateway route to /api/agent/chat | VERIFIED | G-03 done; chat returns real Groq reply via gateway (HTTP 200) |
| BUG-04 | Blocker | No Keycloak SPA client | FIXED | eventflow-web client created in running Keycloak; realm export update pending |
| BUG-05 | Info | `REST.md` documents wrong booking paths | OPEN (docs) | API_MATRIX.md is authoritative; REST.md update pending |
| BUG-06 | Info | Booking entity leaks customerId/inventoryHoldId | OPEN (backend, optional) | Frontend never renders/persists them |
| BUG-07 | High | `/admin/*` routes shadowed by public layout `**` wildcard — admin pages unreachable (NotFound) | FIXED | Reordered routes: `admin` block before `path:''` public layout |
| BUG-08 | Medium | Mobile (390px) horizontal overflow on seat-select — grid column `1fr` let seat grid min-content widen page | FIXED | `minmax(0,1fr)` + `min-width:0` on `.main-col`; scrollWidth 564→375 |
| BUG-09 | High | Public routes never called `auth.init()` — header showed signed-out, reserve CTA stayed disabled | FIXED | `auth.init()` in `app-header` constructor |
| BUG-10 | Blocker | `/api/agent/chat` 401/503: gateway required auth, service required auth, `GROQ_API_KEY` empty | FIXED | POST /api/agent/chat permitAll at gateway + service (rate-limited, JWT optional); Groq key pulled from Infisical into gitignored `.env` |

## Remediation bugs fixed 2026-12-08

| ID | Severity | Description | Status | Fix |
|---|---|---|---|---|
| BUG-11 | High | AI assistant named currencies ("dollars", `$`, `€`) for amounts that are unitless cents | FIXED | System prompts (`ChatClientConfig`) and MCP tool descriptions now forbid naming any currency; frontend renders bare amounts |
| BUG-12 | Medium | UI copy claimed "drafts cannot be reopened after you leave this page" — false since the admin draft read path and draft editing shipped | FIXED | Claim removed; `/admin/events/manage` lists drafts and `/admin/events/:eventId/edit` edits them; published events remain immutable by contract |

## F09 remediation bugs found & fixed (2026-12-08)

| # | Severity | Issue | Status |
|---|---|---|---|
| F09-B1 | High | Draft event artwork publicly accessible via GET /artwork | FIXED — adminView gate + tests |
| F09-B2 | High | Upload validation trusted client MIME only | FIXED — magic bytes + ImageIO decode + caps |
| F09-B3 | High | JDK ImageIO cannot decode WebP → all WebP uploads would fail | FIXED — imageio-webp 3.12.0 |
| F09-B4 | Medium | Old artwork file deleted inside tx, before commit | FIXED — afterCommit/rollback sync |
| F09-B5 | Medium | Stable artwork URL + 7d cache → stale images after replace | FIXED — content-hash keys + ?v= param |
| F09-B6 | Low | No admin remove-artwork path | FIXED — DELETE endpoint + UI |
| F09-B7 | Low | No multipart size limits aligned with 5MB service cap | FIXED — 5MB/6MB + 413 handler |
| F09-B8 | Info | "Sticky header mid-page" screenshot | NOT A BUG — fullPage capture artifact |

## Data audit note (2026-12-08)

- Booking `4d45ade0-f293-4df2-9ed7-61a2093e7ba9` (CONFIRMED, total_cents=1)
  verified as pre-redesign test data: its seat `2cfdabdc-…` now costs 46800
  cents; the 1-cent price was snapshotted at hold time before seats were
  repriced. Price-at-hold-time snapshot behavior is correct; no security
  issue. Row retained per instruction not to delete user data.
