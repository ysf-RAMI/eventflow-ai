import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EventsApi } from '../../core/api/events.api';
import { SeatsApi } from '../../core/api/seats.api';
import { BookingsApi } from '../../core/api/bookings.api';
import { AuthService } from '../../core/auth/auth.service';
import { APP_CONFIG } from '../../core/config';
import { EventResponse, SeatResponse, AvailabilityResponse, Booking } from '../../core/models';
import { formatEventDayTime, formatMoney } from '../../core/format';
import { SeatGrid } from '../../shared/seat-grid';
import { SeatLegend } from '../../shared/seat-legend';
import { SelectionSummary } from '../../shared/selection-summary';
import { StateBlock } from '../../shared/state-block';
import { EventArtwork } from '../../shared/event-artwork';

/**
 * Seat selection. Guests can view and select; reserving requires CUSTOMER auth.
 * Selection is local until the two-step checkout completes:
 *   1. Review → reserve: a REAL server-side hold is taken (seats become HELD).
 *   2. Checkout modal: hold countdown from the server expiry, then "Confirm
 *      demo payment" runs the 20s simulated payment while the client polls
 *      the booking until CONFIRMED / FAILED / EXPIRED.
 */
@Component({
  selector: 'app-seat-select',
  imports: [RouterLink, SeatGrid, SeatLegend, SelectionSummary, StateBlock, EventArtwork],
  template: `
    <div class="container page">
      <a class="back" [routerLink]="['/events', eventId]">← {{ event()?.title ?? 'Event' }}</a>

      <header class="head">
        @if (event(); as ev) {
          <span class="head-art">
            <app-event-artwork [eventId]="ev.id" [title]="ev.title" [date]="ev.date" [artworkUrl]="ev.artworkUrl" variant="thumb" [showDate]="false" />
          </span>
          <div>
            <p class="eyebrow">Seat selection</p>
            <h1>Choose your seats</h1>
            <p class="meta num">{{ dateLabel(ev.date) }}</p>
          </div>
        } @else {
          <div>
            <p class="eyebrow">Seat selection</p>
            <h1>Choose your seats</h1>
          </div>
        }
      </header>

      @if (loading()) {
        <app-state-block kind="loading" [height]="360" />
      } @else if (notFound()) {
        <app-state-block kind="empty" title="This event isn't available" actionLabel="Back to Explore" actionLink="/events" />
      } @else if (error()) {
        <app-state-block kind="error" title="Seats could not be loaded" (action)="load()" />
      } @else {
        <div class="layout">
          <section class="board" aria-labelledby="board-title">
            <div class="board-head">
              <h2 id="board-title" class="board-title">Seat map</h2>
              <div class="board-status">
                @if (availability(); as av) {
                  <span class="pill num">{{ av.available }} / {{ av.total }} available</span>
                }
                @if (updatedAt(); as t) {
                  <span class="meta updated num">Updated {{ t }}</span>
                }
                <button class="btn btn-ghost btn-sm" type="button" (click)="refresh()" [disabled]="refreshing()">
                  {{ refreshing() ? 'Refreshing…' : 'Refresh' }}
                </button>
              </div>
            </div>

            <div class="legend-row">
              <app-seat-legend />
            </div>

            @if (conflict(); as msg) {
              <div class="banner banner-warning" role="alert">{{ msg }}</div>
            }
            @if (isPastEvent()) {
              <div class="banner banner-warning" role="alert">
                This event has ended — booking is closed.
              </div>
            }

            <app-seat-grid [seats]="seats()" [selectedIds]="selectedIds()" (toggle)="onToggle($event)" />

            <p class="board-note">
              Availability refreshes every {{ pollSeconds }}s while this page is visible,
              and your selection stays local until a reservation is confirmed.
            </p>
          </section>

          <aside class="aside">
            <app-selection-summary
              [seats]="selectedSeats()"
              [submitting]="submitting()"
              [readonly]="!canBook() || isPastEvent()"
              [signInNeeded]="auth.initialized() && !auth.authenticated()"
              [adminNote]="auth.initialized() && auth.isAdmin()"
              (remove)="removeSeat($event)"
              (clear)="clearSelection()"
              (reserve)="openCheckout()"
            />

            <ol class="steps" aria-label="How reserving works">
              <li>
                <span class="step-num num">01</span>
                <span class="step-body"><strong>Select seats</strong>Choose any available seats — nothing is held yet.</span>
              </li>
              <li>
                <span class="step-num num">02</span>
                <span class="step-body"><strong>Reserve</strong>A real hold keeps your seats unavailable to everyone else for 15 minutes.</span>
              </li>
              <li>
                <span class="step-num num">03</span>
                <span class="step-body"><strong>Checkout</strong>Confirm the demo payment while your hold stays active.</span>
              </li>
            </ol>
          </aside>
        </div>
      }

      <!-- Mobile reserve bar: visible only with an active selection -->
      @if (selected().length > 0 && !loading() && !checkout()) {
        <div class="mobile-bar">
          <div class="mobile-bar-info">
            <span class="num count">{{ selected().length }} seat{{ selected().length === 1 ? '' : 's' }}</span>
            <span class="num total">{{ money(totalCents()) }}</span>
          </div>
          <button
            class="btn btn-primary"
            type="button"
            [disabled]="!canBook() || isPastEvent()"
            (click)="openCheckout()"
          >Review</button>
        </div>
      }

      <!-- Checkout: step 1 reserves a real hold, step 2 runs the demo payment. -->
      @if (checkout(); as co) {
        <div class="review-backdrop" (click)="cancelCheckout()"></div>
        <dialog #checkoutDlg class="review" open aria-labelledby="checkout-title">
          @if (checkoutPhase() === 'held') {
            <p class="hold-badge" role="status">Your seats are temporarily held</p>
            <h2 id="checkout-title">Demo checkout</h2>
            @if (event(); as ev) {
              <p class="review-event">{{ ev.title }}</p>
              <p class="meta num">{{ dateLabel(ev.date) }}</p>
            }
            <ul class="review-seats">
              @for (seat of co.seats ?? []; track seat.seatId) {
                <li><span class="num seat-label">{{ seat.label }}</span><span class="num">{{ money(seat.priceCents) }}</span></li>
              }
            </ul>
            <div class="review-total">
              <span>Total · {{ (co.seats ?? []).length }} seat{{ (co.seats ?? []).length === 1 ? '' : 's' }}</span>
              <span class="num amount">{{ money(co.totalCents) }}</span>
            </div>
            <p class="hold-countdown num" [class.urgent]="holdRemaining() <= 60">
              Held for {{ holdLabel() }} more
            </p>
            <div class="review-actions">
              <button type="button" class="btn btn-secondary" [disabled]="payStarting()" (click)="cancelCheckout()">
                {{ payStarting() ? 'Reserving…' : 'Cancel and release seats' }}
              </button>
              <button type="button" class="btn btn-primary" [disabled]="payStarting()" (click)="confirmPayment()">
                Confirm demo payment
              </button>
            </div>
          } @else if (checkoutPhase() === 'paying') {
            <div class="paying" role="status" aria-live="polite">
              <span class="spinner" aria-hidden="true"></span>
              <h2 id="checkout-title">Payment processing</h2>
              <p class="paying-meta num">{{ payElapsed() }}s</p>
              <p class="paying-note">
                Your seats stay held while the payment runs — this takes about 20 seconds.
                Keep this window open.
              </p>
            </div>
          } @else if (checkoutPhase() === 'failed') {
            <h2 id="checkout-title">Payment failed</h2>
            <p class="paying-note">
              The demo payment did not go through. Nothing was charged and your seats have
              been released — you can pick them again.
            </p>
            <div class="review-actions">
              <button type="button" class="btn btn-primary" (click)="cancelCheckout()">Back to seats</button>
            </div>
          } @else {
            <h2 id="checkout-title">Your seat hold expired</h2>
            <p class="paying-note">
              The 15-minute hold ran out and the seats were released. Pick them again while
              they are still available.
            </p>
            <div class="review-actions">
              <button type="button" class="btn btn-primary" (click)="cancelCheckout()">Back to seats</button>
            </div>
          }
        </dialog>
      }
    </div>
  `,
  styles: `
    .page { padding-block: var(--space-6) var(--space-16); }
    .back { display: inline-block; margin-bottom: var(--space-5); font-size: var(--fs-secondary); color: var(--ink-dim); text-decoration: none; }
    .back:hover { color: var(--signal-text); text-decoration: none; }

    .head { display: flex; align-items: center; gap: var(--space-5); margin-bottom: var(--space-8); }
    .head-art { width: 76px; flex-shrink: 0; display: block; }
    .head-art app-event-artwork { display: block; }
    .head h1 { margin: 0 0 var(--space-1); font-size: clamp(28px, 3.4vw, 40px); letter-spacing: -0.02em; }
    .head .eyebrow { margin-bottom: var(--space-2); }
    .head .meta { margin: 0; }

    .layout {
      display: grid; grid-template-columns: minmax(0, 1fr) 348px;
      gap: var(--space-8); align-items: start;
    }

    .board {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: var(--radius-lg);
      padding: var(--space-6);
      min-width: 0;
    }
    .board-head {
      display: flex; align-items: center; justify-content: space-between; gap: var(--space-4);
      flex-wrap: wrap; padding-bottom: var(--space-4); border-bottom: 1px solid var(--line);
    }
    .board-title {
      font-family: var(--font-display); font-size: 20px; font-weight: 500;
      margin: 0; letter-spacing: -0.01em;
    }
    .board-status { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
    .pill {
      font-family: var(--font-mono); font-size: 11px; font-weight: 600;
      letter-spacing: 0.04em; color: var(--success);
      background: var(--success-dim); border: 1px solid rgba(27,127,75,.3);
      border-radius: var(--radius-pill); padding: 3px var(--space-3);
    }
    .updated { font-size: 11.5px; }
    .legend-row { padding-block: var(--space-4); }
    .banner { margin-bottom: var(--space-4); }
    .board-note {
      margin: var(--space-5) 0 0; padding-top: var(--space-4);
      border-top: 1px solid var(--line);
      font-size: var(--fs-small); color: var(--ink-faint); line-height: 1.5;
    }

    .aside { display: flex; flex-direction: column; gap: var(--space-5); position: sticky; top: 88px; }

    .review-backdrop {
      position: fixed; inset: 0; z-index: 60;
      background: rgba(10, 9, 12, 0.6); backdrop-filter: blur(4px);
    }
    .review {
      position: fixed; z-index: 61; top: 50%; left: 50%; transform: translate(-50%, -50%);
      border: 1px solid var(--line-strong); border-radius: var(--radius-lg);
      padding: var(--space-6); max-width: 460px; width: calc(100% - 32px);
      background: var(--surface); color: var(--ink); box-shadow: var(--shadow-overlay);
    }
    .review h2 { margin: 0 0 var(--space-4); font-size: var(--fs-section); }
    .hold-badge {
      display: inline-block; margin: 0 0 var(--space-3);
      font-family: var(--font-mono); font-size: 11px; font-weight: 600; letter-spacing: 0.04em;
      color: var(--success); background: var(--success-dim); border: 1px solid rgba(27,127,75,.3);
      border-radius: var(--radius-pill); padding: 3px var(--space-3);
    }
    .review-event { margin: 0; font-family: var(--font-display); font-size: var(--fs-card-title); }
    .review .meta { margin: 2px 0 var(--space-4); }
    .review-seats { list-style: none; margin: 0 0 var(--space-4); padding: 0; border-top: 1px solid var(--line); }
    .review-seats li {
      display: flex; justify-content: space-between; padding: var(--space-2) 0;
      border-bottom: 1px solid var(--line); font-size: var(--fs-secondary);
    }
    .seat-label { font-family: var(--font-mono); font-weight: 600; }
    .review-total {
      display: flex; justify-content: space-between; align-items: baseline;
      margin-bottom: var(--space-4); font-size: var(--fs-secondary); color: var(--ink-dim);
    }
    .review-total .amount { font-family: var(--font-display); font-size: 24px; color: var(--ink); }
    .hold-countdown {
      margin: 0 0 var(--space-5);
      font-family: var(--font-mono); font-size: var(--fs-secondary); color: var(--ink-dim);
    }
    .hold-countdown.urgent { color: var(--danger, #b3261e); }
    .review-actions { display: flex; justify-content: flex-end; gap: var(--space-3); flex-wrap: wrap; }

    .paying { text-align: left; }
    .spinner {
      display: inline-block; width: 22px; height: 22px; border-radius: 50%;
      border: 3px solid var(--line-strong); border-top-color: var(--signal);
      animation: spin 0.9s linear infinite; margin-bottom: var(--space-3);
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    .paying-meta { margin: 0 0 var(--space-3); font-family: var(--font-mono); font-size: 24px; color: var(--ink); }
    .paying-note { margin: 0; font-size: var(--fs-small); color: var(--ink-faint); line-height: 1.5; }

    .steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-3); }
    .steps li { display: grid; grid-template-columns: 28px 1fr; gap: var(--space-3); align-items: start; }
    .step-num {
      font-family: var(--font-mono); font-size: 11px; font-weight: 600;
      color: var(--ink-faint); padding-top: 2px;
    }
    .step-body { display: flex; flex-direction: column; gap: 1px; font-size: var(--fs-small); color: var(--ink-faint); line-height: 1.45; }
    .step-body strong { font-size: var(--fs-secondary); font-weight: 550; color: var(--ink-dim); }

    .mobile-bar {
      display: none;
      position: fixed; left: 0; right: 0; z-index: 45;
      bottom: calc(60px + env(safe-area-inset-bottom));
      align-items: center; justify-content: space-between; gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
      background: var(--canvas-glass);
      backdrop-filter: blur(14px);
      border-top: 1px solid var(--line-strong);
    }
    .mobile-bar-info { display: flex; flex-direction: column; gap: 1px; }
    .mobile-bar-info .count { font-size: var(--fs-small); color: var(--ink-dim); }
    .mobile-bar-info .total { font-family: var(--font-display); font-size: 21px; font-weight: 500; color: var(--ink); }
    .mobile-bar .btn { min-width: 140px; }

    @media (max-width: 1023px) {
      .layout { grid-template-columns: minmax(0, 1fr); }
      .aside { position: static; order: 2; }
      .board { order: 1; }
    }
    @media (max-width: 767px) {
      .mobile-bar { display: flex; }
      .page { padding-bottom: calc(var(--space-16) + 140px); }
      .board { padding: var(--space-4); }
      .head-art { width: 56px; }
      .review { top: auto; bottom: 0; left: 0; transform: none; width: 100%; max-width: none; border-radius: var(--radius-lg) var(--radius-lg) 0 0; max-height: 88vh; overflow-y: auto; }
    }
  `,
})
export class SeatSelectPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly eventsApi = inject(EventsApi);
  private readonly seatsApi = inject(SeatsApi);
  private readonly bookingsApi = inject(BookingsApi);
  protected readonly auth = inject(AuthService);

  protected readonly event = signal<EventResponse | null>(null);
  protected readonly seats = signal<SeatResponse[]>([]);
  protected readonly availability = signal<AvailabilityResponse | null>(null);
  protected readonly selected = signal<SeatResponse[]>([]);
  protected readonly loading = signal(true);
  protected readonly refreshing = signal(false);
  protected readonly submitting = signal(false);
  protected readonly error = signal(false);
  protected readonly notFound = signal(false);
  protected readonly updatedAt = signal('');
  protected readonly conflict = signal<string | null>(null);

  /** The HELD booking driving the checkout modal; null while closed. */
  protected readonly checkout = signal<Booking | null>(null);
  protected readonly checkoutPhase = signal<'held' | 'paying' | 'failed' | 'expired'>('held');
  protected readonly payStarting = signal(false);
  protected readonly payElapsed = signal(0);
  protected readonly holdRemaining = signal(0);

  protected readonly pollSeconds = Math.round(APP_CONFIG.seatPollIntervalMs / 1000);
  protected eventId = '';
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private holdTimer: ReturnType<typeof setInterval> | null = null;
  private payTimer: ReturnType<typeof setInterval> | null = null;
  private payPollTimer: ReturnType<typeof setInterval> | null = null;

  protected readonly selectedIds = computed(() => new Set(this.selected().map((s) => s.id)));
  protected readonly selectedSeats = computed(() => this.selected());
  protected readonly canBook = computed(() => this.auth.authenticated() && this.auth.isCustomer());
  protected readonly totalCents = computed(() => this.selected().reduce((sum, s) => sum + s.priceCents, 0));
  protected readonly isPastEvent = computed(() => {
    const ev = this.event();
    if (!ev?.date) return false;
    return new Date(ev.date).getTime() < Date.now();
  });

  ngOnInit(): void {
    this.eventId = this.route.snapshot.paramMap.get('eventId') ?? '';
    this.loadEvent();
    this.loadSeats();
    this.startPolling();
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  ngOnDestroy(): void {
    this.stopPolling();
    this.stopCheckoutTimers();
    document.removeEventListener('visibilitychange', this.onVisibility);
  }

  private onVisibility = (): void => {
    if (document.visibilityState === 'visible') this.refresh();
  };

  private loadEvent(): void {
    this.eventsApi.get(this.eventId).subscribe({
      next: (ev) => this.event.set(ev),
      error: () => {}, // detail page owns the 404 UX; seats page still works
    });
  }

  protected load(): void {
    this.loadSeats();
  }

  private loadSeats(): void {
    this.loading.set(true);
    this.error.set(false);
    this.seatsApi.list(this.eventId).subscribe({
      next: (list) => {
        this.seats.set(list);
        this.pruneSelection();
        this.loading.set(false);
        this.updatedAt.set(this.nowLabel());
      },
      error: (err) => {
        this.loading.set(false);
        if (err.status === 404) this.notFound.set(true);
        else this.error.set(true);
      },
    });
    this.seatsApi.availability(this.eventId).subscribe({
      next: (av) => this.availability.set(av),
      error: () => {},
    });
  }

  protected refresh(): void {
    if (this.refreshing()) return;
    this.refreshing.set(true);
    this.seatsApi.list(this.eventId).subscribe({
      next: (list) => {
        this.seats.set(list);
        this.pruneSelection();
        this.updatedAt.set(this.nowLabel());
        this.refreshing.set(false);
      },
      error: () => this.refreshing.set(false),
    });
  }

  private startPolling(): void {
    this.pollTimer = setInterval(() => {
      if (document.visibilityState === 'visible') this.refresh();
    }, APP_CONFIG.seatPollIntervalMs);
  }

  private stopPolling(): void {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = null;
  }

  private nowLabel(): string {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  protected onToggle(seat: SeatResponse): void {
    const current = this.selected();
    const exists = current.some((s) => s.id === seat.id);
    if (exists) {
      this.selected.set(current.filter((s) => s.id !== seat.id));
    } else {
      this.selected.set([...current, seat]);
    }
  }

  protected removeSeat(id: string): void {
    this.selected.set(this.selected().filter((s) => s.id !== id));
  }

  protected clearSelection(): void {
    this.selected.set([]);
  }

  /** Drop selected seats that are no longer AVAILABLE after a refresh. */
  private pruneSelection(): void {
    const available = new Set(this.seats().filter((s) => s.status === 'AVAILABLE').map((s) => s.id));
    const kept = this.selected().filter((s) => available.has(s.id));
    if (kept.length !== this.selected().length) this.selected.set(kept);
  }

  /** Step 1: review confirmed — take the real hold and open the checkout modal. */
  protected openCheckout(): void {
    if (this.submitting() || this.checkout()) return;
    if (this.selected().length === 0) return;
    if (!this.canBook() || this.isPastEvent()) return;
    if (!this.auth.initialized()) return;

    const seats = this.selected();
    this.submitting.set(true);
    this.conflict.set(null);

    this.bookingsApi.reserve({
      eventId: this.eventId,
      items: seats.map((s) => ({ seatId: s.id, priceCents: s.priceCents })),
    }).subscribe({
      next: (booking) => {
        this.submitting.set(false);
        this.checkout.set(booking);
        this.checkoutPhase.set('held');
        this.startHoldCountdown(booking.holdExpiresAt);
      },
      error: (err) => {
        this.submitting.set(false);
        if (err.status === 409) {
          this.conflict.set('Some seats are no longer available. We refreshed the grid — review your selection and try again.');
          this.refresh();
        } else if (err.status === 400 && typeof err.error === 'string' && err.error.includes('has ended')) {
          this.conflict.set('This event has ended — booking is closed.');
        } else if (err.status === 401 || err.status === 403) {
          this.auth.login(`/events/${this.eventId}/seats`);
        } else if (err.status === 0) {
          this.conflict.set('The connection dropped before the reservation was placed. Check My bookings, then try again if nothing was reserved.');
        } else {
          this.conflict.set('The reservation could not be completed. Please try again.');
        }
      },
    });
  }

  /** Step 2: start the demo payment, then poll until the booking settles. */
  protected confirmPayment(): void {
    const booking = this.checkout();
    if (!booking || this.payStarting() || this.checkoutPhase() !== 'held') return;
    this.payStarting.set(true);
    this.bookingsApi.startPayment(booking.id).subscribe({
      next: () => {
        this.payStarting.set(false);
        this.checkoutPhase.set('paying');
        this.startPayProgress(booking.id);
      },
      error: (err) => {
        this.payStarting.set(false);
        // 409/400: the hold expired or payment already runs — surface and poll once.
        if (err.status === 409 || err.status === 400) {
          this.checkoutPhase.set('expired');
          this.stopCheckoutTimers();
        } else {
          this.checkoutPhase.set('failed');
        }
      },
    });
  }

  /** Cancel releases the hold immediately (DELETE /bookings/{id}). */
  protected cancelCheckout(): void {
    const booking = this.checkout();
    this.stopCheckoutTimers();
    this.checkout.set(null);
    if (booking && (booking.status === 'HELD' || booking.status === 'PROCESSING')) {
      this.bookingsApi.cancel(booking.id).subscribe({
        next: () => this.refresh(),
        error: () => this.refresh(),
      });
    }
  }

  private startHoldCountdown(expiresAt: string | null): void {
    this.stopHoldCountdown();
    const tick = () => {
      if (!expiresAt) return;
      const remaining = Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 1000));
      this.holdRemaining.set(remaining);
      if (remaining <= 0) {
        this.checkoutPhase.set('expired');
        this.stopHoldCountdown();
      }
    };
    tick();
    this.holdTimer = setInterval(tick, 1000);
  }

  private startPayProgress(bookingId: string): void {
    this.stopPayProgress();
    const started = Date.now();
    this.payElapsed.set(0);
    this.payTimer = setInterval(() => {
      this.payElapsed.update((s) => s + 1);
    }, 1000);
    this.payPollTimer = setInterval(() => {
      this.bookingsApi.get(bookingId).subscribe({
        next: (b) => {
          if (b.status === 'CONFIRMED') {
            this.stopCheckoutTimers();
            void this.router.navigate(['/bookings', b.id]);
          } else if (b.status === 'FAILED' || b.status === 'EXPIRED' || b.status === 'CANCELLED') {
            this.stopCheckoutTimers();
            this.checkoutPhase.set(b.status === 'FAILED' ? 'failed' : 'expired');
          }
        },
        error: () => {}, // transient poll errors keep the progress running
      });
    }, 2000);
  }

  private stopHoldCountdown(): void {
    if (this.holdTimer) clearInterval(this.holdTimer);
    this.holdTimer = null;
  }

  private stopPayProgress(): void {
    if (this.payTimer) clearInterval(this.payTimer);
    this.payTimer = null;
    if (this.payPollTimer) clearInterval(this.payPollTimer);
    this.payPollTimer = null;
  }

  private stopCheckoutTimers(): void {
    this.stopHoldCountdown();
    this.stopPayProgress();
  }

  protected holdLabel(): string {
    const s = this.holdRemaining();
    const mm = Math.floor(s / 60);
    const ss = s % 60;
    return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  }

  protected dateLabel(date: string): string {
    return formatEventDayTime(date);
  }

  protected money = formatMoney;
}
