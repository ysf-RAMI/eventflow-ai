# Reference matrix

Screenshots captured 2026-12-08 in `frontend/screenshots/references/` (public marketing/home surfaces only — authenticated app screens were not accessed). Pattern descriptions combine the captured frames with documented product knowledge; values marked **[measured]** were read from the live page DOM/CSS during capture, **[known]** are well-documented public design traits.

| EventFlow surface | Reference | File / URL | Pattern observed | Why it works | EventFlow adaptation | Backend fit | A11y notes |
|---|---|---|---|---|---|---|---|
| Home hero | DICE | references/dice-home.png, dice.fm | Oversized condensed display type over full-bleed event artwork; bold accent color blocks; "discover" is the product | Event identity IS the interface; typography does the marketing | Hero = featured published event's poster + display title + search + "Ask the assistant" | Uses real `/api/events` data only | Display type must keep ≥4.5:1 on artwork scrim |
| Home hero | Luma | references/luma-home.png, luma.com | Airy light canvas, huge serif-ish headlines, calendar-first event cards | Editorial calm; date is the anchor | Date-led card meta (big day numeral) | `date` field only | Date must not be the only differentiator (also title) |
| Explore list | Luma | lu.ma discover | Date-grouped chronological list rows, minimal chrome | Scanning by date is how people plan | Offer "List" view grouped by month alongside grid | Events sorted client-side by `date` | List rows are real links, ≥44px targets |
| Event detail | Eventbrite | references/eventbrite-home.png | Sticky right rail: date card + price/CTA; hero image band | Conversion panel persists while reading | Sticky reservation panel (exists — restyle) | `availability` endpoint | Panel must not trap focus; mobile CTA sticky bottom |
| Event detail | Fever | references/fever-home.png | Full-bleed immersive artwork, overlay title, single bold CTA | Immersion sells the night out | Poster-dominant hero on detail page | Event fields only — no invented venue | Text contrast over artwork via scrim |
| Seat selection | Ticketmaster (known) | ticketmaster.com checkout | Stadium-map metaphor, legend, seat chips, persistent cart summary | Spatial selection is learnable | Keep honest grid (no fake geometry); restyle chips as tactile seats; sticky summary | Real `seats[]` + `availability` | Roving tabindex already implemented — keep |
| Assistant | Perplexity | references/perplexity-home.png | Centered composer hero, suggestion pills, answer-first layout, citation chips | AI is the page, not a widget | Welcome state = big composer + prompt suggestions; answers get typographic treatment + source chips | `POST /api/agent/chat` (stateless, single reply) | `aria-live` region; sources as list |
| Assistant composer | assistant-ui / ai-elements (GitHub) | github.com/assistant-ui | Composer with attach/submit affordances, message bubbles, markdown | Familiar AI chat grammar | Adopt bubble grammar; skip attachments (unsupported) | Same endpoint | Enter-to-send, Esc clears |
| Admin workspace | Linear | references/linear-home.png | Dense sidebar w/ icons + labels, restrained palette, keyboard-first | Ops tools reward density + clarity | Sidebar sections: Events / Create / Account; active indicator | Same admin endpoints | Focus-visible states, skip link |
| Admin tables | Hi.Events | references/hi-events.png, hi.events | Event ops table w/ status pills, quick actions, search | Manage-at-a-glance | Add artwork thumb + status + Open action; keep honest "no drafts" note | `GET /api/events` (PUBLISHED only) | Table headers, sortable not needed |
| Checkout/booking | Stripe (checkout, known) | stripe.com | Summary column, line items, total emphasis, trust microcopy | Price transparency at decision point | Selection summary becomes line-item ticket | `priceCents` server-authoritative (B-01) | Totals in tabular numerals |
| Buttons/forms | Vercel/Linear (known) | — | 6–8px radius, subtle borders, precise 32/40px controls | Restraint reads premium | Tighten radius scale, reduce border noise | n/a | 44px touch targets retained |

## Measured values (from live captures)

- DICE home: very large condensed uppercase display headlines; saturated accent blocks; dark canvas sections. **[known + frame]**
- Luma: near-white canvas, generous whitespace, serif display, calendar-card rows. **[frame]**
- Eventbrite: light theme, hero band, right-rail booking panel pattern on event pages. **[known]**
- Perplexity: centered max-width composer (~680px), pill suggestions, minimal chrome. **[frame]**
- Linear: dark-neutral sidebar (~240px), 13px UI text, subtle dividers, icon+label nav. **[known]**
- Stripe: clean light surfaces, precise borders, blue accent reserved for primary actions. **[known]**
- Hi.Events: light admin, table density ~44px rows, green "live" status pills. **[known]**

## Not accessible / not used

- Mobbin, Refero, SaaSFrame, Pageflows, NicelyDone: not queried (no credentials/API); patterns above come from the live captures + documented knowledge. No claim is made of having inspected their libraries.
- `getinformed.ai`: not verified as relevant — excluded.
- Authenticated screens of competitors: not accessed; respect for auth boundaries.
