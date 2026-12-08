# QA plan

**Status: not authorized, not run.** `AGENT_PROMPT.md` forbids creating or running tests until QA is explicitly approved. Everything below is the plan for that phase. No test has been written or executed. No build has been run.

## Preconditions

| Precondition | Why |
|---|---|
| G-01 resolved | Auth flows cannot be tested without a token |
| G-02 decided | The reservation flow shape must be final before its tests |
| Full stack running | Catalog, Inventory, Booking, Payment, Gateway, Keycloak |
| Test accounts | One CUSTOMER, one ADMIN, one CUSTOMER+ADMIN. Outside the repo. |
| Isolated data | No destructive cases against shared data |

## Acceptance criteria

Derived from the actual contract, not the master plan's assumptions.

| # | Scenario | Expected |
|---|---|---|
| 1 | Guest opens `/` and `/events` | Published events only; no fabricated fields |
| 2 | Guest opens `/events/:id` for a draft id | `404` treatment, no existence hint |
| 3 | Invalid date range | Request not fired; field error; input preserved |
| 4 | Search returns nothing | "No results" with clear-filters, not an error |
| 5 | Guest opens seats | Seats and availability render without a token |
| 6 | Guest clicks reserve | Sign-in with return path; selection restored after login |
| 7 | Two users reserve the same seat | At most one `CONFIRMED`; the other gets `409` and a refreshed grid |
| 8 | Seat taken during selection | Conflict explained; valid seats retained; no auto-submit |
| 9 | Reserve succeeds | Navigates to `/bookings/:id` with `CONFIRMED` and the server total |
| 10 | Reserve returns `FAILED` | Failure treatment, "no money was charged", reselect link |
| 11 | Reserve times out | Reconcile via `GET /api/bookings`; no duplicate booking |
| 12 | Double-click reserve | One request; button disabled while in flight |
| 13 | Reload `/bookings/:id` | Re-fetches, never renders from local state |
| 14 | Cancel a `HELD` booking | Confirm dialog, then `CANCELLED`, hold released |
| 15 | Cancel a `CONFIRMED` booking | Dialog says simulated refund; status `CANCELLED` |
| 16 | Customer opens another's booking id | `404`, no data, no existence hint |
| 17 | Admin opens a customer route | Navigation prevents it; direct URL gives `403` |
| 18 | Customer opens `/admin` | Forbidden, no loop |
| 19 | Admin creates and publishes | Seats provisioned; read-only summary; public link |
| 20 | Publish with Inventory down | `503`, draft retained, form preserved, explicit retry |
| 21 | Admin leaves a saved draft | Warning shown; no fake persistence |
| 22 | Logout / user switch | All customer state cleared; no cross-account leak |
| 23 | 320 / 390 / 768 / 1440 widths | No clipped text, no obscured sticky bar, seat grid usable |
| 24 | Keyboard only | Logical focus order, seat grid roving focus, dialogs trap and restore |
| 25 | Screen reader | Seat state announced with label + status + price; timer announces only at milestones |
| 26 | Reduced motion | No transitions |
| 27 | AI entry point | Absent. No dead nav item. |

## Test layers (after authorization)

**Unit** — pure functions only: seat label natural sort (`A2` < `A10`), money formatting from minor units, hold timer from `expiresAt - now`, status → label/tone mapping including unknown statuses, date range validation.

**Component** — guards, form validation, error mapping, seat grid keyboard behaviour, dialog focus.

**Integration** — HTTP client against a mock server: `400/401/403/404/409/429/503` handling per route, `409` conflict recovery, reconcile-before-retry.

**E2E** — Playwright against the real dev stack with approved test accounts. Cases 1–22 above. Screenshots at 390/768/1440.

**Accessibility** — axe on every route, plus a manual keyboard and screen-reader pass. Automated tools do not catch everything; the manual pass is not optional.

## Performance targets (proposed, not measured)

| Metric | Target |
|---|---|
| LCP | ≤ 2.5s p75 |
| INP | ≤ 200ms p75 |
| CLS | ≤ 0.1 p75 |

Lab values are not field proof. These are targets for the build, not claims about it.

## Anti-slop review

Checked against `DESIGN.md`, not by taste:

- Every primary CTA performs a real, supported operation.
- No placeholder navigation, no mystery icons, no decorative landing-page furniture.
- Visual consistency across all routes: same tokens, same control heights, same focus ring.
- Every state has a next action.
- Mobile seat selection and reservation are first-class, not an afterthought.
- Screenshots compared to the spec, not praised.

## What will not be claimed

No test, build, migration or runtime result will be reported as passing unless it was executed and observed in that session. If a phase cannot be verified, it ships with an explicit "not verified" note.
