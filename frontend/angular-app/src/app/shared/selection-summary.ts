import { Component, computed, input, output, signal } from '@angular/core';
import { SeatResponse } from '../core/models';
import { formatMoney } from '../core/format';

/**
 * Sticky selection summary styled as a ticket: line items, dashed divider,
 * total, honest "not reserved until confirmed" notice.
 */
@Component({
  selector: 'app-selection-summary',
  template: `
    <aside class="summary panel-raised" [class.empty]="seats().length === 0" aria-label="Selection summary">
      <h2 class="summary-title">Your seats</h2>

      @if (seats().length === 0) {
        <p class="meta">No seats selected yet. Pick available seats from the grid — nothing is reserved until you confirm.</p>
      } @else {
        <ul class="seat-list">
          @for (seat of seats(); track seat.id) {
            <li class="seat-row">
              <span class="num seat-label">{{ seat.label }}</span>
              <span class="meta">{{ seat.section }}</span>
              <span class="num price">{{ money(seat.priceCents) }}</span>
              <button type="button" class="remove" (click)="remove.emit(seat.id)" [attr.aria-label]="'Remove seat ' + seat.label">×</button>
            </li>
          }
        </ul>
        <div class="divider" aria-hidden="true"></div>
        <div class="total-row">
          <span class="meta">Total</span>
          <span class="total num">{{ money(total()) }}</span>
        </div>
        <button type="button" class="btn btn-quiet btn-sm" (click)="clear.emit()">Clear selection</button>
      }

      <p class="notice">Seats are held for 15 minutes once you confirm — complete checkout before the hold expires.</p>

      <button
        type="button"
        class="btn btn-primary reserve"
        [disabled]="seats().length === 0 || submitting() || readonly()"
        (click)="reserve.emit()"
      >
        {{ submitting() ? 'Reserving…' : 'Review booking' }}
      </button>
      @if (readonly()) {
        @if (signInNeeded()) {
          <p class="meta signin">Sign in with a customer account to reserve seats.</p>
        } @else if (adminNote()) {
          <p class="meta signin">Admins cannot reserve seats.</p>
        }
      }
    </aside>
  `,
  styles: `
    .summary {
      padding: var(--space-6);
      display: flex; flex-direction: column; gap: var(--space-4);
      position: sticky; top: 88px;
    }
    .summary-title {
      font-family: var(--font-display); font-size: var(--fs-section);
      font-weight: 500; margin: 0;
    }
    .seat-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
    .seat-row {
      display: grid; grid-template-columns: auto 1fr auto auto;
      align-items: center; gap: var(--space-3);
      padding: var(--space-2) 0; border-bottom: 1px dashed var(--line);
      font-size: var(--fs-secondary);
    }
    .seat-label { font-weight: 700; }
    .price { font-weight: 600; }
    .remove {
      border: 0; background: transparent; cursor: pointer;
      width: var(--touch-target); height: var(--touch-target);
      font-size: var(--fs-body); color: var(--ink-dim); border-radius: var(--radius-sm);
      transition: color var(--motion-fast) var(--ease-out), background var(--motion-fast) var(--ease-out);
    }
    .remove:hover { color: var(--danger); background: var(--danger-dim); }
    .divider {
      border-top: 1px dashed var(--line-strong);
      margin: 0 calc(-1 * var(--space-6));
    }
    .total-row { display: flex; justify-content: space-between; align-items: baseline; }
    .total { font-family: var(--font-display); font-size: 28px; font-weight: 500; }
    .notice {
      font-size: var(--fs-small); color: var(--ink-faint);
      border: 1px solid var(--line); border-radius: var(--radius-md);
      padding: var(--space-2) var(--space-3); margin: 0;
    }
    .reserve { width: 100%; }
    .signin { font-size: var(--fs-small); }

    @media (max-width: 1023px) {
      .summary { position: static; }
    }
  `,
})
export class SelectionSummary {
  readonly seats = input.required<SeatResponse[]>();
  readonly submitting = input(false);
  readonly readonly = input(false);
  readonly signInNeeded = input(false);
  readonly adminNote = input(false);
  readonly remove = output<string>();
  readonly clear = output<void>();
  readonly reserve = output<void>();

  protected readonly total = computed(() => this.seats().reduce((sum, s) => sum + s.priceCents, 0));
  protected money = formatMoney;
}
