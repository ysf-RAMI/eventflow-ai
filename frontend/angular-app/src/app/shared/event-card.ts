import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EventResponse } from '../core/models';
import { formatEventDayTime, parseLocalDateTime } from '../core/format';
import { EventArtwork } from './event-artwork';

/**
 * Discovery card — artwork-dominant editorial tile. The whole card is one link;
 * the accessible name comes from real event data (title + date). The date is
 * stated once, under the title, so the artwork stays clean.
 */
@Component({
  selector: 'app-event-card',
  imports: [RouterLink, EventArtwork],
  template: `
    <a class="card" [routerLink]="['/events', event().id]">
      <div class="poster-wrap">
        <app-event-artwork
          [eventId]="event().id"
          [title]="event().title"
          [date]="event().date"
          [artworkUrl]="event().artworkUrl"
          [showDate]="false"
        />
        <span class="day-chip num" aria-hidden="true">
          <span class="day-num">{{ dayNum() }}</span>
          <span class="day-mon">{{ dayMon() }}</span>
        </span>
      </div>
      <div class="body">
        <h3 class="title">{{ event().title }}</h3>
        <p class="when num">{{ dateLabel() }}</p>
      </div>
    </a>
  `,
  styles: `
    .card {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      text-decoration: none;
      color: var(--ink);
      border-radius: var(--radius-lg);
    }
    .poster-wrap {
      position: relative;
      border-radius: var(--radius-lg);
      overflow: hidden;
      transition: transform var(--motion-base) var(--ease-out),
                  box-shadow var(--motion-base) var(--ease-out);
    }
    .card:hover .poster-wrap,
    .card:focus-visible .poster-wrap {
      transform: translateY(-4px);
      box-shadow: var(--shadow-2);
    }
    .card:hover app-event-artwork { transform: scale(1.035); }
    app-event-artwork { display: block; transition: transform var(--motion-slow) var(--ease-out); }

    .day-chip {
      position: absolute; top: var(--space-3); left: var(--space-3);
      display: flex; flex-direction: column; align-items: center;
      background: rgba(10, 9, 11, 0.74);
      backdrop-filter: blur(8px);
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: var(--radius-md);
      padding: 5px var(--space-2) 4px;
      line-height: 1;
      min-width: 42px;
    }
    .day-num { font-family: var(--font-display); font-size: 19px; font-weight: 600; letter-spacing: -0.02em; }
    .day-mon { font-family: var(--font-mono); font-size: 9px; letter-spacing: 0.12em; text-transform: uppercase; color: rgba(255,255,255,.72); margin-top: 3px; }

    .body { display: flex; flex-direction: column; gap: 3px; padding-inline: 2px; }
    .title {
      font-family: var(--font-display);
      font-size: var(--fs-card-title);
      font-weight: 500;
      line-height: 1.24;
      letter-spacing: -0.012em;
      margin: 0;
      text-wrap: balance;
      transition: color var(--motion-fast) var(--ease-out);
    }
    .card:hover .title { color: var(--signal-text); }
    .when { margin: 0; font-size: var(--fs-small); color: var(--ink-dim); letter-spacing: 0.01em; }
  `,
})
export class EventCard {
  readonly event = input.required<EventResponse>();

  protected readonly dateLabel = computed(() => formatEventDayTime(this.event().date));

  protected dayNum(): string {
    const d = parseLocalDateTime(this.event().date);
    return d ? String(d.getDate()).padStart(2, '0') : '—';
  }

  protected dayMon(): string {
    const d = parseLocalDateTime(this.event().date);
    if (!d) return '';
    return d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
  }
}
