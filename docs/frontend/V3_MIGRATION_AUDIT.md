# V3 Migration Audit — Dark "Ink & Signal" (V2) → Light White Theme (V3)

**Scope:** every file under `frontend/angular-app/src/app` (42 files), read in full.
**Reference:** global tokens in `frontend/angular-app/src/styles.scss` (V2 values listed in Appendix A).
**Method:** full read of each component's template + inline styles, cross-checked with a repo-wide grep for hex/rgb/rgba/gradient/shadow/backdrop-filter/color-scheme patterns (line numbers verified by grep).
**No files were modified.**

---

## 0. Recurring patterns (taxonomy used below)

| Code | Pattern | Why it breaks on light |
|---|---|---|
| P1 | **Translucent dark-canvas glass** — `rgba(19,17,20,.8x)` / `rgba(27,26,30,.94)` / `rgba(10,9,12,.6)` + `backdrop-filter: blur()` | Hardcodes the V2 canvas `#131114` / surface `#1b1a1e`. On a white canvas these render as dark slabs; must become tokenized translucent canvas (`color-mix(in srgb, var(--canvas) …%)` or new `--canvas-glass` token) |
| P2 | **Signal-tint literals** — `rgba(217,255,61,.15–.55)`, `#e4ff70`, `#e6ff70` | Duplicates `--signal`/`--signal-dim` as literals; V3 changes the accent, so every literal desyncs. Borders at .25–.3 alpha also lose meaning on white |
| P3 | **Text-over-artwork chips & scrims** — dark chips `rgba(8–10, …, .58–.74)` + white text | Light-*safe*: white text on a dark scrim works on any canvas theme. Keep as-is (they sit over artwork, never over the page canvas), but they must stay paired with their scrim |
| P4 | **Dark-tuned shadows / glows** — `rgba(0,0,0,.4+)`, signal glow `rgba(217,255,61,.18)` | Shadows are near-invisible deltas on white; the signal glow disappears entirely. Token-level (`--shadow-*`) plus two component literals |
| P5 | **Poster fallback palette** (event-artwork `THEMES`) | Artwork-inherent dark palettes (posters are editorial dark art). OK to keep — but one *token* leak inside them must be fixed (see event-artwork.ts) |
| P6 | **Signal-tint borders echoing global badge/banner borders** — `rgba(91,217,138,.3)` etc. | Same values exist in `styles.scss`; on light theme the dim-tint backgrounds flip to light tints and these literals must follow the token redefinition. Low priority, token-aligned |

---

## 1. Per-file audit

### `app.ts`, `app.config.ts`, `app.routes.ts`, `app.spec.ts`
No styles or color-bearing templates. **Verdict: no styling — nothing to migrate (0 edits).**

### `core/*` (api/, auth/, config.ts, format.ts, models.ts, http/auth.interceptor.ts)
Logic only; verified no hex/rgba/color values. **Verdict: no styling — nothing to migrate (0 edits).**

---

### `layouts/public-layout.ts`
No colors. `padding-bottom: 84px` clears the fixed mobile tab bar (layout only).
**Verdict: token-only (safe after token swap) — 0 edits.**

### `layouts/admin-layout.ts`
All styling is token-based (`--canvas`, `--surface`, `--signal-dim` active nav, `--ink-*`).
- L54 `.shell { background: var(--canvas) }` — token-based; correct after swap (admin canvas follows V3 canvas). Note: with a white V3 canvas and a `--surface` rail that is also near-white, the rail/canvas contrast depends entirely on the new V3 surface ramp — verify visually, no code edit.

**Verdict: token-only (safe after token swap) — 0 edits (1 visual check).**

---

### `shared/app-header.ts`
1. **Hardcoded colors**
   - L93 `background: rgba(19, 17, 20, 0.82);` — sticky header glass. **Dark-surface pattern (P1).**
   - L164 `background: rgba(19, 17, 20, 0.92);` — mobile tab bar glass. **Dark-surface pattern (P1).**
2. **Dark-canvas token assumptions** — L146 `box-shadow: var(--shadow-overlay)` on the account dropdown: the token itself is dark-tuned (fixed globally in `styles.scss`); no local edit.
3. **Gradients / backdrop-filter** — L94–95 `backdrop-filter: blur(14px)` (+ `-webkit-`), L165 `backdrop-filter: blur(14px)`: fine on light *if* the backgrounds behind them become light translucent; keep the blur, replace the color (P1).
4. **Text over artwork** — none.
**Verdict: needs manual edits — 2** (L93, L164 → tokenized translucent canvas).

### `shared/app-footer.ts`
Tokens only (`--surface` background, `--line`, `--ink-*`).
- Dark-canvas assumption (token-level): V2 uses `--surface` as an *offset* layer vs `--canvas`; in V3 both may be white — footer separation then depends solely on the `border-top`. No code edit; verify after token swap.
**Verdict: token-only (safe after token swap) — 0 edits (1 visual check).**

---

### `features/public/home.ts`
1. **Hardcoded colors**
   - L116 `radial-gradient(… rgba(217, 255, 61, 0.06), …)` — hero glow. **Decorative (P2/P4)**; near-invisible on white — re-tune, don't delete.
   - L117 `radial-gradient(… rgba(138, 184, 255, 0.05), …)` — hero glow. **Decorative**, same treatment.
   - L148 `background: linear-gradient(to top, rgba(8, 8, 10, 0.92) 12%, rgba(8, 8, 10, 0.55) 52%, transparent);` — featured-card scrim. **Data-viz/decorative — OK to keep (P3):** a dark scrim under white text is the light-safe treatment.
   - L161 `color: rgba(255,255,255,.78);` (`.featured-when`) — **OK to keep (P3)** only because it sits inside the L148 scrim; do not swap to `--ink-dim` (which becomes dark in V3).
   - L171 `background: linear-gradient(180deg, rgba(217,255,61,.035), transparent 70%);` — AI-band tint. **Decorative (P2)**; invisible on white — re-tune.
2. **Dark-canvas token assumptions** — `.tag` (`color: var(--signal-ink)` on `var(--signal)`) and `.chip` are token-paired; safe after swap.
3. **Gradients / backdrop-filter / opacity** — the three gradients above; no backdrop-filter.
4. **Text over artwork** — `.featured-overlay` (template L44–49 / styles L145–161): white title + `rgba(255,255,255,.78)` date over the scrim. **Already light-safe (P3).** Requirement for V3: the scrim must *stay dark* even as the page goes light.
**Verdict: needs manual edits — 2** (L116–117 hero glow re-tune, L171 band tint re-tune). L148/L161 intentionally kept.

### `features/public/explore.ts`
1. **Hardcoded colors** — none.
2. **Dark-canvas token assumptions**
   - L177 `color-scheme: dark;` on `.custom-range input` — **hardcodes dark native form controls** (datetime pickers). On a light theme this is actively wrong. Must become `light` (or drop and let the theme decide).
   - `.seg` / `.row:hover` use `--surface`/`--surface-3` as hover offsets on `--canvas` — token-level, same caveat as footer.
3. **Gradients / backdrop-filter / opacity** — none.
4. **Text over artwork** — thumbnails only, no overlay text.
**Verdict: needs manual edits — 1** (L177 `color-scheme`).

### `features/public/event-detail.ts`
1. **Hardcoded colors**
   - L253 `.ai-link:hover { color: #e6ff70; }` — **signal hover literal (P2)**; desyncs when V3 changes the accent.
   - L289 `background: rgba(19, 17, 20, 0.97);` — mobile sticky CTA bar. **Dark-surface pattern (P1).**
2. **Dark-canvas token assumptions** — L173 `box-shadow: var(--shadow-2)` under the poster: dark-tuned token, fixed globally. L187–188 status dots use `--success/-dim`, `--danger/-dim` rings — token-paired, safe.
3. **Gradients / backdrop-filter** — L290 `backdrop-filter: blur(14px)` on the mobile CTA (P1 pair with L289).
4. **Text over artwork** — none (poster sits beside text, not under it).
**Verdict: needs manual edits — 2** (L253 hover literal, L289 glass background; L290 blur kept).

### `features/public/seat-select.ts`
1. **Hardcoded colors**
   - L168 `border: 1px solid rgba(91,217,138,.3);` — availability pill. **Semantic tint literal (P6)**; mirrors `styles.scss` `.badge-success` border — update only if V3 redefines semantic tints.
   - L197 `background: rgba(27, 26, 30, 0.94);` — mobile reserve bar glass (`#1b1a1e` = V2 `--surface`). **Dark-surface pattern (P1).**
2. **Dark-canvas token assumptions** — `.board`, `.pill`, `.mobile-bar-info .total` all token-paired; L201 `.mobile-bar-info .total { color: var(--signal) }` — signal on the dark glass bar; after P1 fix the bar becomes light, so the signal color must keep ≥4.5:1 there (verify with V3 accent).
3. **Gradients / backdrop-filter** — L198 `backdrop-filter: blur(14px)` (P1 pair).
4. **Text over artwork** — header thumb only.
**Verdict: needs manual edits — 1 mandatory + 2 conditional** (L197 glass → tokenized; L168 semantic border and contrast check on the lightened bar).

### `features/bookings/bookings.ts`
Tokens only (`.tab.active` uses `--signal`/`--signal-ink` — correctly paired).
**Verdict: token-only (safe after token swap) — 0 edits.**

### `features/bookings/booking-detail.ts`
1. **Hardcoded colors**
   - L143 `background: linear-gradient(90deg, var(--signal), rgba(217,255,61,.15));` — confirmed-ticket top bar. **Signal-tint literal (P2)**; the `.15` alpha tail vanishes on white — re-tune with the new accent.
2. **Dark-canvas token assumptions**
   - L176 `.notch { background: var(--canvas); }` — ticket perforation notches must match the page canvas. This is *correct* token usage and keeps working after the swap; just verify `--canvas` is the page background in V3 too.
3. **Gradients / backdrop-filter / opacity** — only L143.
4. **Text over artwork** — thumb in `.ev` row, no overlay text.
**Verdict: token-only (safe after token swap) — 1 optional edit** (L143 accent tint).

### `features/account/account.ts`
1. **Hardcoded colors**
   - L131 `border: 1px solid rgba(217,255,61,.25);` — role chips. **Signal-tint literal (P6/P2)**; low contrast border on white — re-tune with V3 accent tokens.
2. **Dark-canvas token assumptions** — `.avatar` (`--signal` bg / `--signal-ink` text) correctly paired; safe.
3–4. None.
**Verdict: token-only (safe after token swap) — 1 optional edit** (L131).

### `features/assistant/assistant.ts`
1. **Hardcoded colors**
   - L180 `border: 1px solid rgba(217,255,61,.28);` — AI mark. **Signal-tint literal (P2).**
   - L234 `border: 1px solid rgba(217,255,61,.25);` — assistant avatar. **Signal-tint literal (P2).**
   - L272 `border: 1px solid rgba(255,107,94,.3);` — error bubble. **Semantic tint literal (P6)**; matches `styles.scss` banner borders.
   - L316 `border-color: rgba(217,255,61,.55);` — composer focus ring border. **Signal-tint literal (P2)**; on white, a 55 % lime border is glaring — replace with `var(--signal)`/`--focus`.
   - L330 `.send:hover … { background: #e4ff70; }` — **signal hover literal (P2)**; mandatory fix.
2. **Dark-canvas token assumptions** — L346 mobile composer sticky `background: var(--canvas)` — correct token usage; works after swap. `::ng-deep code` uses `--surface-3` chip on `--surface` bubble — token-level, verify the V3 ramp keeps separation.
3. **Gradients / backdrop-filter / opacity** — none; pending dots use `opacity` keyframes on `--ink-faint` (theme-neutral).
4. **Text over artwork** — none.
**Verdict: token-only after accent fixes — 1 mandatory edit** (L330) **+ 4 conditional edits** (L180, L234, L272, L316 signal/semantic literals).

---

### `features/admin/admin-events.ts`
Tokens only (rows, search, hover states).
**Verdict: token-only (safe after token swap) — 0 edits.**

### `features/admin/admin-event-new.ts`
Tokens only (form panel, preview card, publish-facts bullet uses `--signal` + `opacity: .7` — theme-neutral).
**Verdict: token-only (safe after token swap) — 0 edits.**

### `features/admin/artwork-dialog.ts`
1. **Hardcoded colors**
   - L119 `.art::backdrop { background: rgba(10, 9, 12, 0.6); … }` — modal scrim. **Dark-surface pattern (P1/P3)** — dark scrims are acceptable over light pages, but decide deliberately; if kept, keep as literal *because* it sits over artwork/white content; if themed, tokenize.
   - L143 `color: var(--danger, #ff7a7a);` — stale fallback hex (doesn't even match `--danger` `#ff6b5e`). Cleanup.
   - L148 `.banner-warn { background: rgba(255, 196, 87, 0.12); border: 1px solid rgba(255, 196, 87, 0.35); … }` — **hardcoded semantic colors that disagree with the tokens** (`#ffc44b` tints vs token `--warning` `#ffc24b`). Should be `var(--warning-dim)` / re-tuned border. This is exactly the "dim tint readable on dark" pattern that flips on light.
   - L149 `.banner-error { background: rgba(255, 107, 107, 0.12); border: 1px solid rgba(255, 107, 107, 0.4); … }` — same defect vs `--danger` `#ff6b5e`.
2. **Dark-canvas token assumptions** — L117 `box-shadow: var(--shadow-overlay)` (global token fix).
3. **Gradients / backdrop-filter** — L119 `backdrop-filter: blur(4px)` (paired with scrim decision).
4. **Text over artwork** — the dialog previews artwork via `app-event-artwork`; caption text is outside the poster. No extra treatment.
**Verdict: needs manual edits — 3** (L148, L149 off-token semantic banners → tokens; L143 stale fallback; plus a deliberate call on L119 scrim — counted once across both dialogs).

### `features/shared/forbidden.ts`, `features/shared/not-found.ts`
No styles; delegate to `ErrorPage`. **Verdict: no styling — 0 edits.**

---

### `shared/confirm-dialog.ts`
1. **Hardcoded colors** — L32 `.confirm::backdrop { background: rgba(10, 9, 12, 0.6); backdrop-filter: blur(4px); }` — same scrim decision as artwork-dialog (P1/P3).
2. **Dark-canvas token assumptions** — L30 `box-shadow: var(--shadow-overlay)` (global token fix).
3. **Gradients / backdrop-filter** — L32 blur.
4. None.
**Verdict: needs manual edits — 1** (L32 scrim; shared decision with artwork-dialog).

### `shared/error-page.ts`
Tokens only (`--ink-faint` oversized numeral, `--line` divider).
**Verdict: token-only (safe after token swap) — 0 edits.**

### `shared/event-card.ts`
1. **Hardcoded colors**
   - L63 `background: rgba(10, 9, 11, 0.74);` — date chip over artwork. **OK to keep (P3)** — dark chip + white text is the light-safe overlay treatment.
   - L65 `border: 1px solid rgba(255, 255, 255, 0.16);` — chip border over artwork. **OK to keep (P3).**
   - L72 `color: rgba(255,255,255,.72);` (`.day-mon`) — white text over artwork. **OK to keep (P3)**; must stay paired with the L63 chip.
2. **Dark-canvas token assumptions** — L55 `box-shadow: var(--shadow-2)` on hover (global token fix). Card body text uses `--ink`/`--ink-dim` on canvas — correct after swap.
3. **Gradients / backdrop-filter** — L64 `backdrop-filter: blur(8px)` on the chip (over artwork — keep).
4. **Text over artwork** — the day chip (above). **Already light-safe.**
**Verdict: token-only (safe after token swap) — 0 edits** (chip literals intentionally kept).

### `shared/event-artwork.ts`
1. **Hardcoded colors**
   - L35, L42, L49, L56, L63 — theme fallback palettes (`deep`/`mid`/`ink`, e.g. `#08131a`, `#ffd9a8`). **Data-viz/decorative — OK to keep (P5):** posters are inherently dark editorial artwork regardless of page theme.
   - L67 `FALLBACK_TONES = { deep: '#141317', mid: '#2a2730', ink: '#f2efe7' }` — decorative palette, OK to keep — **but note** `ink: '#f2efe7'` is the V2 `--ink` value; it's a poster-internal color, so it should stay a literal (do not bind to the token).
   - L157 `color: rgba(255, 255, 255, 0.92);`, L158 `background: rgba(8, 8, 10, 0.58);`, L159 `border: 1px solid rgba(255, 255, 255, 0.16);` — the date `.stamp` chip over artwork. **OK to keep (P3)** — dark scrim + white text.
2. **Dark-canvas token assumptions**
   - **L183 `.fb-title { color: var(--ink); }` — the one true dark-canvas token leak in this file.** The fallback poster title is painted over the dark gradient (L241: `linear-gradient(150deg, ${mid}, ${deep})`), but uses the *global* `--ink`. In V3, `--ink` becomes near-black → dark title on a dark poster → unreadable. **Must** become the theme tone `tones().ink` (already available and used for the arcs/date).
   - L126 `.poster { background: var(--surface-2); }` — pre-image placeholder on the page canvas; token-based, fine after swap.
3. **Gradients / backdrop-filter / opacity tricks**
   - L141–146 `.grain` noise overlay: `opacity: 0.05` + `mix-blend-mode: overlay` — sits over artwork only; keep, but verify it doesn't wash out on light-toned uploaded artwork.
   - L162 `backdrop-filter: blur(8px)` on `.stamp` (over artwork — keep).
   - L241 `fallbackGradient()`, L245/L249 `radial-gradient` blooms — built from theme tones; decorative, keep.
4. **Text over artwork** — `.fb-title` (L106/177) and `.fb-date` (L109, colored via `tones().ink` — correct) and `.stamp`. Only `.fb-title` needs the fix above. **V3 requirement:** any future treatment of uploaded (possibly light) artwork must add a scrim like home.ts L148 before placing white text.
**Verdict: needs manual edits — 1** (L183 `--ink` → `tones().ink`); all literals intentionally kept as artwork colors.

### `shared/seat-grid.ts`
1. **Hardcoded colors**
   - L147 `box-shadow: 0 6px 16px rgba(0,0,0,.4);` — seat hover lift. **Dark-tuned shadow (P4)**; reduce alpha for light or tokenize.
   - L155 `box-shadow: 0 0 0 3px var(--signal-dim), 0 6px 18px rgba(217,255,61,.18);` — selected seat glow. **Signal-tint literal (P2/P4)**; the lime glow is invisible on white — re-tune with V3 accent.
   - L160 `repeating-linear-gradient(45deg, var(--seat-held), var(--seat-held) 5px, #4a3a20 5px, #4a3a20 10px)` — held-seat hatching. **`#4a3a20` is a hard literal paired with the `--seat-held` token** — when V3 re-themes `--seat-*`, this literal desyncs. Should become a token (e.g. `--seat-held-stripe`) or `color-mix` of the held tokens.
2. **Dark-canvas token assumptions** — seat state colors are all `--seat-*` tokens (re-themed globally); `.seat-num`/`.seat-price` use `--ink`/`--ink-dim` on `--seat-available` — after the swap, `--ink` (dark) on a light `--seat-available` is correct; verify V3 keeps `--seat-available` light. `.seat.sold` strikethrough uses `--ink-faint` — check AA on the new sold color.
3. **Gradients** — only the L160 hatch.
4. **Text over artwork** — none.
**Verdict: needs manual edits — 3** (L147 shadow, L155 glow, L160 hatch literal).

### `shared/seat-legend.ts`
1. **Hardcoded colors**
   - L29 `repeating-linear-gradient(45deg, var(--seat-held), var(--seat-held) 3px, #4a3a20 3px, #4a3a20 6px)` — **same `#4a3a20` hatch literal as seat-grid L160 (P1-style token desync)**. Must change in lockstep with seat-grid (and ideally the same new token).
2–4. None further; swatches are `--seat-*` tokens.
**Verdict: needs manual edits — 1** (L29 hatch literal; shared with seat-grid).

### `shared/selection-summary.ts`
Tokens only (`panel-raised`, dashed `--line` dividers, `--danger` remove hover).
**Verdict: token-only (safe after token swap) — 0 edits.**

### `shared/state-block.ts`
Tokens only (`--danger` error title, `.skeleton` from global stylesheet).
**Verdict: token-only (safe after token swap) — 0 edits.**

### `shared/status-badge.ts`
No component styles — renders global `.badge badge-*` classes.
**Verdict: token-only (safe after token swap) — 0 edits** (relies on Appendix A badge-border fixes in `styles.scss`).

---

## 2. Final summary table

| File | Hardcoded colors | Dark-canvas token assumptions | Gradients / blur / opacity | Text-over-artwork | Verdict | Edits needed |
|---|---|---|---|---|---|---|
| app.ts, app.config.ts, app.routes.ts, app.spec.ts | 0 | 0 | 0 | 0 | no styling | 0 |
| core/** (11 files) | 0 | 0 | 0 | 0 | no styling | 0 |
| layouts/public-layout.ts | 0 | 0 | 0 | 0 | token-only | 0 |
| layouts/admin-layout.ts | 0 | 0 (visual check) | 0 | 0 | token-only | 0 |
| shared/app-header.ts | 2 (L93, L164 glass) | shadow token (global) | blur ×2 | 0 | **needs manual edits** | **2** |
| shared/app-footer.ts | 0 | 0 (visual check) | 0 | 0 | token-only | 0 |
| features/public/home.ts | 5 (L116, L117, L148✓, L161✓, L171) | 0 | 3 gradients | featured overlay — already scrim-safe ✓ | **needs manual edits** | **2** (L116–117, L171; L148/L161 kept) |
| features/public/explore.ts | 0 | L177 `color-scheme: dark` | 0 | 0 | **needs manual edits** | **1** |
| features/public/event-detail.ts | 2 (L253, L289) | shadow token (global) | blur ×1 | 0 | **needs manual edits** | **2** |
| features/public/seat-select.ts | 2 (L168, L197) | contrast check on lightened bar | blur ×1 | 0 | **needs manual edits** | **1 mandatory + 2 conditional** |
| features/bookings/bookings.ts | 0 | 0 | 0 | 0 | token-only | 0 |
| features/bookings/booking-detail.ts | 1 (L143) | L176 canvas notch ✓ | 1 gradient | 0 | token-only | 1 optional |
| features/account/account.ts | 1 (L131) | 0 | 0 | 0 | token-only | 1 optional |
| features/assistant/assistant.ts | 5 (L180, L234, L272, L316, L330) | L346 canvas ✓ | 0 | 0 | token-only after accent fixes | **1 mandatory + 4 conditional** |
| features/admin/admin-events.ts | 0 | 0 | 0 | 0 | token-only | 0 |
| features/admin/admin-event-new.ts | 0 | 0 | 0 | 0 | token-only | 0 |
| features/admin/artwork-dialog.ts | 4 (L119, L143, L148, L149) | shadow token (global) | blur ×1 | previews artwork only | **needs manual edits** | **3** (+ shared scrim decision) |
| features/shared/forbidden.ts, not-found.ts | 0 | 0 | 0 | 0 | no styling | 0 |
| shared/confirm-dialog.ts | 1 (L32) | shadow token (global) | blur ×1 | 0 | **needs manual edits** | **1** (shared with artwork-dialog) |
| shared/error-page.ts | 0 | 0 | 0 | 0 | token-only | 0 |
| shared/event-card.ts | 3 (L63✓, L65✓, L72✓) | shadow token (global) | blur over artwork ✓ | day chip — already scrim-safe ✓ | token-only | 0 (literals kept) |
| shared/event-artwork.ts | 9 (L35–L67 palettes ✓, L157–159 stamp ✓) | **L183 `--ink` over dark poster** | grain blend + blur over artwork ✓ | fallback title + stamp | **needs manual edits** | **1** (L183 → `tones().ink`) |
| shared/seat-grid.ts | 3 (L147, L155, L160) | seat-token/text contrast after swap | L160 hatch | 0 | **needs manual edits** | **3** |
| shared/seat-legend.ts | 1 (L29) | 0 | L29 hatch | 0 | **needs manual edits** | **1** (shared with seat-grid) |
| shared/selection-summary.ts | 0 | 0 | 0 | 0 | token-only | 0 |
| shared/state-block.ts | 0 | 0 | 0 | 0 | token-only | 0 |
| shared/status-badge.ts | 0 | 0 | 0 | 0 | token-only | 0 |

**Totals (components under `src/app`):**
- **Mandatory manual edits: 18 line-level edits across 11 files** (≈17 logical fixes) — app-header (2), home (2), explore (1), event-detail (2), seat-select (1), assistant (1), artwork-dialog (3), confirm-dialog (1), event-artwork (1), seat-grid (3), seat-legend (1). *(The seat-grid/seat-legend `#4a3a20` hatch is one logical fix landed in two files; the `::backdrop` scrim is one shared decision landed in two dialogs.)*
- **Conditional edits (recommended, tied to V3 accent/semantic redefinition): 7** — seat-select L168, booking-detail L143, account L131, assistant L180/L234/L272/L316.
- **Intentionally kept literals: 15 declarations** — artwork palettes (7 entries), artwork stamp (3), event-card chip (3), home scrim + scrim text (2). All are text-over-artwork or artwork-inherent colors that must *stay dark on any theme*.
- **Token-only components (safe after the `styles.scss` swap): 12** files with styles, of which 6 need zero component edits; 17 files have no styling at all.
- **The mandatory fixes collapse into 6 patterns:** translucent dark-canvas glass (4 literals + 2 `::backdrop` scrims), signal hover/tint literals (5), off-token semantic banners (2), `color-scheme: dark` (1), `--ink` leaked onto dark artwork (1), and the seat hatch literal paired to a token (2 files).

---

## Appendix A — global `styles.scss` hardcoded values (outside `src/app` scope, but they gate the swap)

These live in the token file the migration rewrites; listed so the component fixes above stay consistent:

- L138 `a:hover { color: #e6ff70; }` and L253-equivalent in event-detail — signal hover literals.
- L211 `.btn-primary:hover` `#e4ff70` (same value as assistant L330).
- L239 `.btn-danger:hover` `#ff8578` / text `#1a0d0b`.
- Badge/banner borders: `rgba(91,217,138,.3)`, `rgba(255,194,75,.3)`, `rgba(255,107,94,.3)`, `rgba(138,184,255,.3)`, `rgba(217,255,61,.3)` (L262–267, L274–277) — these are the P6 pattern the components copy.
- All three shadows (`--shadow-1/2/overlay`) are `rgba(0,0,0,.4–.55)` — dark-tuned; V3 needs lighter, tighter shadows.
- `::selection`, `.skip-link`, focus ring are token-paired with `--signal`/`--signal-ink` — safe after redefinition.
