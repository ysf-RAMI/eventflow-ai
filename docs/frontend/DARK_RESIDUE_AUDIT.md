# Dark-residue audit — 2026-12-08T14:06:13.836Z

## Runtime computed-style sweep (1440px, all major pages)

Allowlist: artwork containers (app-event-artwork, posters, scrims over artwork, day chips) may be dark on any theme.

### home
- `a.skip-link` bg=rgb(23, 26, 33) text=rgb(255, 255, 255) "Skip to content"
- `button.btn.btn-primary` bg=rgb(28, 32, 38) text=rgb(255, 255, 255) "Search"

### explore
- `a.skip-link` bg=rgb(23, 26, 33) text=rgb(255, 255, 255) "Skip to content"

### event-detail
- `a.skip-link` bg=rgb(23, 26, 33) text=rgb(255, 255, 255) "Skip to content"
- `span.dot` bg=rgb(19, 106, 61) text=rgb(89, 98, 115) ""
- `a.btn.btn-primary` bg=rgb(28, 32, 38) text=rgb(255, 255, 255) "Choose seats"
- `a.btn.btn-primary` bg=rgb(28, 32, 38) text=rgb(255, 255, 255) "Choose seats"

### assistant
- `a.skip-link` bg=rgb(23, 26, 33) text=rgb(255, 255, 255) "Skip to content"
- `button.btn.btn-primary` bg=rgb(28, 32, 38) text=rgb(255, 255, 255) "Sign in"

### not-found
- `a.skip-link` bg=rgb(23, 26, 33) text=rgb(255, 255, 255) "Skip to content"
- `a.btn.btn-primary` bg=rgb(28, 32, 38) text=rgb(255, 255, 255) "Explore events"

## Static grep for dark literals (SCSS/HTML, excluding artwork fallbacks)

```
../frontend/angular-app/src/styles.scss:131:  --shadow-1: 0 1px 2px rgba(23, 26, 33, 0.05), 0 1px 3px rgba(23, 26, 33, 0.04);
../frontend/angular-app/src/styles.scss:132:  --shadow-2: 0 8px 28px rgba(23, 26, 33, 0.08);
../frontend/angular-app/src/styles.scss:133:  --shadow-overlay: 0 16px 48px rgba(23, 26, 33, 0.14);
../frontend/angular-app/src/styles.scss:343:.badge-success { background: var(--success-dim); color: var(--success); border-color: rgba(27, 127, 75, 0.25); }
../frontend/angular-app/src/styles.scss:347:.badge-info    { background: var(--info-dim);    color: var(--info);    border-color: rgba(31, 95, 191, 0.25); }
../frontend/angular-app/src/styles.scss:360:.banner-info    { background: var(--info-dim);    border-color: rgba(31, 95, 191, 0.3); }
../frontend/angular-app/src/styles.scss:363:.banner-success { background: var(--success-dim); border-color: rgba(27, 127, 75, 0.3); }
../frontend/angular-app/src/styles.scss:388:  box-shadow: 0 0 0 3px rgba(23, 26, 33, 0.08);
../frontend/angular-app/src/styles.scss:405:.search-hero:focus-within { border-color: var(--ink); box-shadow: 0 0 0 3px rgba(23, 26, 33, 0.08); }
```
