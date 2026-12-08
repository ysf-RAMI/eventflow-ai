# Performance Report — F08

Measured from `ng build` output (production build, 2026-12-08):

- **Initial JS:** `main` 466.47 kB raw / **113.42 kB** estimated transfer
- **Initial CSS:** `styles` 9.25 kB raw / **2.31 kB** transfer
- **Initial total:** 476.17 kB raw / **116.19 kB** transfer
- **Lazy chunks:** keycloak-dpop 5.68 kB raw / 2.01 kB transfer
  (loaded only when DPoP is negotiated)

## Notes

- Fonts: Fraunces/Inter/JetBrains Mono via Google Fonts `display=swap`,
  `preconnect` to fonts.googleapis.com + gstatic. Three families is the
  deliberate brand cost; subsets are weight-limited (Fraunces 3 weights,
  Inter 4, JB Mono 3).
- Event artwork is inline SVG generated at runtime — zero image
  requests, zero layout shift (fixed aspect-ratio containers).
- No heavy dependencies added; bundle grew vs V1 mainly from component
  styles inlined per-component (Angular default).
- Budget warning: assistant component styles 4.73 kB vs 4 kB budget —
  cosmetic warning only; acceptable, flagged for future token consolidation.
- Perceived performance: skeleton blocks geometry-matched to content;
  seat grid renders instantly from one list call; availability is a
  second small call.
- Core Web Vitals: not measured with Lighthouse in this environment;
  no evidence of regression — single-page app shell, small DOM, no
  render-blocking third parties beyond fonts.
