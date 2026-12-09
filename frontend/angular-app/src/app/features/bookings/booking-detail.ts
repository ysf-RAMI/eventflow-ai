import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { BookingsApi } from '../../core/api/bookings.api';
import { EventsApi } from '../../core/api/events.api';
import { Booking, EventResponse } from '../../core/models';
import { formatEventDateTime, formatMoney, formatTimestamp, shortId } from '../../core/format';
import { StatusBadge } from '../../shared/status-badge';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { StateBlock } from '../../shared/state-block';
import { EventArtwork } from '../../shared/event-artwork';

interface NavState {
  seatLabels?: string[];
}

/**
 * Booking result/detail — a ticket, not a table. Always re-fetches; seat labels
 * come from the booking API (persisted at hold time), with the creation-time
 * navigation state as an immediate first paint.
 */
@Component({
  selector: 'app-booking-detail',
  imports: [RouterLink, StatusBadge, ConfirmDialog, StateBlock, EventArtwork],
  template: `
    <div class="container page">
      @if (loading()) {
        <app-state-block kind="loading" [height]="320" />
      } @else if (notFound()) {
        <app-state-block
          kind="empty"
          title="Booking not found"
          message="It may not exist or may belong to a different account."
          actionLabel="My bookings"
          actionLink="/bookings"
        />
      } @else if (error()) {
        <app-state-block kind="error" title="This booking could not be loaded" (action)="load()" />
      } @else if (booking(); as b) {
        <div class="layout">
          <article class="ticket" [class.confirmed]="b.status === 'CONFIRMED'">
            <header class="ticket-head">
              <div class="head-top">
                <app-status-badge [status]="b.status" />
                <span class="ref-chip num">Ref {{ ref() }}</span>
              </div>
              <h1>{{ title() }}</h1>
              <p class="lede">{{ lede() }}</p>
            </header>

            @if (event(); as ev) {
              <a class="ev" [routerLink]="['/events', ev.id]">
                <span class="ev-art">
                  <app-event-artwork [eventId]="ev.id" [title]="ev.title" [date]="ev.date" [artworkUrl]="ev.artworkUrl" variant="thumb" [showDate]="false" />
                </span>
                <span class="ev-main">
                  <span class="ev-title">{{ ev.title }}</span>
                  <span class="meta num">{{ dateLabel(ev.date) }}</span>
                </span>
                <span class="ev-arrow" aria-hidden="true">→</span>
              </a>
            }

            <div class="perf" aria-hidden="true"><span class="notch left"></span><span class="notch right"></span></div>

            <dl class="facts">
              <div>
                <dt>Reference</dt>
                <dd>
                  <button class="ref-btn num" type="button" (click)="copyRef()" [attr.aria-label]="'Copy reference ' + ref()">{{ ref() }}</button>
                  @if (copied()) { <span class="copied" aria-live="polite">copied</span> }
                </dd>
              </div>
              <div><dt>Total</dt><dd class="num amount">{{ money(b.totalCents) }}</dd></div>
              <div><dt>Booked</dt><dd class="num">{{ formatTs(b.createdAt) }}</dd></div>
              @if ((b.seats ?? []).length > 0) {
                <div>
                  <dt>Seats · {{ (b.seats ?? []).length }}</dt>
                  <dd>
                    <ul class="seat-lines num">
                      @for (seat of b.seats ?? []; track seat.seatId) {
                        <li><span>{{ seat.label }}</span><span>{{ money(seat.priceCents) }}</span></li>
                      }
                    </ul>
                  </dd>
                </div>
              } @else if (seatLabels().length > 0) {
                <div><dt>Seats</dt><dd class="num">{{ seatLabels().join(', ') }}</dd></div>
              }
              @if (showsHoldExpiry(b)) {
                <div><dt>Hold expires</dt><dd class="num">{{ formatTs(b.holdExpiresAt) }}</dd></div>
              }
            </dl>
          </article>

          <aside class="side">
            <h2>What happens next</h2>
            <ul class="next">
              @if (b.status === 'CONFIRMED') {
                <li>Your seats are reserved under this booking reference.</li>
                <li>Show this reference if you need to look the booking up.</li>
                <li>You can cancel from this page while the booking is active.</li>
              } @else if (b.status === 'HELD' || b.status === 'PENDING') {
                <li>The seats are held until the time above.</li>
                <li>Refresh this page to see the latest status.</li>
              } @else if (b.status === 'PROCESSING') {
                <li>The demo payment is running right now — your seats stay held.</li>
                <li>Refresh this page for the result.</li>
              } @else {
                <li>This booking is no longer active.</li>
                <li>Pick another event to start a new reservation.</li>
              }
            </ul>

            <div class="side-actions">
              <a class="btn btn-primary btn-block" routerLink="/bookings">Back to my bookings</a>
              <a class="btn btn-ghost btn-block" routerLink="/events">Find another event</a>
              @if (cancellable(b)) {
                <button class="btn btn-quiet btn-block cancel" type="button" (click)="askCancel.set(true)">Cancel booking</button>
              }
            </div>

            @if (actionError()) {
              <div class="banner banner-danger" role="alert">{{ actionError() }}</div>
            }
          </aside>
        </div>

        @if (askCancel()) {
          <app-confirm-dialog
            title="Cancel this booking?"
            [message]="cancelMessage()"
            confirmLabel="Cancel booking"
            [danger]="true"
            (confirmed)="onCancel($event)"
          />
        }
      }
    </div>
  `,
  styles: `
    .page { padding-block: var(--space-10) var(--space-16); }
    .layout { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: var(--space-8); align-items: start; max-width: 1000px; }

    .ticket {
      background: var(--surface);
      border: 1px solid var(--line-strong);
      border-radius: var(--radius-lg);
      overflow: hidden;
      position: relative;
    }
    .ticket.confirmed::before {
      content: ''; position: absolute; inset: 0 0 auto 0; height: 3px;
      background: linear-gradient(90deg, var(--signal), rgba(168,196,0,.18));
    }
    .ticket-head { padding: var(--space-6) var(--space-6) var(--space-5); }
    .head-top { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); margin-bottom: var(--space-4); }
    .ref-chip {
      font-family: var(--font-mono); font-size: 11px; letter-spacing: 0.08em;
      color: var(--ink-faint); border: 1px solid var(--line); border-radius: var(--radius-sm);
      padding: 3px var(--space-2);
    }
    .ticket-head h1 { font-size: clamp(28px, 3.6vw, 38px); margin: 0 0 var(--space-2); letter-spacing: -0.025em; }
    .lede { margin: 0; color: var(--ink-dim); font-size: var(--fs-secondary); line-height: 1.55; max-width: 52ch; }

    .ev {
      display: grid; grid-template-columns: 72px minmax(0, 1fr) auto;
      gap: var(--space-4); align-items: center;
      margin: 0 var(--space-6); padding: var(--space-3);
      border: 1px solid var(--line); border-radius: var(--radius-md);
      background: var(--surface-2);
      text-decoration: none; color: var(--ink);
      transition: border-color var(--motion-fast) var(--ease-out);
    }
    .ev:hover { border-color: var(--line-strong); text-decoration: none; }
    .ev-art { display: block; width: 72px; }
    .ev-art app-event-artwork { display: block; }
    .ev-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .ev-title { font-family: var(--font-display); font-size: var(--fs-card-title); font-weight: 500; }
    .ev:hover .ev-title { color: var(--signal-text); }
    .ev-arrow { color: var(--ink-faint); padding-right: var(--space-2); }

    /* perforation */
    .perf { position: relative; margin: var(--space-6) 0 var(--space-2); border-top: 1px dashed var(--line-strong); }
    .notch {
      position: absolute; top: -9px; width: 18px; height: 18px; border-radius: 50%;
      background: var(--canvas); border: 1px solid var(--line-strong);
    }
    .notch.left { left: -10px; clip-path: inset(0 0 0 50%); }
    .notch.right { right: -10px; clip-path: inset(0 50% 0 0); }

    .facts { margin: 0; padding: var(--space-4) var(--space-6) 0; }
    .facts div {
      display: flex; justify-content: space-between; align-items: baseline; gap: var(--space-4);
      padding: var(--space-3) 0; border-bottom: 1px solid var(--line);
    }
    .facts div:last-child { border-bottom: 0; }
    .facts dt { font-family: var(--font-mono); font-size: 10.5px; letter-spacing: 0.1em; text-transform: uppercase; color: var(--ink-faint); }
    .facts dd { margin: 0; font-size: var(--fs-secondary); font-weight: 500; text-align: right; }
    .seat-lines { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
    .seat-lines li { display: flex; justify-content: flex-end; gap: var(--space-4); }
    .amount { font-family: var(--font-display); font-size: 24px; font-weight: 500; letter-spacing: -0.02em; }
    .ref-btn {
      border: 0; background: none; font: inherit; cursor: pointer; padding: 0;
      border-bottom: 1px dashed var(--line-strong); color: var(--signal-text);
      font-family: var(--font-mono); font-size: var(--fs-secondary); letter-spacing: 0.06em;
    }
    .copied { font-size: 11px; color: var(--success); margin-left: var(--space-2); }

    .side { position: sticky; top: 88px; display: flex; flex-direction: column; gap: var(--space-4); }
    .side h2 { font-size: 18px; margin: 0; }
    .next { margin: 0; padding-left: var(--space-4); display: flex; flex-direction: column; gap: var(--space-2); }
    .next li { font-size: var(--fs-secondary); color: var(--ink-dim); line-height: 1.45; }
    .next li::marker { color: var(--signal-text); }
    .side-actions { display: flex; flex-direction: column; gap: var(--space-2); }
    .btn-block { width: 100%; }
    .cancel { color: var(--danger); }
    .cancel:hover { background: var(--danger-dim); color: var(--danger); }

    @media (max-width: 900px) {
      .layout { grid-template-columns: minmax(0, 1fr); }
      .side { position: static; }
    }
    @media (max-width: 640px) {
      .ticket-head, .facts { padding-inline: var(--space-4); }
      .ev { margin-inline: var(--space-4); grid-template-columns: 56px minmax(0, 1fr) auto; }
      .ev-art { width: 56px; }
    }
  `,
})
export class BookingDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly bookingsApi = inject(BookingsApi);
  private readonly eventsApi = inject(EventsApi);

  protected readonly booking = signal<Booking | null>(null);
  protected readonly event = signal<EventResponse | null>(null);
  protected readonly seatLabels = signal<string[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly notFound = signal(false);
  protected readonly askCancel = signal(false);
  protected readonly actionError = signal('');
  protected readonly copied = signal(false);

  private bookingId = '';

  protected readonly title = computed(() => {
    const b = this.booking();
    if (!b) return '';
    switch (b.status) {
      case 'CONFIRMED': return 'Booking confirmed';
      case 'FAILED': return 'Booking failed';
      case 'CANCELLED': return 'Booking cancelled';
      case 'HELD': return 'Seats held';
      case 'PROCESSING': return 'Payment processing';
      case 'EXPIRED': return 'Booking expired';
      default: return 'Booking';
    }
  });

  protected readonly lede = computed(() => {
    const b = this.booking();
    if (!b) return '';
    switch (b.status) {
      case 'CONFIRMED': return 'Your seats are reserved. Keep this reference — it is how the booking is identified.';
      case 'HELD': return 'The seats are held for you while the payment is processed. Refresh to see the latest status.';
      case 'PROCESSING': return 'The demo payment is running — your seats stay held. Refresh to see the latest status.';
      case 'PENDING': return 'The reservation is still being processed. Refresh to see the latest status.';
      case 'FAILED': return 'The payment did not succeed, so the seats were released. Nothing was charged.';
      case 'CANCELLED': return 'This booking was cancelled and its seats were released.';
      case 'EXPIRED': return 'The hold expired before the booking was confirmed, so the seats were released.';
      default: return 'The current state of this booking.';
    }
  });

  ngOnInit(): void {
    this.bookingId = this.route.snapshot.paramMap.get('bookingId') ?? '';
    const state = history.state as NavState | null;
    this.seatLabels.set(state?.seatLabels ?? []);
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.notFound.set(false);
    this.bookingsApi.get(this.bookingId).subscribe({
      next: (b) => {
        this.booking.set(b);
        if (b.seats?.length) {
          this.seatLabels.set(b.seats.map((s) => s.label));
        }
        this.loading.set(false);
        this.loadEvent(b.eventId);
      },
      error: (err) => {
        this.loading.set(false);
        if (err.status === 404) this.notFound.set(true);
        else this.error.set(true);
      },
    });
  }

  private loadEvent(eventId: string): void {
    this.eventsApi.get(eventId).subscribe({
      next: (ev) => this.event.set(ev),
      error: () => {},
    });
  }

  protected ref(): string {
    return shortId(this.booking()?.id ?? '');
  }

  protected copyRef(): void {
    const id = this.booking()?.id;
    if (!id) return;
    void navigator.clipboard?.writeText(id).then(() => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    });
  }

  /** Hold expiry is only meaningful while the booking is still in-flight. */
  protected showsHoldExpiry(b: Booking): boolean {
    return !!b.holdExpiresAt && (b.status === 'HELD' || b.status === 'PENDING');
  }

  protected cancellable(b: Booking): boolean {
    return b.status === 'CONFIRMED' || b.status === 'HELD' || b.status === 'PENDING';
  }

  protected cancelMessage(): string {
    const b = this.booking();
    if (b?.status === 'CONFIRMED') {
      return 'This cancels the booking and releases the seats.';
    }
    return 'This releases the held seats. The reservation will not complete.';
  }

  protected onCancel(confirmed: boolean): void {
    this.askCancel.set(false);
    if (!confirmed) return;
    this.actionError.set('');
    this.bookingsApi.cancel(this.bookingId).subscribe({
      next: () => {
        this.load();
      },
      error: (err) => {
        this.actionError.set(
          err.status === 404
            ? 'Booking not found.'
            : 'The booking could not be cancelled. It may already be in a final state.',
        );
        this.load();
      },
    });
  }

  protected money = formatMoney;
  protected formatTs = formatTimestamp;
  protected dateLabel = formatEventDateTime;
}
