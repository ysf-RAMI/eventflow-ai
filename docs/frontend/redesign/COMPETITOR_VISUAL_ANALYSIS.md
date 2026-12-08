# Competitor visual analysis (condensed)

Evidence: `frontend/screenshots/references/*.png` (public pages, 2026-12-08).

## Event discovery platforms

- **DICE** — dark, loud, artwork-first. Poster-scale event imagery, condensed caps display type, saturated accent color used sparingly but decisively. Lesson: let the event artwork carry emotion; UI stays quiet around it.
- **Luma** — editorial light theme. Calendar-date anchoring, generous whitespace, host/organizer context. Lesson: date can be a design element, not just metadata.
- **Eventbrite** — conventional but conversion-disciplined: sticky booking rail, clear price/CTA hierarchy, lots of chrome. Lesson: the reservation panel pattern is proven; we keep it but refine.
- **Fever** — immersive full-bleed discovery, mobile-first vertical cards, strong category mood. Lesson: mood over information density on discovery surfaces.
- **Ticketmaster** (checkout flows, known) — seat-map UX with legend + persistent cart. We adopt the *interaction grammar*, not the visuals.

## AI-native products

- **Perplexity** — the AI surface IS the page: centered composer, suggestion pills, answer typography with inline citations. Our assistant should feel like this, scoped to events.
- **Claude/ChatGPT** (known) — clean message grammar, restrained bubbles, markdown answers.
- **assistant-ui / ai-elements** (GitHub) — component grammar for chat UIs (composer, sources, message parts). Reference for structure only; we implement natively in Angular.

## Professional apps

- **Linear** — the benchmark for "quietly excellent": tight spacing scale, 13px UI text, subtle borders instead of shadows, keyboard-first. Admin workspace target.
- **Vercel/Stripe** — precision, restraint, single accent color for primary actions only.
- **Hi.Events** — closest functional analog (event ops). Its admin is conventional; we can match its clarity while looking more distinctive.

## Synthesis

EventFlow's differentiator is **AI-assisted discovery + honest seat-level booking**. The winning direction must make events feel alive (editorial/artwork-forward like DICE/Luma/Fever) while the assistant feels like a real product surface (Perplexity-like), all inside a precise, restrained system (Linear/Stripe discipline). That is Direction A+C synthesis — see DESIGN_DECISIONS.md.
