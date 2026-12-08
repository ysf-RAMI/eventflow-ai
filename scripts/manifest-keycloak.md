# DELIVERY_MANIFEST — EventFlow-White-Keycloak

Date: 2026-12-08
Milestone: Keycloak authentication — EventFlow white identity, end to end
Repository state: commit f36c7da on master.

## Contents
- `keycloak/themes/eventflow/login/theme.properties` — class-mapping theme (parent=keycloak) wiring every base-template class to EventFlow styles.
- `keycloak/themes/eventflow/login/resources/css/login.css` — full light stylesheet: white viewport, white card, charcoal primary buttons, EventFlow Fraunces brand header with lime dot, accessible inputs/errors, light alerts, authenticator lists, OTP/recovery code chips, locale dropdown, focus-visible rings, reduced-motion, responsive card.
- `keycloak/themes/eventflow/login/messages/messages_en.properties` — EventFlow copy for login, registration, reset, OTP, verify-email, update-password, profile, errors, expired sessions, logout.
- `keycloak/realm-eventflow.json` — `loginTheme: eventflow`, `displayName: EventFlow`, and the persisted `eventflow-web` public SPA client: standard flow, PKCE S256, direct grants disabled, redirect `http://localhost:4200/*`, post-logout redirect registered.
- `docker-compose.yml` — themes volume mounted at `/opt/keycloak/themes`.
- Screenshots under `frontend/screenshots/v3/`: `keycloak-login-desktop.png`, `keycloak-login-mobile.png`, `keycloak-login-filled.png`, `keycloak-update-profile*.png`.

## Verified live (Keycloak 26.3, disposable test, persistent data untouched)
- Theme applied via Admin REST API to the running realm (no data loss) and persisted in the realm export for fresh environments.
- Login screen: white, branded, accessible (verified via screenshot).
- Real sign-in with a provisioned test user completed: credentials → VERIFY_PROFILE required action (themed update-profile screen) → redirect back to the SPA authenticated.
- No secrets included anywhere in this package.

## Test users used for verification (local dev realm only)
- `v3-customer@eventflow.test` (CUSTOMER), `v3-admin@eventflow.test` (ADMIN) — created for this milestone; documented here because the realm has no user export (by design, no password hashing material ships).
