# Motion guidelines

Source of truth: `--motion-*` / `--ease-*` tokens in
`frontend/angular-app/src/styles.scss` and the `prefers-reduced-motion` guard
there and in `keycloak/themes/eventflow/login/resources/css/login.css`.

## Tokens

| Token | Value | Typical use |
|---|---|---|
| `--motion-fast` | 120ms | hovers, focus rings, border/colour transitions, skip-link reveal |
| `--motion-base` | 220ms | panel/card lifts, poster hover (`--shadow-2`), sticky-bar transitions |
| `--motion-slow` | 360ms | artwork scale on card hover, larger surface changes |
| `--ease-out` | `cubic-bezier(0.2, 0, 0, 1)` | default for everything above |
| `--ease-spring` | `cubic-bezier(0.34, 1.4, 0.64, 1)` | seat "pop" moments (selection feedback) |

Exception: the global `.skeleton` shimmer runs a 1.4s background-position
loop (`skeleton-shimmer` keyframes) — it is a loading indicator, not a state
transition.

## Allowed uses

- **Hover lifts**: event-card poster (`translateY(-4px)` + `--shadow-2`),
  seat hover (`translateY(-2px)` + soft shadow), prompt cards.
  Active state settles (`translateY(1px)` on `.btn:active`).
- **Skeleton shimmer**: only inside `.skeleton` while content loads; skeletons
  match the real geometry of what they replace (`state-block`).
- **Focus transitions**: 120ms border/box-shadow transitions on fields,
  inputs, seat borders; `:focus-visible` outline appears without animation
  tricks.
- **Colour/border transitions** on buttons, links, badges (120ms `ease-out`).

## Not allowed

- Entrance/reveal animations on content.
- Decorative loops (no pulsing glows, no ambient gradients — the AI assistant
  pending dots use opacity keyframes on `--ink-faint`, which is state
  feedback, and settle immediately on response).
- Streaming/typing fakes in chat (the endpoint is stateless; faking it would
  misrepresent the system).
- Animation as the only carrier of state (see rule below).

## prefers-reduced-motion

Both stylesheets ship the same global guard:

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

Component-level hover transforms are additionally disabled for the assistant's
interactive cards under the same media query. With reduce on, every state is
still fully legible from colour, text and geometry — nothing depends on the
movement.

## State must never be motion-only

No animation conveys state exclusively. Selection, held, sold, loading,
error and success states all carry a persistent visual marker (fill, border,
glyph, strikethrough, text label or `aria-pressed`/`role` semantics) that
survives with animations disabled; motion is confirmation, not information.
`aria-live` announcements are reserved for genuine async results and timer
milestones — never per-keystroke or per-frame.
