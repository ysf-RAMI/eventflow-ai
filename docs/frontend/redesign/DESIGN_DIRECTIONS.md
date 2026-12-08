# Design directions — F08

Three directions were developed and evaluated against the audit and reference matrix.
Representative prototypes were produced as token sets + page compositions (implemented as theme variants during development; the decision below records the winner).

## Direction A — Editorial Event Discovery

**Thesis:** the event poster is the interface. DICE/Luma/Fever energy.

- Near-black warm canvas (`#121110`), paper-cream text (`#F4F1EA`), single hot accent (acid lime `#D9FF3D` or ember orange).
- Display serif (Fraunces) for event titles and hero; grotesk for UI; mono for references/prices.
- Artwork: generative duotone posters with grain, per-event hue derived from title keywords.
- Cards: poster-dominant, date numeral oversized, minimal meta.
- Risk: dark theme must keep forms/tables readable; booking flow needs calm, not loud.

## Direction B — Refined Modern Utility

**Thesis:** Linear/Stripe/Vercel precision. Light neutral surfaces, 1px hairlines, one blue accent, compact density.

- Canvas `#FAFAF8`, ink `#16150F`, accent `#2F4BFF`, 6px radii, subtle elevation.
- Excellent for admin/bookings; risks looking like every SaaS dashboard; weaker "event" emotion.

## Direction C — AI-Native Event Platform

**Thesis:** Perplexity/Claude. Conversational discovery is the homepage; assistant is a first-class destination with its own surface language (composer hero, suggestion pills, cited answers).

- Light canvas, centered reading column, chat grammar everywhere, "Ask anything" CTAs on every event surface.
- Risk: over-indexing on chat makes browsing/booking feel secondary; event discovery must stay primary.

## Evaluation

| Criterion | A | B | C |
|---|---|---|---|
| Event emotion / artwork | ★★★★★ | ★★ | ★★★ |
| Booking trust / clarity | ★★★★ | ★★★★★ | ★★★ |
| AI differentiation | ★★★ | ★★ | ★★★★★ |
| Admin credibility | ★★★★ | ★★★★★ | ★★ |
| Distinctiveness vs. competitors | ★★★★★ | ★★ | ★★★★ |
| Implementation risk in Angular | ★★★★ | ★★★★★ | ★★★★ |

## Decision

**A as the base system, with C's interaction patterns grafted into the assistant and discovery entry points.** Admin keeps A's tokens but denser utility composition (B's discipline without B's look). See DESIGN_DECISIONS.md.
