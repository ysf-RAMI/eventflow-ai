import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { EventsApi } from '../../core/api/events.api';
import { SeatsApi } from '../../core/api/seats.api';
import { AvailabilityResponse, EventResponse } from '../../core/models';
import { formatEventDateTime } from '../../core/format';
import { StatusBadge } from '../../shared/status-badge';
import { StateBlock } from '../../shared/state-block';
import { EventArtwork } from '../../shared/event-artwork';
import { ArtworkDialog } from './artwork-dialog';

interface Row {
  event: EventResponse;
  availability: AvailabilityResponse | null;
}

/**
 * Admin workspace list — all events including drafts (GET /api/events/manage).
 * Availability counts are fetched per event from the real seats endpoint;
 * drafts simply show none.
 */
@Component({
  selector: 'app-admin-events',
  imports: [RouterLink, FormsModule, StatusBadge, StateBlock, EventArtwork, ArtworkDialog],
  template: `
    <header class="head">
      <div>
        <p class="eyebrow">Workspace</p>
        <h1>Events</h1>
        <p class="meta">{{ rows().length }} event{{ rows().length === 1 ? '' : 's' }}</p>
      </div>
      <a class="btn btn-primary" routerLink="/admin/events/new">New event</a>
    </header>

    <div class="banner banner-info" role="note">
      Drafts are visible here for management and can be edited before publishing. Customers only ever see published events.
    </div>

    @if (rows().length > 3) {
      <div class="search">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <input type="search" [ngModel]="query()" (ngModelChange)="query.set($event)" placeholder="Filter events…" aria-label="Filter events" />
      </div>
    }

    @if (loading()) {
      <app-state-block kind="loading" [height]="56" />
    } @else if (error()) {
      <app-state-block kind="error" title="Events could not be loaded" (action)="load()" />
    } @else if (rows().length === 0) {
      <app-state-block kind="empty" title="No events yet" actionLabel="Create event" actionLink="/admin/events/new" />
    } @else if (filtered().length === 0) {
      <app-state-block kind="empty" title="No events match your filter" actionLabel="Clear filter" (action)="query.set('')" />
    } @else {
      <ul class="list">
        @for (r of filtered(); track r.event.id) {
          <li class="row">
            <app-event-artwork [eventId]="r.event.id" [title]="r.event.title" [date]="r.event.date" [artworkUrl]="r.event.artworkUrl" variant="thumb" />
            <div class="row-main">
              <a class="row-title" [routerLink]="['/events', r.event.id]" target="_blank" rel="noopener">{{ r.event.title }}</a>
              <span class="meta num">{{ dateLabel(r.event.date) }}</span>
            </div>
            <div class="row-side">
              @if (r.availability; as av) {
                <span class="meta num seats">{{ av.available }}/{{ av.total }} seats</span>
              }
              <app-status-badge kind="event" [status]="r.event.status" />
              @if (r.event.status === 'DRAFT') {
                <a class="btn btn-quiet btn-sm" [routerLink]="['/admin/events', r.event.id, 'edit']">Edit</a>
              }
              <button type="button" class="btn btn-quiet btn-sm" (click)="openArtwork(r.event)">Artwork</button>
              <a class="btn btn-quiet btn-sm" [routerLink]="['/events', r.event.id]" target="_blank" rel="noopener">Open ↗</a>
            </div>
          </li>
        }
      </ul>
    }

    @if (artworkEvent(); as ev) {
      <app-artwork-dialog
        [event]="ev"
        (changed)="onArtworkChanged($event)"
        (closed)="artworkEvent.set(null)"
      />
    }
  `,
  styles: `
    .head { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--space-4); margin-bottom: var(--space-6); flex-wrap: wrap; }
    .head h1 { margin-bottom: var(--space-1); }
    .head .meta { margin: 0; }
    .banner { margin-bottom: var(--space-6); }

    .search {
      display: flex; align-items: center; gap: var(--space-2);
      background: var(--surface-2); border: 1px solid var(--line);
      border-radius: var(--radius-md); padding: 0 var(--space-3);
      margin-bottom: var(--space-5); max-width: 360px;
      color: var(--ink-faint);
      transition: border-color var(--motion-fast) var(--ease-out);
    }
    .search:focus-within { border-color: var(--signal-text); }
    .search input {
      flex: 1; min-width: 0; font: inherit; font-size: var(--fs-body);
      padding: var(--space-2) 0; border: 0; background: transparent;
      color: var(--ink); min-height: 40px;
    }
    .search input:focus-visible { outline: none; }
    .search input::placeholder { color: var(--ink-faint); }

    .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-3); }
    .row {
      display: grid; grid-template-columns: 56px minmax(0, 1fr) auto;
      gap: var(--space-4); align-items: center;
      padding: var(--space-4);
      background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-lg);
      transition: border-color var(--motion-fast) var(--ease-out);
    }
    .row:hover { border-color: var(--line-strong); }
    .row app-event-artwork { display: block; }
    .row-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .row-title {
      font-family: var(--font-display); font-size: var(--fs-card-title); font-weight: 500;
      color: var(--ink); text-decoration: none;
    }
    .row-title:hover { color: var(--signal-text); }
    .row-side { display: flex; align-items: center; gap: var(--space-4); flex-wrap: wrap; justify-content: flex-end; }
    .row-side .btn-quiet { color: var(--ink-dim); font-weight: 550; }
    .row-side .btn-quiet:hover { color: var(--signal-text); background: var(--signal-dim); }
    .seats { min-width: 90px; text-align: right; }

    @media (max-width: 767px) {
      .row { grid-template-columns: 48px 1fr; }
      .row-side { grid-column: 2; flex-wrap: wrap; gap: var(--space-2) var(--space-3); }
      .seats { min-width: 0; text-align: left; }
    }
  `,
})
export class AdminEventsPage implements OnInit {
  private readonly eventsApi = inject(EventsApi);
  private readonly seatsApi = inject(SeatsApi);

  protected readonly rows = signal<Row[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly artworkEvent = signal<EventResponse | null>(null);
  // A signal, not a plain property: `filtered` is a computed() and only
  // re-evaluates when a reactive dependency changes — a plain `query` left
  // the admin filter permanently showing the unfiltered list.
  protected readonly query = signal('');

  protected openArtwork(event: EventResponse): void {
    this.artworkEvent.set(event);
  }

  protected onArtworkChanged(updated: EventResponse): void {
    this.rows.update((rows) =>
      rows.map((r) => (r.event.id === updated.id ? { ...r, event: updated } : r)),
    );
    this.artworkEvent.set(null);
  }

  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return this.rows();
    return this.rows().filter((r) => r.event.title.toLowerCase().includes(q));
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.eventsApi.manage().subscribe({
      next: (events) => {
        // forkJoin([]) completes WITHOUT emitting, so an empty catalogue must
        // short-circuit to the empty state explicitly.
        if (events.length === 0) {
          this.rows.set([]);
          this.loading.set(false);
          return;
        }
        forkJoin(
          events.map((ev) =>
            this.seatsApi.availability(ev.id).pipe(
              map((availability) => ({ event: ev, availability }) as Row),
              catchError(() => of({ event: ev, availability: null } as Row)),
            ),
          ),
        ).subscribe((rows) => {
          rows.sort((a, b) => b.event.date.localeCompare(a.event.date));
          this.rows.set(rows);
          this.loading.set(false);
        });
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  protected dateLabel = formatEventDateTime;
}
