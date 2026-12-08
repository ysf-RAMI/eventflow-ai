# Visual QA

Screenshots and computed-style checks per page at 360/768/1024/1440px.

## V3 pass — 2026-12-08

Visual verification of the Design System V3 "Pure Light" migration.

| Item | Result |
|---|---|
| Pages verified | home, explore, event detail, seat select, assistant, bookings, account, admin events, admin editor, login; desktop + mobile captures |
| Screenshots | `frontend/screenshots/v3/` (per page/state) and `frontend/screenshots/v3-responsiveness/` (320/390/768/1920 per page) |
| Dark-residue audit | `DARK_RESIDUE_AUDIT.md` — runtime sweep found only directive-compliant dark elements (charcoal `.btn-primary`, skip-link, semantic status dot); static grep clean outside artwork allowances |
| Review passes | **Two**: (1) first capture pass, which surfaced the axe contrast findings on `--ink-faint` and lime-family text; (2) post-contrast-fix recapture after re-tuning `--ink-faint #68727E` and introducing `--signal-text #5A7000` |
| Contrast | `COLOR_CONTRAST_REPORT.md` — axe-core 0 violating nodes, desktop 1440 + mobile 390 |
| Responsive | `RESPONSIVE_CHECK.md` — no horizontal overflow 320–1920 |

| Date | Page | Viewport | Result | Notes |
|---|---|---|---|---|
| 2026-12-08 | All pages (V2 redesign) | 360–1920 | PASS | Full matrix in `redesign/VISUAL_QA.md`; per-page rubric 89–92/100 |
| 2026-12-08 | All pages (V3 light) | 320–1920 | PASS | First capture pass + post-contrast-fix recapture; screenshots in `frontend/screenshots/v3/`, `v3-responsiveness/` |
