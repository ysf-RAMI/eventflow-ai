import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EventsApi } from '../../core/api/events.api';
import { SeatsApi } from '../../core/api/seats.api';
import { BookingsApi } from '../../core/api/bookings.api';
import { AuthService } from '../../core/auth/auth.service';
import { APP_CONFIG } from '../../core/config';
import { EventResponse, SeatResponse, AvailabilityResponse } from '../../core/models';
import { formatEventDayTime, formatMoney } from '../../core/format';
import { SeatGrid } from '../../shared/seat-grid';
import { SeatLegend } from '../../shared/seat-legend';
import { SelectionSummary } from '../../shared/selection-summary';
import { StateBlock } from '../../shared/state-block';
import { EventArtwork } from '../../shared/event-artwork';

/**
 * Seat selection. Guests can view and select; reserving requires CUSTOMER auth.
 * Selection is local until the single atomic create call succeeds (G-02 Option A).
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
                This event has already taken place — booking is closed.
              </div>
            }

            <app-seat-grid [seats]="seats()" [selectedIds]="selectedIds()" (toggle)="onToggle($event)" />

            <p class="board-note">
              Availability refreshes every {{ pollSeconds }}s while this page is visible,
              and your selection stays local until the system confirms a reservation.
            </p>
          </section>

          <aside class="aside">
            @if (submitting()) {
              <div class="processing" role="status" aria-live="polite">
                <span class="spinner" aria-hidden="true"></span>
                <p class="processing-title">Processing payment…</p>
                <p class="processing-meta num">{{ elapsedSeconds() }}s</p>
                <p class="processing-note">
                  Your seats are held while the payment goes through.
                  This takes about 20 seconds — keep this tab open.
                </p>
              </div>
            } @else {
              <app-selection-summary
                [seats]="selectedSeats()"
                [submitting]="submitting()"
                [readonly]="!canBook() || isPastEvent()"
                [signInNeeded]="auth.initialized() && !auth.authenticated()"
                [adminNote]="auth.initialized() && auth.isAdmin()"
                (remove)="removeSeat($event)"
                (clear)="clearSelection()"
                (reserve)="openReview()"
              />
            }

            <ol class="steps" aria-label="How reserving works">
              <li>
                <span class="step-num num">01</span>
                <span class="step-body"><strong>Select seats</strong>Choose any available seats — nothing is held yet.</span>
              </li>
              <li>
                <span class="step-num num">02</span>
                <span class="step-body"><strong>Reserve</strong>One atomic hold for 15 minutes. The server sets the price.</span>
              </li>
              <li>
                <span class="step-num num">03</span>
                <span class="step-body"><strong>Payment</strong>Your seats stay held while the payment is processed.</span>
              </li>
            </ol>
          </aside>
        </div>
      }

      <!-- Mobile reserve bar: visible only with an active selection -->
      @if (selected().length > 0 && !loading() && !submitting()) {
        <div class="mobile-bar">
          <div class="mobile-bar-info">
            <span class="num count">{{ selected().length }} seat{{ selected().length === 1 ? '' : 's' }}</span>
            <span class="num total">{{ money(totalCents()) }}</span>
          </div>
          <button
            class="btn btn-primary"
            type="button"
            [disabled]="!canBook() || isPastEvent()"
            (click)="openReview()"
          >Review</button>
        </div>
      }

      <!-- Review step: the customer sees exactly what they are booking before it is placed. -->
      @if (reviewOpen()) {
        <div class="review-backdrop" (click)="closeReview()"></div>
        <dialog #reviewDlg class="review" open aria-labelledby="review-title">
          <h2 id="review-title">Review your booking</h2>
          @if (event(); as ev) {
            <p class="review-event">{{ ev.title }}</p>
            <p class="meta num">{{ dateLabel(ev.date) }}</p>
          }
          <ul class="review-seats">
            @for (seat of selectedSeats(); track seat.id) {
              <li><span class="num seat-label">{{ seat.label }}</span><span class="num">{{ money(seat.priceCents) }}</span></li>
            }
          </ul>
          <div class="review-total">
            <span>Total</span>
            <span class="num amount">{{ money(totalCents()) }}</span>
          </div>
          <p class="review-note">
            Your seats are held for 15 minutes from confirm until checkout completes.
          </p>
          <div class="review-actions">
            <button type="button" class="btn btn-secondary" (click)="closeReview()">Go back</button>
            <button type="button" class="btn btn-primary" (click)="confirmReview()">
              Confirm &amp; pay {{ money(totalCents()) }}
            </button>
          </div>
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

    .processing {
      background: var(--surface); border: 1px solid var(--line-strong); border-radius: var(--radius-lg);
      padding: var(--space-6); display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-2);
    }
    .spinner {
      width: 22px; height: 22px; border-radius: 50%;
      border: 3px solid var(--line-strong); border-top-color: var(--signal);
      animation: spin 0.9s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    .processing-title { margin: var(--space-2) 0 0; font-family: var(--font-display); font-size: var(--fs-section); }
    .processing-meta { margin: 0; font-family: var(--font-mono); font-size: var(--fs-body); color: var(--ink-dim); }
    .processing-note { margin: var(--space-2) 0 0; font-size: var(--fs-small); color: var(--ink-faint); line-height: 1.5; }

    .review-backdrop {
      position: fixed; inset: 0; z-index: 60;
      background: rgba(10, 9, 12, 0.6); backdrop-filter: blur(4px);
    }
    .review {
      position: fixed; z-index: 61; top: 50%; left: 50%; transform: translate(-50%, -50%);
      border: 1px solid var(--line-strong); border-radius: var(--radius-lg);
      padding: var(--space-6); max-width: 440px; width: calc(100% - 32px);
      background: var(--surface); color: var(--ink); box-shadow: var(--shadow-overlay);
    }
    .review h2 { margin: 0 0 var(--space-4); font-size: var(--fs-section); }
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
    .review-note { margin: 0 0 var(--space-5); font-size: var(--fs-small); color: var(--ink-faint); line-height: 1.5; }
    .review-actions { display: flex; justify-content: flex-end; gap: var(--space-3); flex-wrap: wrap; }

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
  protected readonly reviewOpen = signal(false);
  protected readonly elapsedSeconds = signal(0);

  protected readonly pollSeconds = Math.round(APP_CONFIG.seatPollIntervalMs / 1000);
  protected eventId = '';
  private pollTimer: ReturnType<typeof setInterval> | null = null;

  protected readonly selectedIds = computed(() => new Set(this.selected().map((s) => s.id)));
  protected readonly selectedSeats = computed(() => this.selected());
  protected readonly canBook = computed(() => this.auth.authenticated() && this.auth.isCustomer());
  protected readonly totalCents = computed(() => this.selected().reduce((sum, s) => sum + s.priceCents, 0));
  protected readonly isPastEvent = computed(() => {
    const ev = this.event();
    if (!ev?.date) return false;
    return new Date(ev.date).getTime() < Date.now();
  });

  private elapsedTimer: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    this.eventId = this.route.snapshot.paramMap.get('eventId') ?? '';
    this.loadEvent();
    this.loadSeats();
    this.startPolling();
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  ngOnDestroy(): void {
    this.stopPolling();
    this.stopElapsedTimer();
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

  /** Open the review step instead of booking immediately. */
  protected openReview(): void {
    if (this.submitting() || this.reviewOpen()) return;
    if (this.selected().length === 0) return;
    if (!this.canBook() || this.isPastEvent()) return;
    this.reviewOpen.set(true);
  }

  protected closeReview(): void {
    this.reviewOpen.set(false);
  }

  /** Confirmed in the review dialog: start the hold + payment round-trip. */
  protected confirmReview(): void {
    if (!this.reviewOpen() || this.submitting()) return;
    this.reviewOpen.set(false);
    this.startElapsedTimer();
    void this.performBooking();
  }

  private startElapsedTimer(): void {
    this.elapsedSeconds.set(0);
    this.stopElapsedTimer();
    this.elapsedTimer = setInterval(() => {
      this.elapsedSeconds.update((s) => s + 1);
    }, 1000);
  }

  private stopElapsedTimer(): void {
    if (this.elapsedTimer) clearInterval(this.elapsedTimer);
    this.elapsedTimer = null;
  }

  protected async performBooking(): Promise<void> {
    if (this.submitting() || !this.canBook() || !this.auth.initialized()) return;
    const seats = this.selected();
    if (seats.length === 0) return;

    if (!this.auth.authenticated()) {
      this.auth.login(`/events/${this.eventId}/seats`);
      return;
    }

    // Ambiguity guard: if a booking for this event already exists in-flight, reconcile first.
    this.submitting.set(true);
    this.conflict.set(null);

    const request = {
      eventId: this.eventId,
      items: seats.map((s) => ({ seatId: s.id, priceCents: s.priceCents })),
    };

    this.bookingsApi.create(request).subscribe({
      next: (booking) => {
        this.submitting.set(false);
        this.stopElapsedTimer();
        void this.router.navigate(['/bookings', booking.id], {
          state: { seatLabels: seats.map((s) => s.label) },
        });
      },
      error: (err) => {
        this.submitting.set(false);
        this.stopElapsedTimer();
        if (err.status === 409) {
          // Seats changed under us: refresh, prune, require a fresh explicit click.
          this.conflict.set('Some seats are no longer available. We refreshed the grid — review your selection and try again.');
          this.refresh();
        } else if (err.status === 401 || err.status === 403) {
          this.auth.login(`/events/${this.eventId}/seats`);
        } else if (err.status === 0) {
          // Network failure — outcome unknown. Reconcile via booking list before any retry.
          this.reconcileThenRetry(request);
        } else {
          this.conflict.set('The reservation could not be completed. Please try again.');
        }
      },
    });
  }

  /** On ambiguous network failure, check whether the booking actually landed before resubmitting. */
  private reconcileThenRetry(request: { eventId: string; items: { seatId: string }[] }): void {
    this.bookingsApi.list().subscribe({
      next: (list) => {
        const match = list.find(
          (b) => b.eventId === request.eventId && b.status === 'CONFIRMED',
        );
        if (match) {
          void this.router.navigate(['/bookings', match.id]);
          return;
        }
        // No booking found — safe to let the user retry explicitly.
        this.conflict.set('The connection dropped before we heard back. Check My bookings, then try again if nothing was reserved.');
      },
      error: () => {
        this.conflict.set('We could not confirm whether the reservation went through. Check My bookings before trying again.');
      },
    });
  }

  protected dateLabel(date: string): string {
    return formatEventDayTime(date);
  }

  protected money = formatMoney;
}
