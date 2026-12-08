# Decisions

| ID | Decision | Rationale | Alternatives rejected |
|---|---|---|---|
| D-01 | Angular 21 (not 22) | Host Node is v24.13.1; Angular 22 requires >=24.15.0, Angular 21 supports >=24.0.0 | Upgrading Node — heavier host change for no product gain |
| D-02 | Option A booking flow (G-02) | Backend performs hold→pay→confirm atomically; no confirm-payment endpoint exists | Splitting backend — larger change, not needed for honest UX |
| D-03 | keycloak-js for auth | Standard OIDC/PKCE client, maintained, matches public SPA client config | Hand-rolled PKCE — reinvents token refresh/iframe edge cases |
| D-04 | Custom design system, no UI kit | DESIGN.md tokens are specific; Material/Mantine would fight the editorial identity | Angular Material — wrong aesthetic, heavy. *(Palette direction later superseded by V3 — see D-13.)* |
| D-05 | AI: authenticated() at gateway, JWT sub → customer tools only for CUSTOMER non-ADMIN | Verified JWT is the only trustworthy identity channel (ADR 0009); admins are excluded because booking routes reject them | Public chat — unauthenticated LLM endpoint is abuse-prone; trusting a client-sent customerId — spoofable |
| D-06 | Rate limit keyed on X-Forwarded-For | Behind the gateway every request shares the gateway IP; per-client limiting requires the forwarded header | Leaving remoteAddr — all users share one 10/min bucket |
| D-07 | Currency: bare amount, no symbol (G-07) | No currency field exists in the model; inventing one is fabrication | Hardcoding €/$ — would lie about the data |
| D-08 | Dates rendered as-is with "event local time" qualifier (G-08) | LocalDateTime has no offset; converting would silently lie | Browser-timezone conversion — wrong for remote viewers |
| D-09 | Design System V2 "Ink & Signal" (dark canvas, lime accent) — **SUPERSEDED by D-13** | Was implemented for F08; retained as history in `redesign/DESIGN_SYSTEM_V2.md` | — |
| D-10 | Redesign docs `redesign/DESIGN_DECISIONS.md` D-08-02 (dark "ink & signal" palette), D-08-03 (Google Fonts-era type), D-08-10 (dark admin) — **SUPERSEDED by D-13** | Dark-first decisions do not describe the shipped light theme | — |
| D-11 | Assistant sign-in gating: signed-out users see a sign-in banner with a primary CTA instead of a dead disabled composer | The affordance stays visible and actionable; `canChat` still gates sending honestly | Permanently disabled composer — hides the feature |
| D-12 | Dark scrims kept on purpose: modal `::backdrop` (rgba(10,9,12,.6)) and text-over-artwork chips/scrims | Standard modal pattern and artwork-layer treatment — theme-independent, light-safe on any theme; not dark-theme residue | Light scrims — white-on-white dialogs lose separation |
| D-13 | **Design System V3 "Pure Light / Editorial White"** (2026-12-08): light token set on the V2 token API, charcoal `#1C2026` primary buttons, AA olive `--signal-text #5A7000` for lime-family text, `--canvas-glass` chrome, self-hosted variable fonts, `color-scheme: light` (no dark mode), Keycloak login theme via class-mapping + CSS | Full rationale and rejected alternatives (V3-01…V3-12) are recorded in the V3 design-decision document, kept in the external QA evidence archive; spec: [`DESIGN_SYSTEM_V3.md`](DESIGN_SYSTEM_V3.md) | Keeping V2 dark theme — dark values were audited residue-prone and the brief called for the light system |
