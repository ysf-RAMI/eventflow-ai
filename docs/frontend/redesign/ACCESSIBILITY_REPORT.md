# Accessibility Report — F08

## Automated/structural checks (verified in DOM)

- Skip link present, targets `#main` (public + admin layouts).
- Landmarks: `header`, `nav` (labeled), `main#main`, `footer`, `aside`
  with `aria-label` on admin rail and reservation panel.
- Headings: single `h1` per page; sections use `h2`; seat sections `h3`.
- Images: `app-event-artwork` uses `role="img"` + `aria-label`; internal
  SVG is `aria-hidden`.
- Buttons: all interactive elements are real `<button>`/`<a>`; icon-only
  controls have `aria-label` (send, copy-ref, account menu, view toggles).
- Forms: visible `<label for>` everywhere; `aria-invalid`,
  `aria-describedby`, `role="alert"` on errors; char counters.
- Live regions: `aria-live="polite"` on chat thread and copy confirmation;
  `role="alert"` on error banners/dialogs.
- Dialog: native `<dialog>` = platform focus trap + Esc handling.
- Tabs: `role="tablist"/"tab"`, `aria-selected` on booking filters.
- Seats: `aria-pressed`, descriptive `aria-label` (label + section +
  price), `disabled` for non-available, roving `tabindex` + arrow keys.

## Manual checks

- Focus visible: global `:focus-visible` 2px signal outline + offset.
- Contrast (dark theme): `--ink` #f2efe7 on `--canvas` #131114 ≈ 15:1;
  `--ink-dim` #a9a49a on canvas ≈ 7:1; `--signal` #d9ff3d on canvas ≈ 12:1;
  `--signal-ink` #171a05 on signal ≈ 14:1; `--ink-faint` #6f6b62 used only
  for decorative/meta-large text (~3.5:1 — borderline for small text;
  mitigated by pairing with `--ink-dim` content; flagged for future
  token tuning if small faint text is used for essential info).
- Touch targets: primary controls ≥44px; seat buttons sized ≥44px hit
  area via padding; mobile tab bar items ≥48px.
- Reduced motion: global media query collapses durations; assistant
  dots/skeletons disable animation.
- Zoom/reflow: layouts use `minmax(0,1fr)` (the V1 blowout class of bug
  eliminated); verified no horizontal scroll at 360px.

## Known gaps
- No automated axe-core run wired into CI — manual/DOM checks only;
  recommend adding `@axe-core/playwright` to QA_PLAN in a follow-up.
- Keycloak login page is realm-default themed (not EventFlow-branded);
  noted in F08 scope as optional theme work — not a blocker.
