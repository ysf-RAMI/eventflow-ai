import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { EventsApi } from '../../core/api/events.api';
import { EventResponse } from '../../core/models';
import { formatEventTime, parseLocalDateTime } from '../../core/format';
import { EventCard } from '../../shared/event-card';
import { EventArtwork } from '../../shared/event-artwork';

type DatePreset = 'all' | 'upcoming' | 'week' | 'custom';
type ViewMode = 'list' | 'grid';

interface DayGroup {
  key: string;
  label: string;
  dow: string;
  dateLabel: string;
  count: number;
  events: EventResponse[];
}

/**
 * Discovery surface. List = Luma-style date-grouped rows (the default: it reads
 * better than a ragged grid at catalogue sizes of a handful of events).
 * Grid = artwork tiles for scanning. Filters map only to verified API params
 * (q, dateFrom, dateTo) — no invented facets.
 */
@Component({
  selector: 'app-explore',
  imports: [FormsModule, RouterLink, EventCard, EventArtwork],
  template: `
    <div class="container page">
      <header class="page-head">
        <div>
          <p class="eyebrow">Catalogue</p>
          <h1>Explore events</h1>
        </div>
        <p class="meta result" aria-live="polite">{{ resultLabel() }}</p>
      </header>

      <div class="toolbar">
        <form class="search-hero" (ngSubmit)="$event.preventDefault()">
          <label class="sr-only" for="q">Search events</label>
          <input id="q" name="q" type="search" [(ngModel)]="q" (ngModelChange)="onQueryChange($event)"
                 placeholder="Search by title — try “jazz”" autocomplete="off" />
        </form>
        <div class="controls">
          <div class="seg" role="group" aria-label="Date filter">
            @for (p of presets; track p.id) {
              <button type="button" [class.active]="preset === p.id" [attr.aria-pressed]="preset === p.id" (click)="setPreset(p.id)">{{ p.label }}</button>
            }
          </div>
          <div class="seg" role="group" aria-label="View">
            <button type="button" [class.active]="view() === 'list'" (click)="view.set('list')" aria-pressed="{{ view() === 'list' }}">List</button>
            <button type="button" [class.active]="view() === 'grid'" (click)="view.set('grid')" aria-pressed="{{ view() === 'grid' }}">Grid</button>
          </div>
        </div>
      </div>

      @if (preset === 'custom') {
        <div class="custom-range">
          <div class="field">
            <label for="dateFrom">From</label>
            <input id="dateFrom" name="dateFrom" type="datetime-local" [(ngModel)]="dateFrom" (ngModelChange)="onCustomChange()" />
          </div>
          <div class="field">
            <label for="dateTo">To</label>
            <input id="dateTo" name="dateTo" type="datetime-local" [(ngModel)]="dateTo" (ngModelChange)="onCustomChange()" />
          </div>
        </div>
      }
      @if (dateError()) {
        <p class="error-text" role="alert">The start date must be before the end date.</p>
      }
      @if (hasFilters() || q) {
        <button class="btn btn-quiet btn-sm clear" type="button" (click)="clear()">× Clear filters</button>
      }

      @if (loading()) {
        <div class="rows" role="status" aria-label="Loading events">
          @for (i of [0, 1, 2, 3]; track i) {
            <div class="skeleton row-skeleton"></div>
          }
        </div>
      } @else if (error()) {
        <div class="banner banner-danger" role="alert">
          Events could not be loaded.
          <button class="btn btn-quiet btn-sm" type="button" (click)="load()">Try again</button>
        </div>
      } @else if (events().length === 0) {
        <div class="empty">
          <p class="state-title">{{ q || hasFilters() ? 'No events match' : 'No upcoming events' }}</p>
          <p class="meta">{{ q || hasFilters() ? 'Try a different title, widen the dates, or clear the filters.' : 'Check back soon — new events appear here as they are published.' }}</p>
          @if (q || hasFilters()) {
            <button class="btn btn-secondary" type="button" (click)="clear()">Clear filters</button>
          } @else {
            <a class="btn btn-secondary" routerLink="/assistant">Ask the assistant what's on</a>
          }
        </div>
      } @else if (view() === 'grid') {
        <div class="cards">
          @for (event of events(); track event.id) {
            <app-event-card [event]="event" />
          }
        </div>
      } @else {
        <div class="day-list">
          @for (g of groups(); track g.key) {
            <section class="day-group" [attr.aria-label]="g.label">
              <div class="day-rail" aria-hidden="true">
                <span class="rail-dow">{{ g.dow }}</span>
                <span class="rail-date num">{{ g.dateLabel }}</span>
              </div>
              <div class="day-body">
                <h2 class="sr-only">{{ g.label }}</h2>
                <ul>
                  @for (ev of g.events; track ev.id) {
                    <li>
                      <a class="row" [routerLink]="['/events', ev.id]">
                        <span class="row-art">
                          <app-event-artwork [eventId]="ev.id" [title]="ev.title" [date]="ev.date" [artworkUrl]="ev.artworkUrl" variant="thumb" [showDate]="false" />
                        </span>
                        <span class="row-main">
                          <span class="row-title">{{ ev.title }}</span>
                          <span class="row-sub num">{{ timeLabel(ev.date) }} · event local time</span>
                        </span>
                        <span class="row-cta">
                          <span class="cta-text">View event</span>
                          <span class="row-arrow" aria-hidden="true">→</span>
                        </span>
                      </a>
                    </li>
                  }
                </ul>
              </div>
            </section>
          }
        </div>

        <aside class="ask-strip">
          <p><strong>Can't find what you're after?</strong> Ask the assistant in plain language — it reads the live catalogue.</p>
          <a class="btn btn-ghost btn-sm" routerLink="/assistant">Ask EventFlow AI</a>
        </aside>
      }
    </div>
  `,
  styles: `
    .page { padding-block: var(--space-10) var(--space-16); }
    .page-head { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--space-6); margin-bottom: var(--space-8); }
    .page-head h1 { margin-bottom: 0; }
    .result { margin: 0 0 6px; white-space: nowrap; }

    .toolbar { display: flex; flex-direction: column; gap: var(--space-4); margin-bottom: var(--space-4); }
    .search-hero { max-width: 620px; }
    .controls { display: flex; gap: var(--space-3); flex-wrap: wrap; justify-content: space-between; align-items: center; }

    .seg {
      display: inline-flex; gap: 2px;
      background: var(--surface); border: 1px solid var(--line);
      border-radius: var(--radius-md); padding: 3px;
    }
    .seg button {
      border: 0; background: transparent; padding: 0 var(--space-4);
      min-height: 32px; border-radius: var(--radius-sm);
      font: inherit; font-size: var(--fs-small); font-weight: 600;
      color: var(--ink-dim); cursor: pointer; white-space: nowrap;
      transition: background var(--motion-fast) var(--ease-out), color var(--motion-fast) var(--ease-out);
    }
    .seg button.active { background: var(--surface-3); color: var(--signal-text); }
    .seg button:hover:not(.active) { color: var(--ink); }

    /* narrow screens: segmented controls wrap instead of overflowing */
    @media (max-width: 480px) {
      .controls { gap: var(--space-2); }
      .seg { flex-wrap: wrap; row-gap: 2px; max-width: 100%; }
      .seg button { padding: 0 var(--space-3); min-height: 30px; }
    }

    .custom-range { display: flex; gap: var(--space-4); flex-wrap: wrap; margin-bottom: var(--space-4); }
    .custom-range .field { margin-bottom: 0; min-width: 200px; }
    .custom-range input {
      font: inherit; padding: var(--space-2) var(--space-3); min-height: var(--control-compact);
      border: 1px solid var(--line-strong); border-radius: var(--radius-md);
      background: var(--surface-2); color: var(--ink);
    }
    .error-text { color: var(--danger); font-size: var(--fs-small); }
    .clear { margin-bottom: var(--space-4); }

    .cards { display: grid; gap: var(--space-8) var(--space-6); grid-template-columns: repeat(4, minmax(0, 1fr)); margin-top: var(--space-6); }
    @media (max-width: 1100px) { .cards { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
    @media (max-width: 767px) { .cards { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-6) var(--space-4); } }
    @media (max-width: 420px) { .cards { grid-template-columns: minmax(0, 1fr); } }

    /* list view */
    .day-list { margin-top: var(--space-8); max-width: 1040px; }
    .day-group {
      display: grid; grid-template-columns: 104px minmax(0, 1fr);
      gap: var(--space-6);
      padding-block: var(--space-2);
      border-top: 1px solid var(--line);
    }
    .day-group:first-child { border-top: 0; }
    .day-rail {
      display: flex; flex-direction: column; gap: 2px;
      padding-top: var(--space-4);
      position: sticky; top: 84px; align-self: start;
    }
    .rail-dow {
      font-family: var(--font-mono); font-size: 10.5px; font-weight: 600;
      letter-spacing: 0.16em; color: var(--ink-faint);
    }
    .rail-date {
      font-family: var(--font-display); font-size: 20px; font-weight: 500;
      letter-spacing: -0.01em; color: var(--ink-dim);
    }
    .day-body ul { list-style: none; margin: 0; padding: 0; }
    .row {
      display: grid; grid-template-columns: 88px minmax(0, 1fr) auto;
      gap: var(--space-5); align-items: center;
      padding: var(--space-3); border-radius: var(--radius-lg);
      text-decoration: none; color: var(--ink);
      transition: background var(--motion-fast) var(--ease-out);
    }
    .row:hover, .row:focus-visible { background: var(--surface); text-decoration: none; }
    .row-art { display: block; width: 88px; }
    .row-art app-event-artwork { display: block; border-radius: var(--radius-md); }
    .row-main { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .row-title {
      font-family: var(--font-display); font-size: 21px; font-weight: 500;
      letter-spacing: -0.012em; line-height: 1.2;
      transition: color var(--motion-fast) var(--ease-out);
    }
    .row:hover .row-title { color: var(--signal-text); }
    .row-sub { font-size: var(--fs-small); color: var(--ink-dim); }
    .row-cta { display: flex; align-items: center; gap: var(--space-3); padding-right: var(--space-3); }
    .cta-text { font-size: var(--fs-secondary); color: var(--ink-dim); }
    .row-arrow {
      color: var(--ink-faint); font-size: var(--fs-section);
      transition: transform var(--motion-fast) var(--ease-out), color var(--motion-fast) var(--ease-out);
    }
    .row:hover .row-arrow { color: var(--signal-text); transform: translateX(3px); }

    .row-skeleton { height: 112px; border-radius: var(--radius-lg); margin-bottom: var(--space-3); }

    .ask-strip {
      display: flex; align-items: center; justify-content: space-between; gap: var(--space-4);
      flex-wrap: wrap; margin-top: var(--space-6);
      padding: var(--space-5) var(--space-6);
      border: 1px dashed var(--line-strong); border-radius: var(--radius-lg);
      background: var(--surface);
    }
    .ask-strip p { margin: 0; font-size: var(--fs-secondary); color: var(--ink-dim); }
    .ask-strip strong { color: var(--ink); }

    .empty { padding: var(--space-16) 0; text-align: center; display: flex; flex-direction: column; align-items: center; gap: var(--space-3); }
    .empty .meta { margin: 0; max-width: 44ch; }
    .state-title { font-family: var(--font-display); font-size: var(--fs-section); margin: 0; }

    @media (max-width: 640px) {
      .page-head { flex-direction: column; align-items: flex-start; gap: var(--space-2); }
      .result { margin: 0; }
      .day-group { grid-template-columns: minmax(0, 1fr); gap: 0; padding-block: var(--space-4); }
      .day-rail {
        position: static; flex-direction: row; align-items: baseline; gap: var(--space-2);
        padding: 0 0 var(--space-2) var(--space-3);
      }
      .rail-date { font-size: 15px; color: var(--ink-faint); }
      .row { grid-template-columns: 64px minmax(0, 1fr) auto; gap: var(--space-3); }
      .row-art { width: 64px; }
      .row-title { font-size: 17px; }
      .cta-text { display: none; }
    }
  `,
})
export class ExplorePage implements OnInit {
  private readonly eventsApi = inject(EventsApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly events = signal<EventResponse[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly dateError = signal(false);
  protected readonly view = signal<ViewMode>('list');

  protected q = '';
  protected preset: DatePreset = 'all';
  protected dateFrom = '';
  protected dateTo = '';
  protected readonly presets: { id: DatePreset; label: string }[] = [
    { id: 'all', label: 'All dates' },
    { id: 'upcoming', label: 'Upcoming' },
    { id: 'week', label: 'This week' },
    { id: 'custom', label: 'Custom' },
  ];
  private debounce: ReturnType<typeof setTimeout> | null = null;

  protected readonly groups = computed<DayGroup[]>(() => {
    const byDay = new Map<string, EventResponse[]>();
    for (const ev of this.events()) {
      const d = parseLocalDateTime(ev.date);
      const key = d ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : 'undated';
      const list = byDay.get(key) ?? [];
      list.push(ev);
      byDay.set(key, list);
    }
    return [...byDay.entries()]
      .sort(([a], [b]) => (a === 'undated' ? 1 : b === 'undated' ? -1 : a.localeCompare(b)))
      .map(([key, list]) => {
        const d = parseLocalDateTime(list[0].date);
        const label = d
          ? d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
          : 'Date to be announced';
        const dow = d ? d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase() : '—';
        const dateLabel = d
          ? `${String(d.getDate()).padStart(2, '0')} ${d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}`
          : 'TBA';
        return { key, label, dow, dateLabel, count: list.length, events: list };
      });
  });

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    this.q = params.get('q') ?? '';
    const df = params.get('dateFrom');
    const dt = params.get('dateTo');
    if (df || dt) {
      this.preset = 'custom';
      this.dateFrom = df ?? '';
      this.dateTo = dt ?? '';
    } else if (params.get('preset') === 'upcoming') {
      this.preset = 'upcoming';
    }
    this.load();
  }

  protected onQueryChange(value: string): void {
    this.q = value;
    if (this.debounce) clearTimeout(this.debounce);
    this.debounce = setTimeout(() => this.syncUrlAndLoad(), 300);
  }

  protected setPreset(p: DatePreset): void {
    this.preset = p;
    this.syncUrlAndLoad();
  }

  protected onCustomChange(): void {
    this.validateDates();
    this.syncUrlAndLoad();
  }

  protected clear(): void {
    this.q = '';
    this.preset = 'all';
    this.dateFrom = '';
    this.dateTo = '';
    this.dateError.set(false);
    this.syncUrlAndLoad();
  }

  protected hasFilters(): boolean {
    return this.preset !== 'all';
  }

  protected resultLabel(): string {
    if (this.loading()) return 'Loading…';
    const n = this.events().length;
    return `${n} event${n === 1 ? '' : 's'}${this.q.trim() ? ` matching “${this.q.trim()}”` : ''}`;
  }

  protected timeLabel(date: string): string {
    return formatEventTime(date);
  }

  protected load(): void {
    if (this.dateError()) return;
    this.loading.set(true);
    this.error.set(false);
    this.eventsApi.list(this.buildQuery()).subscribe({
      next: (list) => {
        this.events.set(list);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  private buildQuery() {
    const { dateFrom, dateTo } = this.resolvedRange();
    return {
      q: this.q.trim() || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
    };
  }

  private resolvedRange(): { dateFrom: string; dateTo: string } {
    const now = new Date();
    const toApi = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:00`;
    if (this.preset === 'upcoming') return { dateFrom: toApi(now), dateTo: '' };
    if (this.preset === 'week') {
      const end = new Date(now.getTime() + 7 * 86400000);
      return { dateFrom: toApi(now), dateTo: toApi(end) };
    }
    if (this.preset === 'custom') {
      return { dateFrom: this.toApiDate(this.dateFrom), dateTo: this.toApiDate(this.dateTo) };
    }
    return { dateFrom: '', dateTo: '' };
  }

  private toApiDate(local: string): string {
    if (!local) return '';
    return local.length === 16 ? `${local}:00` : local;
  }

  private validateDates(): void {
    if (this.preset !== 'custom' || !this.dateFrom || !this.dateTo) {
      this.dateError.set(false);
      return;
    }
    this.dateError.set(this.dateFrom > this.dateTo);
  }

  private syncUrlAndLoad(): void {
    this.validateDates();
    const { dateFrom, dateTo } = this.resolvedRange();
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: this.q.trim() || null,
        dateFrom: dateFrom || null,
        dateTo: dateTo || null,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    this.load();
  }
}
