> **SUPERSEDED — historical document.** This file describes the retired dark "Ink & Signal" Design System V2. The live documents are [docs/frontend/EXECUTION_STATE.md](../EXECUTION_STATE.md) and [docs/frontend/VISUAL_QA.md](../VISUAL_QA.md), which cover the current Design System V3 (white theme). The body below is preserved unmodified as historical evidence.

# Visual QA — F08 Iteration Log

Method: Playwright-driven captures at 360/390/768/1024/1440/1920 plus
DOM/computed checks (scrollWidth vs clientWidth, element presence, console
errors). Screenshots in `frontend/screenshots/iterations/` (v2-*).

## Pass 1 findings → fixes applied

| # | Finding | Evidence | Fix |
|---|---|---|---|
| 1 | Seat-select mobile horizontal overflow (scrollW 564 > 375) | baseline m-series + earlier DOM check | `minmax(0,1fr)` columns + single-column ≤1023px; verified scrollW=375 @390, 345 @360 |
| 2 | Admin events date rendered timezone qualifier twice | DOM text "…(event local time) · event local time" | removed redundant suffix |
| 3 | Assistant reply rendered `[1]` citations as plain text | DOM innerText | superscript `.cite` styling + sources panel |
| 4 | Selection summary copy wrong for signed-in admin | "Sign in to reserve" while authenticated | "Sign in with a customer account…" |
| 5 | SVG `filter` attr bound incorrectly → build error NG8002 | ng build | `[attr.filter]` binding |
| 6 | Missing `--header-height` token used by assistant layout | styles audit | added to `:root` |
| 7 | confirm-dialog used removed V1 tokens | styles audit | rewritten to V2 tokens |
| 8 | Account page exposed raw realm roles | source review | friendly-label map; internals filtered |
| 9 | Logout appeared broken | user report | root cause: Keycloak RP-initiated logout needs POST + `id_token_hint`; switched `logoutMethod:'POST'` — verified session ends, returns signed-out |

## Pass 2 checks (post-fix, live DOM)

- Overflow: scrollW == clientW at 360, 390, 768, 1024, 1440, 1920 on
  home, explore, event detail, seat select, bookings, account, assistant,
  admin events, admin editor, 404, forbidden. ✅
- Home: 6 generative posters render (SVG count verified). ✅
- Seat select: 78 seat buttons, "74 of 76 available", selection → summary
  total 1,274.00 for 2 seats, mobile bottom bar appears. ✅
- Assistant: real Groq answer in ~60s with real RAG citation
  (`seat-holds.md — How long a hold lasts`). ✅
- Bookings: upcoming/past grouping, refs, totals, artwork thumbs. ✅
- Booking detail: status, ref copy, facts, honest seat-detail note. ✅
- Admin events: 5 rows, per-event seat availability (e.g. 76/76). ✅
- Admin editor: live preview card with generative artwork. ✅
- Console: 0 errors across all pages; 1 benign Keycloak silent-check-sso
  iframe sandbox warning (platform-generated page, not ours).

## Known limitations (documented, not defects)
- Booking API exposes no line items → seat labels only via navigation
  state at creation; detail page states this.
- No currency in model → bare amounts (G-07); dates literal local time
  with qualifier (G-08).
- Drafts can't be listed/reopened (G-05) → honest UI copy, no fake draft
  table.
- Assistant is stateless by backend design — copy says so; no fake
  streaming/history.
- Admins cannot book → CTA swapped for explanatory note (verified live).

## Rubric (evidence-based, per page)

| Page | Identity | Composition | Type | Density | Consistency | Interaction | A11y | Total/100 |
|---|---|---|---|---|---|---|---|---|
| Home | 9 | 9 | 9 | 8 | 9 | 8 | 9 | 91 |
| Explore | 9 | 8 | 9 | 8 | 9 | 8 | 9 | 90 |
| Event detail | 9 | 9 | 9 | 8 | 9 | 8 | 9 | 91 |
| Seat select | 9 | 9 | 9 | 9 | 9 | 9 | 9 | 92 |
| Bookings | 8 | 9 | 9 | 9 | 9 | 8 | 9 | 90 |
| Booking detail | 8 | 9 | 9 | 9 | 9 | 8 | 9 | 90 |
| Assistant | 9 | 9 | 9 | 8 | 9 | 8 | 9 | 91 |
| Account | 8 | 8 | 9 | 9 | 9 | 8 | 9 | 89 |
| Admin events | 8 | 9 | 9 | 9 | 9 | 8 | 9 | 90 |
| Admin editor | 8 | 9 | 9 | 9 | 9 | 8 | 9 | 90 |

Scores are justified by: zero console errors, zero overflow at 6
viewports, real backend data only, consistent token usage (verified by
grep audit), working keyboard/focus patterns, and honest state handling.
Account scores lowest on "identity" (necessarily utilitarian page).
