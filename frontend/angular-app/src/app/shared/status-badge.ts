import { Component, input } from '@angular/core';
import { BookingStatus } from '../core/models';

type Tone = 'success' | 'warning' | 'danger' | 'neutral' | 'info';

const BOOKING: Record<string, { label: string; tone: Tone }> = {
  PENDING: { label: 'Pending', tone: 'info' },
  HELD: { label: 'Held', tone: 'warning' },
  PROCESSING: { label: 'Processing payment', tone: 'info' },
  CONFIRMED: { label: 'Confirmed', tone: 'success' },
  FAILED: { label: 'Failed', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
  EXPIRED: { label: 'Expired', tone: 'neutral' },
};

const EVENT: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  PUBLISHED: { label: 'Published', tone: 'success' },
};

/** Unknown statuses render neutral — never a guessed label. */
@Component({
  selector: 'app-status-badge',
  template: `<span class="badge" [class]="'badge badge-' + tone()">{{ label() }}</span>`,
})
export class StatusBadge {
  readonly status = input.required<string>();
  readonly kind = input<'booking' | 'event'>('booking');

  protected label(): string {
    const table = this.kind() === 'booking' ? BOOKING : EVENT;
    return table[this.status()]?.label ?? this.status();
  }

  protected tone(): Tone {
    const table = this.kind() === 'booking' ? BOOKING : EVENT;
    return table[this.status()]?.tone ?? 'neutral';
  }
}
