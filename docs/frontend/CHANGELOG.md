
## V3 (2026-12-08) — Design System V3 "Pure Light / Editorial White"
- Migrated the whole app from the dark "Ink & Signal" V2 to the light V3 token
  set, preserving the V2 token API (value swap, no renames).
- Self-hosted variable fonts (Fraunces / Inter / JetBrains Mono, SIL OFL woff2).
- AA contrast tokens: `--ink-faint #68727E` (≥4.5:1 on canvas + surface) and
  `--signal-text #5A7000` (olive) for lime-family text on light surfaces;
  charcoal `#1C2026` primary buttons (white text 16.36:1).
- Keycloak login theme restyled to V3 via `theme.properties` class-mapping +
  `login.css` (no FTL forks); `eventflow-web` public PKCE (S256) client
  persisted.
- Accessibility: axe-core 0 violating nodes across home / explore /
  event-detail / assistant / not-found at desktop (1440px) + mobile (390px).
- Responsive pass: no horizontal overflow 320–1920 on all five pages;
  segmented controls wrap ≤480px.
- Live-verified flows: booking reference `9A8B9BC2`; AI chat through the
  catalog/inventory/booking MCP servers.
- New docs: `DESIGN_SYSTEM_V3.md`, `DESIGN_DECISIONS.md`,
  `COMPONENT_GUIDELINES.md`, `COLOR_CONTRAST_REPORT.md`,
  `RESPONSIVE_GUIDELINES.md`, `MOTION_GUIDELINES.md`.

## F10 (2026-12-08)
- Lazy-loaded all feature routes; initial bundle 525→334 kB.
- Review fixes: artwork URL scheme whitelist, object-URL cleanup, traversal tests.
