import { Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { SeatResponse } from '../core/models';
import { formatMoney } from '../core/format';

interface SeatCell extends SeatResponse {
  rowKey: string;
  rowIndex: number;
  colIndex: number;
}

interface SeatSection {
  name: string;
  rows: { key: string; seats: SeatCell[] }[];
}

/** Parse "A12" → row "A", number 12. Falls back to whole label when unparseable. */
function parseLabel(label: string): { row: string; num: number } {
  const m = /^([A-Za-z]+)\s*(\d+)$/.exec(label.trim());
  if (!m) return { row: label, num: 0 };
  return { row: m[1].toUpperCase(), num: parseInt(m[2], 10) };
}

/**
 * Seat selection grid. Selection is local state — nothing is reserved until the
 * server confirms (the caller owns that). Seats render as real buttons with
 * roving tabindex; a list view is available for assistive tech and narrow screens.
 */
@Component({
  selector: 'app-seat-grid',
  template: `
    <div class="seat-toolbar">
      <div class="seg" role="group" aria-label="Seat view">
        <button type="button" [class.active]="view() === 'grid'" (click)="view.set('grid')" aria-pressed="{{ view() === 'grid' }}">Grid</button>
        <button type="button" [class.active]="view() === 'list'" (click)="view.set('list')" aria-pressed="{{ view() === 'list' }}">List</button>
      </div>
    </div>

    @if (view() === 'grid') {
      <p class="scroll-hint">Swipe the grid sideways to reach every seat, or switch to List.</p>
      <div class="grid-scroll" tabindex="0" aria-label="Seat grid, scrollable">
        @for (section of sections(); track section.name) {
          <section class="seat-section" [attr.aria-label]="'Section ' + section.name">
            @if (sections().length > 1) {
              <h3 class="section-name">{{ section.name }}</h3>
            }
            @for (row of section.rows; track row.key) {
              <div class="seat-row">
                <span class="row-label num" aria-hidden="true">{{ row.key }}</span>
                <div class="seat-cells">
                  @for (seat of row.seats; track seat.id) {
                    <button
                      type="button"
                      class="seat"
                      [class.selected]="isSelected(seat.id)"
                      [class.held]="seat.status === 'HELD'"
                      [class.sold]="seat.status === 'SOLD'"
                      [disabled]="seat.status !== 'AVAILABLE' || readonly()"
                      [attr.aria-pressed]="isSelected(seat.id)"
                      [attr.aria-label]="seatName(seat)"
                      [attr.tabindex]="seat.id === effectiveFocusId() ? 0 : -1"
                      [attr.data-seat-id]="seat.id"
                      (click)="toggle.emit(seat)"
                      (keydown)="onKeydown($event, seat)"
                    >
                      <span class="seat-num num">{{ seat.label }}</span>
                      <span class="seat-price num" aria-hidden="true">{{ priceShort(seat.priceCents) }}</span>
                    </button>
                  }
                </div>
              </div>
            }
          </section>
        }
      </div>
    } @else {
      <ul class="seat-list">
        @for (seat of flatSeats(); track seat.id) {
          <li>
            <button
              type="button"
              class="seat-list-row"
              [class.selected]="isSelected(seat.id)"
              [disabled]="seat.status !== 'AVAILABLE' || readonly()"
              [attr.aria-pressed]="isSelected(seat.id)"
              [attr.aria-label]="seatName(seat)"
              [attr.data-seat-id]="seat.id"
              (click)="toggle.emit(seat)"
            >
              <span class="num seat-id">{{ seat.label }}</span>
              @if (sections().length > 1) {
                <span class="meta">{{ seat.section }} · {{ statusLabel(seat) }}</span>
              } @else {
                <span class="meta">{{ statusLabel(seat) }}</span>
              }
              <span class="num price">{{ money(seat.priceCents) }}</span>
            </button>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    .seat-toolbar {
      display: flex; justify-content: flex-end; align-items: center;
      margin-bottom: var(--space-4);
    }
    .seg { display: inline-flex; gap: 2px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-md); padding: 3px; }
    .seg button {
      border: 0; background: transparent; padding: 0 var(--space-4);
      min-height: 30px; border-radius: var(--radius-sm);
      font: inherit; font-size: var(--fs-small); font-weight: 600;
      color: var(--ink-dim); cursor: pointer; white-space: nowrap;
    }
    .seg button.active { background: var(--surface-3); color: var(--signal-text); }

    .grid-scroll {
      overflow-x: auto; padding: 2px 2px var(--space-3);
      scrollbar-width: thin;
      -webkit-overflow-scrolling: touch;
    }
    .scroll-hint {
      display: none;
      margin: 0 0 var(--space-2);
      font-size: 11px; color: var(--ink-faint);
    }
    @media (max-width: 640px) { .scroll-hint { display: block; } }
    .seat-section { margin-bottom: var(--space-6); }
    .seat-section:last-child { margin-bottom: 0; }
    .section-name {
      font-family: var(--font-mono); font-size: 10.5px; font-weight: 600;
      letter-spacing: 0.16em; text-transform: uppercase;
      color: var(--ink-faint); margin: 0 0 var(--space-3);
    }
    .seat-row { display: flex; align-items: center; gap: var(--space-3); margin-bottom: var(--space-2); }
    .row-label { width: 20px; font-size: var(--fs-small); font-weight: 600; color: var(--ink-faint); text-align: right; flex-shrink: 0; }
    .seat-cells { display: flex; gap: var(--space-2); }

    .seat {
      width: 58px; min-height: 54px;
      border: 1px solid var(--seat-available-line);
      border-radius: var(--radius-md);
      background: var(--seat-available);
      cursor: pointer;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      gap: 2px; padding: 0 var(--space-1);
      font: inherit;
      transition: border-color var(--motion-fast) var(--ease-out),
                  background var(--motion-fast) var(--ease-out),
                  transform var(--motion-fast) var(--ease-out),
                  box-shadow var(--motion-fast) var(--ease-out);
    }
    .seat:hover:not(:disabled) {
      border-color: var(--signal-text);
      transform: translateY(-2px);
      box-shadow: 0 6px 16px rgba(23,26,33,.14);
    }
    .seat:active:not(:disabled) { transform: translateY(0); }
    .seat-num { font-size: 12.5px; font-weight: 600; line-height: 1; color: var(--ink); letter-spacing: 0.01em; }
    .seat-price { font-size: 10px; color: var(--ink-dim); line-height: 1; }

    .seat.selected {
      background: var(--signal); border-color: var(--signal-text);
      box-shadow: 0 0 0 3px var(--signal-dim), 0 6px 18px rgba(168,196,0,.28);
    }
    .seat.selected .seat-num, .seat.selected .seat-price { color: var(--signal-ink); }

    .seat.held {
      background: repeating-linear-gradient(45deg, var(--seat-held), var(--seat-held) 5px, var(--seat-held-stripe) 5px, var(--seat-held-stripe) 10px);
      border-color: var(--seat-held-line); cursor: not-allowed;
    }
    .seat.held .seat-num { color: var(--warning); }
    .seat.held .seat-price { color: var(--ink-dim); }

    .seat.sold {
      background: var(--seat-sold); border-color: var(--seat-sold-line);
      cursor: not-allowed;
    }
    .seat.sold .seat-num { color: var(--ink-faint); text-decoration: line-through; }
    .seat.sold .seat-price { color: var(--ink-faint); }

    .seat:disabled { cursor: not-allowed; }

    .seat-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-2); }
    .seat-list-row {
      width: 100%; display: flex; justify-content: space-between; align-items: center; gap: var(--space-3);
      padding: var(--space-3) var(--space-4); min-height: var(--touch-target);
      border: 1px solid var(--line); border-radius: var(--radius-md);
      background: var(--surface); font: inherit; cursor: pointer; text-align: left; color: var(--ink);
    }
    .seat-list-row:hover:not(:disabled) { border-color: var(--line-strong); background: var(--surface-2); }
    .seat-list-row.selected { border-color: var(--signal-text); background: var(--signal-dim); }
    .seat-list-row:disabled { opacity: 0.55; cursor: not-allowed; }
    .seat-id { font-weight: 600; }
    .price { font-weight: 600; }

    @media (max-width: 640px) {
      .seat { width: 46px; min-height: 48px; }
      .seat-num { font-size: 12px; }
      .seat-price { display: none; }
    }
  `,
})
export class SeatGrid {
  readonly seats = input.required<SeatResponse[]>();
  readonly selectedIds = input<ReadonlySet<string>>(new Set());
  readonly readonly = input(false);
  readonly toggle = output<SeatResponse>();

  protected readonly view = signal<'grid' | 'list'>(
    // Phones get the list first: every seat stays reachable without sideways scrolling.
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 640px)').matches ? 'list' : 'grid',
  );
  protected readonly focusId = signal<string | null>(null);
  private readonly host = inject(ElementRef<HTMLElement>);

  protected readonly effectiveFocusId = computed(() => {
    const flat = this.flatSeats();
    if (flat.length === 0) return null;
    const focused = this.focusId();
    if (focused && flat.some((s) => s.id === focused)) return focused;
    // The single tab stop must be a selectable seat, never a disabled one.
    return (flat.find((s) => s.status === 'AVAILABLE') ?? flat[0]).id;
  });

  protected readonly sections = computed<SeatSection[]>(() => {
    const cells = this.flatSeats();
    const bySection = new Map<string, SeatCell[]>();
    for (const seat of cells) {
      const list = bySection.get(seat.section) ?? [];
      list.push(seat);
      bySection.set(seat.section, list);
    }
    return [...bySection.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, list]) => {
        const byRow = new Map<string, SeatCell[]>();
        for (const seat of list) {
          const rowSeats = byRow.get(seat.rowKey) ?? [];
          rowSeats.push(seat);
          byRow.set(seat.rowKey, rowSeats);
        }
        const rows = [...byRow.entries()]
          .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
          .map(([key, rowSeats]) => ({
            key,
            seats: rowSeats.sort((a, b) => a.colIndex - b.colIndex),
          }));
        return { name, rows };
      });
  });

  protected readonly flatSeats = computed<SeatCell[]>(() => {
    return this.seats()
      .map((seat) => {
        const { row, num } = parseLabel(seat.label);
        return { ...seat, rowKey: row, rowIndex: 0, colIndex: num };
      })
      .sort((a, b) =>
        a.section === b.section
          ? a.rowKey === b.rowKey
            ? a.colIndex - b.colIndex
            : a.rowKey.localeCompare(b.rowKey, undefined, { numeric: true })
          : a.section.localeCompare(b.section),
      );
  });

  protected isSelected(id: string): boolean {
    return this.selectedIds().has(id);
  }

  /** Short price for the chip, e.g. "46.80" — full format lives in list view/summary. */
  protected priceShort(cents: number): string {
    const major = cents / 100;
    return major >= 1000
      ? `${(major / 1000).toFixed(1)}k`
      : major.toFixed(0);
  }

  protected seatName(seat: SeatResponse): string {
    const state =
      seat.status === 'SOLD' ? 'sold' : seat.status === 'HELD' ? 'held' : this.isSelected(seat.id) ? 'selected' : 'available';
    return `Seat ${seat.label}, section ${seat.section}, ${state}, ${formatMoney(seat.priceCents)}`;
  }

  protected statusLabel(seat: SeatResponse): string {
    if (seat.status === 'SOLD') return 'Sold';
    if (seat.status === 'HELD') return 'Held';
    return this.isSelected(seat.id) ? 'Selected' : 'Available';
  }

  protected money(cents: number): string {
    return formatMoney(cents);
  }

  /** Roving tabindex: only the focused (or first) seat is in the tab order. */
  protected onKeydown(event: KeyboardEvent, seat: SeatCell): void {
    const flat = this.flatSeats();
    const idx = flat.findIndex((s) => s.id === seat.id);
    if (idx < 0) return;
    const colsInRow = flat.filter((s) => s.rowKey === seat.rowKey && s.section === seat.section).length;
    let target = idx;
    switch (event.key) {
      case 'ArrowRight': target = Math.min(idx + 1, flat.length - 1); break;
      case 'ArrowLeft': target = Math.max(idx - 1, 0); break;
      case 'ArrowDown': target = Math.min(idx + colsInRow, flat.length - 1); break;
      case 'ArrowUp': target = Math.max(idx - colsInRow, 0); break;
      case 'Home': target = 0; break;
      case 'End': target = flat.length - 1; break;
      default: return;
    }
    event.preventDefault();
    // Step over seats that cannot take focus so arrows always land somewhere usable.
    const step = target >= idx ? 1 : -1;
    let next = flat[target];
    for (let i = 0; i < flat.length && next.status !== 'AVAILABLE' && !this.readonly(); i++) {
      const probe = target + step;
      if (probe < 0 || probe >= flat.length) break;
      target = probe;
      next = flat[target];
    }
    this.focusId.set(next.id);
    setTimeout(() => this.buttonFor(next.id)?.focus());
  }

  private buttonFor(id: string): HTMLButtonElement | null {
    return this.host.nativeElement.querySelector(`button[data-seat-id="${id}"]`);
  }
}
