import { Component } from '@angular/core';

/** Four states with glyph + text label — never colour alone. */
@Component({
  selector: 'app-seat-legend',
  template: `
    <ul class="legend" aria-label="Seat states">
      <li><span class="swatch available" aria-hidden="true"></span> Available</li>
      <li><span class="swatch selected" aria-hidden="true"></span> Selected</li>
      <li><span class="swatch held" aria-hidden="true"></span> Held</li>
      <li><span class="swatch sold" aria-hidden="true"></span> Sold</li>
    </ul>
  `,
  styles: `
    .legend {
      list-style: none; margin: 0; padding: 0;
      display: flex; flex-wrap: wrap; gap: var(--space-3) var(--space-4);
      font-family: var(--font-mono); font-size: 11px; letter-spacing: 0.04em;
      color: var(--ink-dim);
    }
    .legend li { display: inline-flex; align-items: center; gap: var(--space-2); white-space: nowrap; }
    .swatch {
      width: 16px; height: 16px; border-radius: 4px; flex-shrink: 0;
      border: 1px solid var(--seat-available-line);
      background: var(--seat-available);
    }
    .swatch.selected { background: var(--signal); border-color: var(--signal-text); }
    .swatch.held {
      background: repeating-linear-gradient(45deg, var(--seat-held), var(--seat-held) 3px, var(--seat-held-stripe) 3px, var(--seat-held-stripe) 6px);
      border-color: var(--seat-held-line);
    }
    .swatch.sold { background: var(--seat-sold); border-color: var(--seat-sold-line); }
    @media (max-width: 420px) {
      .legend { gap: var(--space-2) var(--space-4); }
    }
  `,
})
export class SeatLegend {}
