import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { EventsApi } from '../../core/api/events.api';
import { EventResponse } from '../../core/models';
import { formatEventDayTime } from '../../core/format';
import { EventCard } from '../../shared/event-card';
import { EventArtwork } from '../../shared/event-artwork';

const SUGGESTIONS = [
  'What events are coming up?',
  'Find me a jazz event.',
  'How long is a seat held?',
];

@Component({
  selector: 'app-home',
  imports: [FormsModule, RouterLink, EventCard, EventArtwork],
  template: `
    <section class="hero">
      <div class="container hero-grid">
        <div class="hero-copy">
          <p class="eyebrow">Live events · Reserved seats · Demo payments</p>
          <h1 class="display-title">Find your<br>next <em>night out.</em></h1>
          <p class="lede">Discover what's on, pick your exact seats, and hold them in one flow. Ask the assistant anything about events, availability or booking.</p>

          <form class="search-hero" (ngSubmit)="go()">
            <label class="sr-only" for="hero-q">Search events</label>
            <input id="hero-q" name="q" type="search" [(ngModel)]="query" placeholder="Search events — try “jazz”" autocomplete="off" />
            <button class="btn btn-primary" type="submit">Search</button>
          </form>

          <div class="hero-actions">
            <a class="btn btn-ghost" routerLink="/assistant">
              <span aria-hidden="true">✦</span> Ask the assistant
            </a>
            <a class="link-arrow" routerLink="/events">Browse all {{ countLabel() }} →</a>
          </div>
          <p class="hero-note">Browsing needs no account. Payments are simulated — no money is ever charged.</p>
        </div>

        @if (featured(); as ev) {
          <a class="featured" [routerLink]="['/events', ev.id]">
            <app-event-artwork [eventId]="ev.id" [title]="ev.title" [date]="ev.date" [artworkUrl]="ev.artworkUrl" variant="hero" [showDate]="false" />
            <div class="featured-overlay">
              <span class="tag">Featured</span>
              <h2 class="featured-title">{{ ev.title }}</h2>
              <p class="featured-when num">{{ featuredWhen() }}</p>
            </div>
          </a>
        }
      </div>
    </section>

    @if (loading() || error() || upcoming().length > 0) {
      <section class="container grid-section" aria-labelledby="coming-up">
        <header class="section-head">
          <h2 id="coming-up">Coming up</h2>
          <a class="link-arrow" routerLink="/events">All events →</a>
        </header>

        @if (loading()) {
          <div class="cards" role="status" aria-label="Loading events">
            @for (i of [0, 1, 2, 3]; track i) {
              <div class="skeleton" style="aspect-ratio: 4/3;"></div>
            }
          </div>
        } @else if (error()) {
          <div class="banner banner-danger" role="alert">
            Events could not be loaded.
            <button class="btn btn-quiet btn-sm" type="button" (click)="load()">Try again</button>
          </div>
        } @else {
          <div class="cards">
            @for (event of upcoming(); track event.id) {
              <app-event-card [event]="event" />
            }
          </div>
        }
      </section>
    }

    @if (!loading() && !error() && events().length === 0) {
      <section class="container grid-section">
        <div class="empty">
          <p class="state-title">No upcoming events yet</p>
          <p class="meta">New events appear here as soon as they're published.</p>
        </div>
      </section>
    }

    <section class="ai-band" aria-labelledby="ai-heading">
      <div class="container band-inner">
        <div class="band-copy">
          <p class="eyebrow">EventFlow AI</p>
          <h2 id="ai-heading">Not sure what to see?</h2>
          <p class="meta">Ask in plain language. Answers come from the live catalogue and the booking policy, with the sources shown.</p>
        </div>
        <div class="band-actions">
          <ul class="chips">
            @for (s of suggestions; track s) {
              <li>
                <a class="chip" [routerLink]="['/assistant']" [queryParams]="{ q: s }">{{ s }}</a>
              </li>
            }
          </ul>
          <a class="btn btn-secondary" routerLink="/assistant">Open the assistant <span aria-hidden="true">→</span></a>
        </div>
      </div>
    </section>
  `,
  styles: `
    .hero {
      padding-block: var(--space-16) var(--space-12);
      background:
        radial-gradient(1100px 520px at 88% -12%, rgba(168, 196, 0, 0.1), transparent 62%),
        radial-gradient(760px 420px at -8% 14%, rgba(31, 95, 191, 0.06), transparent 58%);
    }
    .hero-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.02fr) minmax(0, 0.98fr);
      gap: var(--space-12);
      align-items: center;
    }
    .lede {
      font-size: 19px; line-height: 1.5; color: var(--ink-dim);
      max-width: 46ch; margin-bottom: var(--space-8);
    }
    .search-hero { max-width: 540px; margin-bottom: var(--space-5); }
    .search-hero .btn { min-height: 52px; padding-inline: var(--space-6); }
    .hero-actions { display: flex; align-items: center; gap: var(--space-5); flex-wrap: wrap; }
    .hero-note { margin: var(--space-5) 0 0; font-size: var(--fs-small); color: var(--ink-faint); max-width: 46ch; }
    .link-arrow { color: var(--ink-dim); text-decoration: none; font-size: var(--fs-secondary); font-weight: 550; }
    .link-arrow:hover { color: var(--signal-text); }
    /* Editorial highlighter: ink text over a lime marker swipe — brand accent
       without sacrificing the 4.5:1 contrast the display face needs. */
    .display-title em {
      font-style: italic;
      color: var(--ink);
      background-image: linear-gradient(var(--signal), var(--signal));
      background-repeat: no-repeat;
      background-size: 100% 0.26em;
      background-position: 0 78%;
      padding-inline: 0.05em;
    }

    /* featured event */
    .featured {
      position: relative; display: block; text-decoration: none; color: var(--ink);
      border-radius: var(--radius-xl); overflow: hidden;
      transition: transform var(--motion-base) var(--ease-out), box-shadow var(--motion-base) var(--ease-out);
    }
    .featured:hover { transform: translateY(-4px); box-shadow: var(--shadow-2); }
    .featured app-event-artwork { border-radius: 0; }
    .featured-overlay {
      position: absolute; inset: auto 0 0 0;
      padding: var(--space-8) var(--space-6) var(--space-6);
      background: linear-gradient(to top, rgba(8, 8, 10, 0.92) 12%, rgba(8, 8, 10, 0.55) 52%, transparent);
    }
    .tag {
      display: inline-block; margin-bottom: var(--space-3);
      font-family: var(--font-mono); font-size: 10.5px; font-weight: 600;
      letter-spacing: 0.16em; text-transform: uppercase;
      color: var(--signal-ink); background: var(--signal);
      padding: 4px var(--space-2); border-radius: var(--radius-sm);
    }
    .featured-title {
      font-size: clamp(24px, 2.6vw, 34px); margin: 0 0 var(--space-2);
      letter-spacing: -0.02em; line-height: 1.08; text-wrap: balance;
    }
    .featured-when { margin: 0; font-size: var(--fs-secondary); color: rgba(255,255,255,.78); }

    .grid-section { padding-bottom: var(--space-16); }
    .section-head { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: var(--space-6); }
    .section-head h2 { margin: 0; }
    .cards { display: grid; gap: var(--space-8) var(--space-6); grid-template-columns: repeat(4, minmax(0, 1fr)); }

    /* AI band */
    .ai-band {
      border-top: 1px solid var(--line);
      background: linear-gradient(180deg, rgba(168,196,0,.08), transparent 70%);
      padding-block: var(--space-16);
    }
    .band-inner {
      display: grid; grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
      gap: var(--space-10); align-items: center;
    }
    .band-copy h2 { font-size: clamp(26px, 3vw, 36px); margin-bottom: var(--space-3); }
    .band-copy p { max-width: 42ch; }
    .band-actions { display: flex; flex-direction: column; gap: var(--space-5); align-items: flex-start; }
    .chips { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: var(--space-2); }
    .chip {
      display: inline-block; padding: var(--space-2) var(--space-4);
      min-height: 38px; line-height: 22px;
      border: 1px solid var(--line-strong); border-radius: var(--radius-pill);
      background: var(--surface); color: var(--ink);
      font-size: var(--fs-secondary); text-decoration: none;
      transition: border-color var(--motion-fast) var(--ease-out), background var(--motion-fast) var(--ease-out), color var(--motion-fast) var(--ease-out);
    }
    .chip:hover { border-color: var(--signal-text); color: var(--signal-text); background: var(--signal-dim); text-decoration: none; }

    @media (max-width: 1100px) { .cards { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
    @media (max-width: 1023px) {
      .hero-grid, .band-inner { grid-template-columns: minmax(0, 1fr); gap: var(--space-10); }
      .hero { padding-block: var(--space-10) var(--space-10); }
      .featured { max-width: 620px; }
    }
    @media (max-width: 767px) {
      .cards { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-6) var(--space-4); }
      .ai-band { padding-block: var(--space-12); }
      .lede { font-size: 17px; }
    }
    @media (max-width: 420px) {
      .cards { grid-template-columns: minmax(0, 1fr); }
      .search-hero .btn { padding-inline: var(--space-4); }
      .search-hero input { font-size: 15px; padding-inline: var(--space-3); }
    }
    .empty { padding: var(--space-12) 0; }
    .state-title { font-family: var(--font-display); font-size: var(--fs-section); }
  `,
})
export class HomePage implements OnInit {
  private readonly eventsApi = inject(EventsApi);
  private readonly router = inject(Router);

  protected readonly suggestions = SUGGESTIONS;
  protected readonly events = signal<EventResponse[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly featured = computed(() => this.events()[0] ?? null);
  /** Everything after the featured event — keeps the "Coming up" row balanced. */
  protected readonly upcoming = computed(() => this.events().slice(1, 9));
  protected query = '';

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.eventsApi.list().subscribe({
      next: (list) => {
        const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
        this.events.set(sorted);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  protected go(): void {
    const q = this.query.trim();
    void this.router.navigate(['/events'], { queryParams: q ? { q } : {} });
  }

  protected countLabel(): string {
    const n = this.events().length;
    return n === 1 ? 'event' : 'events';
  }

  protected featuredWhen(): string {
    const ev = this.featured();
    return ev ? `${formatEventDayTime(ev.date)} · event local time` : '';
  }
}
