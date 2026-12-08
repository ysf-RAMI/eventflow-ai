# Implementation plan

Reality check first: **there is no Angular app.** `frontend/angular-app/` holds one README. F01 is a bootstrap, not an extension.

## Dependency gates

Nothing below F01 can complete without these. All three are in `GAPS.md`.

| Gate | Blocks | Status |
|---|---|---|
| **G-01** Keycloak SPA client | Every authenticated flow | Open — needs your approval |
| **G-02** Checkout shape decision | P05 design | Open — recommend option A (adapt UI) |
| **G-05** Admin draft read API | Admin edit/reopen | Open — recommend accepting create-only for now |

G-03 (AI route) is deliberately **not** a gate: F01–F05 ship without the assistant.

## Version decision

No Angular version exists in the repo, so this is a choice, not a discovery. Node is `v24.13.1`, npm `11.8.0` on this machine.

**Proposal:** latest stable Angular, standalone components, strict TypeScript, signals for local state, RxJS for cancellation and debounce, Angular CDK for dialog/overlay/focus, SCSS with CSS custom properties from `tokens.json`.

**No SSR.** Public SEO is a real question but it is a separate decision with its own infrastructure cost. Not bundled into a UI build.

**Dependencies, each with a reason:**

| Package | Why | Alternative rejected |
|---|---|---|
| `@angular/cdk` | Dialog, overlay, focus trap, a11y primitives | Hand-rolled focus traps are where a11y goes wrong |
| `keycloak-js` | Official adapter, PKCE, token lifecycle | Hand-rolled OIDC is a security risk |
| `@fontsource/inter`, `@fontsource/space-grotesk` | Self-hosted fonts, no network dependency | Google Fonts CDN adds a runtime dependency and a privacy question |

No state library. No UI kit. No icon package beyond one outline set. No charting.

## Phases

Each phase ends with a change report listing files changed and what was actually run. No phase claims success it did not observe.

### F01 — Foundation

| Task | Output |
|---|---|
| F-010 Scaffold | Angular workspace at `frontend/angular-app/`, strict mode, standalone, routing, SCSS |
| F-011 Tokens | `styles/_tokens.scss` generated from `tokens.json`; typography, spacing, focus, motion |
| F-012 Shells | Public, customer, admin shells; lazy routes; 404 and forbidden |
| F-013 Core | Runtime config loader, HTTP interceptors (auth, error mapping), typed API clients |
| F-014 Shared UI | Header, empty/error state, skeleton, status badge, money formatter, confirm dialog |

**Exit:** app boots, routes navigate, tokens render, error mapping works against a stubbed client. Auth adapter wired but inert until G-01.

### F02 — Public discovery

| Task | Output |
|---|---|
| F-020 Home | Hero, event grid, artwork generator |
| F-021 Explore | Search, date filters, URL state, debounce, cancellation |
| F-022 Detail | Two-column layout, availability, guest path to seats |

**Exit:** real published events render from a live gateway. Deep links work. Empty/error states handled. **Requires the stack running** — this is the first phase that needs a real backend.

### F03 — Seat selection and reservation

| Task | Output |
|---|---|
| F-030 Inventory client | Typed seat + availability adapters |
| F-031 Seat grid | Accessible grid, list fallback, legend, natural label sort |
| F-032 Selection | Local store, summary panel, conflict recovery |
| F-033 Reserve | Single-call create, `409`/`503`/timeout handling, reconcile-before-retry |

**Exit:** a real booking id and server total come back from a real POST. No optimistic holds.

### F04 — Bookings

| Task | Output |
|---|---|
| F-040 Result page | Status-driven result view |
| F-041 My bookings | List, filters, event title resolution |
| F-042 Detail | State display, cancel with correct copy |
| F-043 Cancellation | Confirm dialog, simulated-refund language, error retention |

**Exit:** server-truth states, reload-safe, no cross-account leakage.

### F05 — Admin

| Task | Output |
|---|---|
| F-050 Admin shell | Rail, compact controls, table |
| F-051 Published list | Real list, honest count, draft limitation notice |
| F-052 Create form | Validation, timezone qualifier, unsaved warning |
| F-053 Publish/delete | `503` recovery, confirm dialogs, read-only after publish |
| F-054 Gap documentation | In-product notice + `GAPS.md` cross-reference |

**Exit:** admin-only operations work; no fake draft list; failure recovery explicit.

### F06 — Assistant — **gated, not scheduled**

Blocked on G-03. Do not start until a gateway route and service auth exist.

### F07 — Quality — **requires explicit authorization**

Tests are forbidden by `AGENT_PROMPT.md` until QA is approved. Nothing in F07 runs without your word.

## Vertical slice discipline

Each phase ships a working path end to end, not a set of disconnected screens. If the backend is down, the phase stops and reports; it does not substitute fixtures into production code.

Development fixtures, if used at all, live behind a dev-only flag, are labelled `DEMO`, and never become a silent fallback. No fabricated data ships.

## What I will not do

- Replace Angular with anything else.
- Add a backend endpoint to make a screen work.
- Modify the gateway, realm, or any service without explicit approval.
- Create or run tests before QA authorization.
- Claim a build, test or runtime result I did not observe.
- Touch the uncommitted `AGENT_PROMPT.md` deletion or the `.disabled` migrations.

## Immediate next step

Two decisions unblock the build:

1. **G-01** — approve the `eventflow-web` Keycloak client, or give me the client id and redirect URIs.
2. **G-02** — confirm option A (single-action reserve, no checkout page). This is what the code does; B requires a backend change.

With those, F01 starts immediately and F02–F04 follow. Without G-01, the frontend can only ever be a public catalogue.
