import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EventsApi } from '../../core/api/events.api';
import { SeatsApi } from '../../core/api/seats.api';
import { AuthService } from '../../core/auth/auth.service';
import { EventResponse, AvailabilityResponse } from '../../core/models';
import { formatEventTime, parseLocalDateTime } from '../../core/format';
import { EventArtwork } from '../../shared/event-artwork';
import { StateBlock } from '../../shared/state-block';

@Component({
  selector: 'app-event-detail',
  imports: [RouterLink, EventArtwork, StateBlock],
  template: `
    <div class="container page">
      @if (loading()) {
        <app-state-block kind="loading" [height]="420" />
      } @else if (notFound()) {
        <app-state-block
          kind="empty"
          title="This event isn't available"
          message="It may have been removed or is not published yet."
          actionLabel="Back to Explore"
          actionLink="/events"
        />
      } @else if (error()) {
        <app-state-block kind="error" title="This event could not be loaded" (action)="load()" />
      } @else if (event(); as ev) {
        <a class="back" routerLink="/events">← All events</a>

        <article class="layout">
          <div class="main">
            <header class="intro">
              <div class="art">
                <app-event-artwork [eventId]="ev.id" [title]="ev.title" [date]="ev.date" [artworkUrl]="ev.artworkUrl" variant="poster" [showDate]="false" />
              </div>
              <div class="head">
                <p class="eyebrow">Live event</p>
                <h1 class="event-title">{{ ev.title }}</h1>

                <div class="when">
                  <span class="when-day">{{ dateBig() }}</span>
                  <span class="when-time num">{{ timeLabel() }} · event local time</span>
                </div>

                @if (availability(); as av) {
                  <p class="avail-line">
                    <span class="dot" [class.low]="av.available === 0" aria-hidden="true"></span>
                    @if (av.available === 0) {
                      Sold out
                    } @else {
                      <strong class="num">{{ av.available }}</strong> of <span class="num">{{ av.total }}</span> seats available
                    }
                  </p>
                }
              </div>
            </header>

            <div class="notes">
              @if (ev.description) {
                <section class="about" aria-labelledby="about-h">
                  <h2 id="about-h">About this event</h2>
                  <p class="description">{{ ev.description }}</p>
                </section>
              }

              <section class="good" aria-labelledby="good-h">
                <h2 id="good-h">Good to know</h2>
                <dl class="facts">
                  <div>
                    <dt>Seating</dt>
                    <dd>Reserved seats, each priced individually</dd>
                  </div>
                  <div>
                    <dt>Hold</dt>
                    <dd>Seats are held for 15 minutes while you pay</dd>
                  </div>
                  <div>
                    <dt>Payment</dt>
                    <dd>Checkout completes in one step from the seat map</dd>
                  </div>
                  <div>
                    <dt>Account</dt>
                    <dd>Sign in only when you reserve</dd>
                  </div>
                </dl>
              </section>
            </div>
          </div>

          <aside class="side" aria-label="Reservation">
            <div class="side-card">
              <h2 class="side-title">Reserve seats</h2>

              @if (availability(); as av) {
                <p class="side-avail">
                  @if (av.available === 0) {
                    <span class="sold-out">Sold out</span>
                  } @else {
                    <span class="big num">{{ av.available }}</span>
                    <span class="of num">/ {{ av.total }}</span>
                    <span class="label">seats available</span>
                  }
                </p>
                <div class="meter" role="img" [attr.aria-label]="av.available + ' of ' + av.total + ' seats available'">
                  <span class="meter-fill" [style.width.%]="percentAvailable()"></span>
                </div>

                <details class="more">
                  <summary>Availability breakdown</summary>
                  <dl class="mini">
                    <div><dt>Available</dt><dd class="num">{{ av.available }}</dd></div>
                    <div><dt>Held</dt><dd class="num">{{ av.held }}</dd></div>
                    <div><dt>Sold</dt><dd class="num">{{ av.sold }}</dd></div>
                  </dl>
                </details>
              } @else if (availLoading()) {
                <p class="meta">Checking availability…</p>
              }

              @if (auth.isAdmin()) {
                <p class="meta admin-note">Admins manage events and cannot book seats.</p>
                <a class="btn btn-secondary btn-block" routerLink="/admin/events">Go to admin</a>
              } @else if (availability()?.available === 0) {
                <button class="btn btn-secondary btn-block" type="button" disabled>Sold out</button>
                <p class="note">Every seat is currently sold or held. Check back later.</p>
              } @else {
                <a class="btn btn-primary btn-block" [routerLink]="['/events', ev.id, 'seats']">Choose seats</a>
                <p class="note">Browse seats without an account — sign-in is required only to reserve.</p>
              }

              <a class="ai-link" [routerLink]="['/assistant']" [queryParams]="{ q: 'Tell me about ' + ev.title }">
                <span aria-hidden="true">✦</span> Ask about this event
              </a>
            </div>
          </aside>
        </article>

        @if (!auth.isAdmin() && availability(); as av) {
          @if (av.available > 0) {
            <div class="mobile-cta">
              <div class="mc-info">
                <span class="mc-count num">{{ av.available }} / {{ av.total }}</span>
                <span class="mc-label">seats available</span>
              </div>
              <a class="btn btn-primary" [routerLink]="['/events', ev.id, 'seats']">Choose seats</a>
            </div>
          }
        }
      }
    </div>
  `,
  styles: `
    .page { padding-block: var(--space-6) var(--space-16); }
    .back {
      display: inline-block; margin-bottom: var(--space-6);
      font-size: var(--fs-secondary); color: var(--ink-dim); text-decoration: none;
    }
    .back:hover { color: var(--signal-text); text-decoration: none; }

    .layout {
      display: grid; grid-template-columns: minmax(0, 1fr) 348px;
      gap: var(--space-12); align-items: start;
    }
    .main { min-width: 0; }

    .intro {
      display: grid; grid-template-columns: 236px minmax(0, 1fr);
      gap: var(--space-8); align-items: start;
      padding-bottom: var(--space-8); border-bottom: 1px solid var(--line);
    }
    .art { display: block; }
    .art app-event-artwork { display: block; box-shadow: var(--shadow-2); }

    .head { padding-top: var(--space-2); }
    .head .eyebrow { margin-bottom: var(--space-3); }
    .event-title {
      font-size: clamp(30px, 4vw, 46px);
      font-weight: 500; letter-spacing: -0.025em; line-height: 1.03;
      margin: 0 0 var(--space-5); text-wrap: balance;
    }
    .when { display: flex; flex-direction: column; gap: 2px; margin-bottom: var(--space-4); }
    .when-day { font-family: var(--font-display); font-size: 22px; font-weight: 500; letter-spacing: -0.01em; }
    .when-time { font-size: var(--fs-small); color: var(--ink-dim); letter-spacing: 0.03em; }
    .avail-line { display: flex; align-items: center; gap: var(--space-2); margin: 0; font-size: var(--fs-secondary); color: var(--ink-dim); }
    .avail-line strong { color: var(--ink); font-weight: 600; }
    .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--success); box-shadow: 0 0 0 3px var(--success-dim); }
    .dot.low { background: var(--danger); box-shadow: 0 0 0 3px var(--danger-dim); }

    .notes {
      display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
      gap: var(--space-10); padding-top: var(--space-8);
    }
    .notes h2 { font-size: var(--fs-section); margin-bottom: var(--space-3); }
    .description { font-size: 16.5px; line-height: 1.72; color: var(--ink-dim); white-space: pre-line; margin: 0; max-width: 58ch; }

    .facts { margin: 0; display: flex; flex-direction: column; }
    .facts div {
      display: grid; grid-template-columns: 96px minmax(0, 1fr);
      gap: var(--space-4); padding: var(--space-3) 0;
      border-bottom: 1px solid var(--line);
    }
    .facts div:first-child { border-top: 1px solid var(--line); }
    .facts dt {
      font-family: var(--font-mono); font-size: 10.5px; font-weight: 600;
      letter-spacing: 0.12em; text-transform: uppercase; color: var(--ink-faint);
      padding-top: 3px;
    }
    .facts dd { margin: 0; font-size: var(--fs-secondary); line-height: 1.45; color: var(--ink); }

    .side { position: sticky; top: 88px; }
    .side-card {
      padding: var(--space-6);
      background: var(--surface);
      border: 1px solid var(--line-strong);
      border-radius: var(--radius-lg);
    }
    .side-title { font-size: 20px; margin-bottom: var(--space-4); }
    .side-avail { display: flex; align-items: baseline; gap: var(--space-2); margin: 0 0 var(--space-3); flex-wrap: wrap; }
    .side-avail .big { font-family: var(--font-display); font-size: 34px; font-weight: 500; line-height: 1; letter-spacing: -0.02em; }
    .side-avail .of { color: var(--ink-faint); font-size: var(--fs-secondary); }
    .side-avail .label { font-size: var(--fs-small); color: var(--ink-dim); }
    .sold-out { font-family: var(--font-display); font-size: 26px; color: var(--danger); }

    .meter { height: 4px; border-radius: 999px; background: var(--surface-3); overflow: hidden; margin-bottom: var(--space-4); }
    .meter-fill { display: block; height: 100%; background: var(--signal); border-radius: 999px; transition: width var(--motion-slow) var(--ease-out); }

    .more { margin-bottom: var(--space-5); }
    .more summary {
      cursor: pointer; font-size: var(--fs-small); color: var(--ink-dim);
      list-style: none; display: flex; align-items: center; gap: var(--space-2);
    }
    .more summary::-webkit-details-marker { display: none; }
    .more summary::before { content: '▸'; font-size: 10px; color: var(--ink-faint); transition: transform var(--motion-fast) var(--ease-out); }
    .more[open] summary::before { transform: rotate(90deg); }
    .more summary:hover { color: var(--ink); }
    .mini { margin: var(--space-3) 0 0; display: flex; flex-direction: column; gap: 2px; }
    .mini div { display: flex; justify-content: space-between; padding: 4px 0; }
    .mini dt { font-size: var(--fs-small); color: var(--ink-dim); }
    .mini dd { margin: 0; font-size: var(--fs-small); font-weight: 600; }

    .btn-block { width: 100%; }
    .note { font-size: var(--fs-small); color: var(--ink-faint); margin: var(--space-3) 0 0; line-height: 1.5; }
    .admin-note { margin-bottom: var(--space-3); }

    .ai-link {
      display: inline-flex; align-items: center; gap: var(--space-2);
      margin-top: var(--space-5); padding-top: var(--space-4);
      border-top: 1px solid var(--line); width: 100%;
      color: var(--ink); text-decoration: underline;
      text-decoration-color: var(--line-strong); text-underline-offset: 2px;
      font-size: var(--fs-small); font-weight: 550;
    }
    .ai-link:hover { text-decoration-color: var(--ink); }

    .mobile-cta { display: none; }

    @media (max-width: 1100px) {
      .layout { grid-template-columns: minmax(0, 1fr) 300px; gap: var(--space-8); }
      .intro { grid-template-columns: 200px minmax(0, 1fr); gap: var(--space-6); }
    }
    @media (max-width: 1023px) {
      .layout { grid-template-columns: minmax(0, 1fr); }
      .side { position: static; }
      .side-card { display: grid; grid-template-columns: 1fr auto; gap: var(--space-4) var(--space-6); align-items: center; }
      .side-card > * { grid-column: 1 / -1; }
      .side-card > .btn-block { grid-column: 2; grid-row: 2; width: auto; min-width: 200px; }
      .side-card > .side-avail { grid-column: 1; grid-row: 2; margin: 0; }
      .side-title, .more, .note, .ai-link, .meter { display: none; }
    }
    @media (max-width: 767px) {
      .intro { grid-template-columns: minmax(0, 1fr); gap: var(--space-6); }
      .art { max-width: none; }
      .art app-event-artwork { --art-ratio: 4 / 3; }
      .notes { grid-template-columns: minmax(0, 1fr); gap: var(--space-8); }
      /* the bottom bar owns the primary action on phones; keep the aside for
         the availability breakdown and the assistant entry point only */
      .side { display: block; }
      .side-card { display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-4); }
      .side-title, .side-avail, .meter, .btn-block, .note, .admin-note { display: none; }
      .more { display: block; margin: 0; }
      .ai-link { display: inline-flex; margin: 0; padding-top: 0; border-top: 0; }
      .page { padding-bottom: calc(var(--space-16) + 140px); }
      .mobile-cta {
        display: flex;
        position: fixed; left: 0; right: 0; z-index: 45;
        bottom: calc(60px + env(safe-area-inset-bottom));
        align-items: center; justify-content: space-between; gap: var(--space-3);
        padding: var(--space-3) var(--space-4);
        background: var(--canvas-glass);
        backdrop-filter: blur(14px);
        border-top: 1px solid var(--line-strong);
      }
      .mc-info { display: flex; flex-direction: column; line-height: 1.2; }
      .mc-count { font-family: var(--font-display); font-size: 20px; font-weight: 500; }
      .mc-label { font-size: 11px; color: var(--ink-dim); }
      .mobile-cta .btn { min-width: 160px; }
    }
  `,
})
export class EventDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly eventsApi = inject(EventsApi);
  private readonly seatsApi = inject(SeatsApi);
  protected readonly auth = inject(AuthService);

  protected readonly event = signal<EventResponse | null>(null);
  protected readonly availability = signal<AvailabilityResponse | null>(null);
  protected readonly loading = signal(true);
  protected readonly availLoading = signal(false);
  protected readonly error = signal(false);
  protected readonly notFound = signal(false);

  private eventId = '';

  protected readonly percentAvailable = computed(() => {
    const av = this.availability();
    if (!av || av.total === 0) return 0;
    return Math.round((av.available / av.total) * 100);
  });

  ngOnInit(): void {
    this.eventId = this.route.snapshot.paramMap.get('eventId') ?? '';
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.notFound.set(false);
    this.eventsApi.get(this.eventId).subscribe({
      next: (ev) => {
        this.event.set(ev);
        this.loading.set(false);
        this.loadAvailability();
      },
      error: (err) => {
        this.loading.set(false);
        if (err.status === 404) this.notFound.set(true);
        else this.error.set(true);
      },
    });
  }

  private loadAvailability(): void {
    this.availLoading.set(true);
    this.seatsApi.availability(this.eventId).subscribe({
      next: (av) => {
        this.availability.set(av);
        this.availLoading.set(false);
      },
      error: () => this.availLoading.set(false),
    });
  }

  protected dateBig(): string {
    const d = parseLocalDateTime(this.event()?.date);
    return d
      ? d.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' })
      : '';
  }

  protected timeLabel(): string {
    return formatEventTime(this.event()?.date) || 'Time to be announced';
  }
}
