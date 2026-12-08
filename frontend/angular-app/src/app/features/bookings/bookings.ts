import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { BookingsApi } from '../../core/api/bookings.api';
import { EventsApi } from '../../core/api/events.api';
import { Booking, EventResponse } from '../../core/models';
import { formatEventDateTime, formatMoney, formatTimestamp, parseLocalDateTime, shortId } from '../../core/format';
import { StatusBadge } from '../../shared/status-badge';
import { StateBlock } from '../../shared/state-block';
import { EventArtwork } from '../../shared/event-artwork';

const ACTIVE = new Set(['HELD', 'PENDING', 'CONFIRMED']);

/**
 * Customer bookings as a ticket wallet: upcoming vs past/other, card rows with
 * the event's generative poster. Status filter chips retained for power users.
 */
@Component({
  selector: 'app-bookings',
  imports: [RouterLink, StatusBadge, StateBlock, EventArtwork],
  template: `
    <div class="container page">
      <header class="page-head">
        <div>
          <p class="eyebrow">Account</p>
          <h1>My bookings</h1>
        </div>
        <a class="btn btn-ghost btn-sm" routerLink="/events">Find an event →</a>
      </header>

      @if (loading()) {
        <app-state-block kind="loading" [height]="72" />
      } @else if (error()) {
        <app-state-block kind="error" title="Bookings could not be loaded" (action)="load()" />
      } @else if (bookings().length === 0) {
        <app-state-block
          kind="empty"
          title="No bookings yet"
          message="When you reserve seats they will appear here — your tickets live in this wallet."
          actionLabel="Explore events"
          actionLink="/events"
        />
      } @else {
        <div class="tabs" role="tablist" aria-label="Filter bookings">
          @for (t of tabs; track t.id) {
            <button
              type="button"
              role="tab"
              class="tab"
              [class.active]="filter() === t.id"
              [attr.aria-selected]="filter() === t.id"
              (click)="filter.set(t.id)"
            >{{ t.label }}</button>
          }
        </div>

        @if (filtered().length === 0) {
          <p class="meta">No bookings in this view.</p>
        } @else {
          @for (section of sections(); track section.key) {
            <section class="group" [attr.aria-label]="section.label">
              <h2 class="group-label num">{{ section.label }}</h2>
              <ul class="list">
                @for (b of section.items; track b.id) {
                  <li>
                    <a class="row" [routerLink]="['/bookings', b.id]">
                      @if (eventFor(b); as ev) {
                        <app-event-artwork [eventId]="ev.id" [title]="ev.title" [date]="ev.date" [artworkUrl]="ev.artworkUrl" variant="thumb" />
                      } @else {
                        <span class="art-fallback" aria-hidden="true">EF</span>
                      }
                      <span class="row-main">
                        <span class="row-title">{{ eventTitle(b.eventId) }}</span>
                        <span class="meta num">{{ eventDateLabel(b) }}</span>
                        <span class="meta mono">Ref {{ short(b.id) }} · {{ formatTs(b.createdAt) }}</span>
                      </span>
                      <span class="row-side">
                        <span class="num total">{{ money(b.totalCents) }}</span>
                        <app-status-badge [status]="b.status" />
                      </span>
                      <span class="row-arrow" aria-hidden="true">→</span>
                    </a>
                  </li>
                }
              </ul>
            </section>
          }
        }
      }
    </div>
  `,
  styles: `
    .page { padding-block: var(--space-10) var(--space-16); }
    .page-head { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--space-4); margin-bottom: var(--space-8); }
    .page-head h1 { margin-bottom: 0; }

    .tabs { display: flex; gap: var(--space-2); margin-bottom: var(--space-6); }
    .tab {
      border: 1px solid var(--line); background: var(--surface); border-radius: var(--radius-pill);
      padding: var(--space-2) var(--space-4); min-height: 36px;
      font: inherit; font-size: var(--fs-small); font-weight: 600;
      color: var(--ink-dim); cursor: pointer;
      transition: all var(--motion-fast) var(--ease-out);
    }
    .tab:hover { color: var(--ink); border-color: var(--line-strong); }
    .tab.active { background: var(--signal); border-color: var(--signal-text); color: var(--signal-ink); }

    .group { margin-bottom: var(--space-8); }
    .group-label {
      font-family: var(--font-mono); font-size: var(--fs-small); font-weight: 600;
      letter-spacing: 0.14em; text-transform: uppercase; color: var(--ink-faint);
      margin-bottom: var(--space-3);
    }
    .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-3); }
    .row {
      display: grid;
      grid-template-columns: 64px minmax(0, 1fr) auto auto;
      gap: var(--space-4); align-items: center;
      padding: var(--space-4);
      background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-lg);
      text-decoration: none; color: var(--ink);
      transition: border-color var(--motion-fast) var(--ease-out), transform var(--motion-fast) var(--ease-out), background var(--motion-fast) var(--ease-out);
    }
    .row:hover { border-color: var(--line-strong); background: var(--surface-2); transform: translateY(-1px); text-decoration: none; }
    .row app-event-artwork { display: block; }
    .art-fallback {
      width: 64px; height: 64px; border-radius: var(--radius-md);
      background: var(--surface-3); display: flex; align-items: center; justify-content: center;
      font-family: var(--font-display); font-size: 20px; color: var(--ink-faint);
    }
    .row-main { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .row-title { font-family: var(--font-display); font-size: var(--fs-card-title); font-weight: 500; }
    .row:hover .row-title { color: var(--signal-text); }
    .row-side { display: flex; flex-direction: column; align-items: flex-end; gap: var(--space-1); }
    .total { font-size: var(--fs-section); font-weight: 600; }
    .row-arrow { color: var(--ink-faint); transition: transform var(--motion-fast) var(--ease-out), color var(--motion-fast) var(--ease-out); }
    .row:hover .row-arrow { color: var(--signal-text); transform: translateX(3px); }

    @media (max-width: 640px) {
      .row { grid-template-columns: 56px 1fr auto; }
      .row-side { grid-column: 2 / 4; flex-direction: row; align-items: center; gap: var(--space-3); }
      .row-arrow { display: none; }
      .total { font-size: var(--fs-body); }
    }
  `,
})
export class BookingsPage implements OnInit {
  private readonly bookingsApi = inject(BookingsApi);
  private readonly eventsApi = inject(EventsApi);

  protected readonly bookings = signal<Booking[]>([]);
  protected readonly events = signal<Map<string, EventResponse>>(new Map());
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly filter = signal<'all' | 'active' | 'past'>('all');

  protected readonly tabs = [
    { id: 'all' as const, label: 'All' },
    { id: 'active' as const, label: 'Upcoming' },
    { id: 'past' as const, label: 'Past & other' },
  ];

  protected readonly filtered = computed(() => {
    const f = this.filter();
    const list = this.bookings();
    if (f === 'all') return list;
    if (f === 'active') return list.filter((b) => ACTIVE.has(b.status));
    return list.filter((b) => !ACTIVE.has(b.status));
  });

  protected readonly sections = computed(() => {
    const now = new Date();
    const groups: { key: string; label: string; items: Booking[] }[] = [
      { key: 'upcoming', label: 'Upcoming', items: [] },
      { key: 'past', label: 'Past & other', items: [] },
    ];
    for (const b of this.filtered()) {
      const ev = this.events().get(b.eventId);
      const d = ev ? parseLocalDateTime(ev.date) : null;
      const upcoming = ACTIVE.has(b.status) && (!d || d >= now);
      groups[upcoming ? 0 : 1].items.push(b);
    }
    // sort upcoming by event date asc, past by createdAt desc
    const byEventDate = (a: Booking, b: Booking) => {
      const da = this.events().get(a.eventId)?.date ?? '';
      const db = this.events().get(b.eventId)?.date ?? '';
      return da.localeCompare(db);
    };
    groups[0].items.sort(byEventDate);
    groups[1].items.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
    return groups.filter((g) => g.items.length > 0);
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(false);
    forkJoin({
      bookings: this.bookingsApi.list(),
      events: this.eventsApi.list(),
    }).subscribe({
      next: ({ bookings, events }) => {
        this.bookings.set(bookings);
        this.events.set(new Map(events.map((e) => [e.id, e])));
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  protected eventFor(b: Booking): EventResponse | undefined {
    return this.events().get(b.eventId);
  }

  protected eventTitle(eventId: string): string {
    return this.events().get(eventId)?.title ?? 'Event no longer listed';
  }

  protected eventDateLabel(b: Booking): string {
    const ev = this.events().get(b.eventId);
    return ev ? formatEventDateTime(ev.date) : 'Date unavailable';
  }

  protected short = shortId;
  protected money = formatMoney;
  protected formatTs = formatTimestamp;
}
