import { Component, computed, input, signal } from '@angular/core';
import { APP_CONFIG } from '../core/config';
import { formatEventDateBadge, parseLocalDateTime } from '../core/format';

/**
 * Event artwork.
 *
 * Approach B from the F08 brief: original, locally hosted editorial artwork
 * (risograph-style illustrations, no photography, no invented venue or artist)
 * selected deterministically from the event title's theme keywords. When no
 * theme matches — or the image fails to load — we fall back to a typographic
 * poster built from the real title and date, so no event ever shows a
 * placeholder gradient or a broken image.
 *
 * Artwork is decorative: it never claims to depict the real event.
 */

interface ArtworkTheme {
  key: string;
  match: RegExp;
  /** 1280px-wide WebP, ~130–220 kB. */
  src: string;
  /** Object-position tune-up for the 4:3 / 16:9 / 1:1 crops. */
  focus: string;
  /** Two tones used by the typographic fallback for this theme. */
  fallback: { deep: string; mid: string; ink: string };
}

const THEMES: ArtworkTheme[] = [
  {
    key: 'film',
    match: /film|cinema|movie|screen|noir|documentary|screening/i,
    src: 'artwork/film.webp',
    focus: '50% 45%',
    fallback: { deep: '#08131a', mid: '#0e3340', ink: '#bfe9f2' },
  },
  {
    key: 'jazz',
    match: /jazz|quartet|brass|soul|blues|orchestra|classical|symphony|piano|trio|band/i,
    src: 'artwork/jazz.webp',
    focus: '50% 50%',
    fallback: { deep: '#1a100c', mid: '#4a2113', ink: '#ffd9a8' },
  },
  {
    key: 'electronic',
    match: /neon|harbour|harbor|electronic|techno|house|dj|club|rave|dance|warehouse/i,
    src: 'artwork/electronic.webp',
    focus: '50% 55%',
    fallback: { deep: '#08141a', mid: '#0d3a3f', ink: '#a9f4ec' },
  },
  {
    key: 'design',
    match: /design|summit|systems|conference|ux|ui|product|brand|workshop/i,
    src: 'artwork/design.webp',
    focus: '50% 50%',
    fallback: { deep: '#12140a', mid: '#2f3610', ink: '#e8ffb0' },
  },
  {
    key: 'tech',
    match: /tech|qa|test|code|dev|software|engineer|ai|data|startup|hack|showcase/i,
    src: 'artwork/tech.webp',
    focus: '50% 50%',
    fallback: { deep: '#0b1016', mid: '#14243d', ink: '#c6dcff' },
  },
];

const FALLBACK_TONES = { deep: '#141317', mid: '#2a2730', ink: '#f2efe7' };

function pickTheme(title: string): ArtworkTheme | null {
  for (const theme of THEMES) if (theme.match.test(title)) return theme;
  return null;
}

@Component({
  selector: 'app-event-artwork',
  template: `
    <div
      class="poster"
      [class.hero]="variant() === 'hero'"
      [class.thumb]="variant() === 'thumb'"
      [class.poster-ratio]="variant() === 'poster'"
      [style.background]="tones().deep"
      role="img"
      [attr.aria-label]="ariaLabel()"
    >
      @if (imgSrc(); as src) {
        <img
          [src]="src"
          [alt]="''"
          [style.object-position]="hasStored() ? '50% 50%' : theme()!.focus"
          [attr.loading]="variant() === 'hero' ? 'eager' : 'lazy'"
          [attr.fetchpriority]="variant() === 'hero' ? 'high' : 'auto'"
          decoding="async"
          (error)="onImgError()"
        />
      } @else {
        <div class="fallback" [style.background]="fallbackGradient()">
          <span class="bloom bloom-a" [style.background]="bloomA()" aria-hidden="true"></span>
          <span class="bloom bloom-b" [style.background]="bloomB()" aria-hidden="true"></span>
          <svg class="arcs" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <circle cx="300" cy="90" r="120" fill="none" [attr.stroke]="tones().ink" stroke-width="1" opacity="0.18"/>
            <circle cx="300" cy="90" r="86" fill="none" [attr.stroke]="tones().ink" stroke-width="1" opacity="0.12"/>
            <path d="M-20 250 Q 120 170 420 230" fill="none" [attr.stroke]="tones().ink" stroke-width="1" opacity="0.14"/>
          </svg>
          @if (showTitle()) {
            <span class="fb-title" [style.color]="tones().ink">{{ shortTitle() }}</span>
          }
          @if (showDate()) {
            <span class="fb-date num" [style.color]="tones().ink">{{ dateLabel() }}</span>
          }
        </div>
      }
      <span class="grain" aria-hidden="true"></span>
      @if (showDate()) {
        <span class="stamp num">{{ dateLabel() }}</span>
      }
    </div>
  `,
  styles: `
    .poster {
      position: relative;
      aspect-ratio: 4 / 3;
      border-radius: var(--radius-lg);
      overflow: hidden;
      display: block;
      background: var(--surface-2);
      isolation: isolate;
      container-type: inline-size;
    }
    .poster.hero { aspect-ratio: 16 / 9; border-radius: var(--radius-xl); }
    .poster.poster-ratio { aspect-ratio: var(--art-ratio, 4 / 5); }
    .poster.thumb { aspect-ratio: 1 / 1; border-radius: var(--radius-md); }

    img {
      position: absolute; inset: 0;
      width: 100%; height: 100%;
      object-fit: cover;
      display: block;
    }

    .grain {
      position: absolute; inset: 0;
      pointer-events: none;
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E");
      opacity: 0.05;
      mix-blend-mode: overlay;
    }

    .stamp {
      position: absolute;
      left: var(--space-4); bottom: var(--space-4);
      font-family: var(--font-mono);
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: rgba(255, 255, 255, 0.92);
      background: rgba(8, 8, 10, 0.58);
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: var(--radius-sm);
      padding: 4px var(--space-2);
      backdrop-filter: blur(8px);
    }
    .poster.thumb .stamp { display: none; }

    .fallback {
      position: absolute; inset: 0;
      display: flex; flex-direction: column; justify-content: flex-end;
      gap: var(--space-2);
      padding: var(--space-5);
      overflow: hidden;
    }
    .bloom { position: absolute; border-radius: 50%; filter: blur(28px); pointer-events: none; }
    .bloom-a { width: 70%; padding-bottom: 70%; top: -18%; right: -12%; }
    .bloom-b { width: 52%; padding-bottom: 52%; bottom: -20%; left: -10%; opacity: 0.7; }
    .arcs { position: absolute; inset: 0; width: 100%; height: 100%; }
    .fb-title {
      position: relative;
      font-family: var(--font-display);
      font-size: clamp(18px, 9cqw, 40px);
      line-height: 1.05;
      letter-spacing: -0.02em;
      max-width: 14ch;
      text-wrap: balance;
    }
    .fb-date {
      position: relative;
      font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; opacity: 0.8;
    }
    .poster.thumb .fb-title { font-size: 13px; }
    .poster.thumb .fb-date { display: none; }
  `,
})
export class EventArtwork {
  readonly eventId = input.required<string>();
  readonly title = input('');
  readonly date = input.required<string>();
  readonly variant = input<'card' | 'hero' | 'thumb' | 'poster'>('card');
  readonly showDate = input(true);
  /** Off wherever the event title is already printed next to the artwork. */
  readonly showTitle = input(false);
  /** Per-event uploaded artwork (relative API path or absolute URL) — wins over theme art. */
  readonly artworkUrl = input<string | null | undefined>(null);

  protected readonly storedFailed = signal(false);
  protected readonly themeFailed = signal(false);
  protected readonly theme = computed(() => pickTheme(this.title() || ''));
  protected readonly tones = computed(() => this.theme()?.fallback ?? FALLBACK_TONES);

  protected readonly hasStored = computed(() => !!this.artworkUrl() && !this.storedFailed());

  protected readonly imgSrc = computed(() => {
    if (this.hasStored()) {
      const url = this.artworkUrl()!;
      // Whitelist URL schemes — anything else (javascript:, file:, etc.)
      // falls back to the typographic poster rather than risk XSS.
      if (/^(javascript|vbscript|file|data\s*:\s*text\/html)/i.test(url)) return null;
      return /^(https?|blob|data):/.test(url) ? url : `${APP_CONFIG.apiBaseUrl}${url}`;
    }
    const t = this.theme();
    return t && !this.themeFailed() ? t.src : null;
  });

  protected onImgError(): void {
    if (this.hasStored()) this.storedFailed.set(true);
    else this.themeFailed.set(true);
  }

  protected shortTitle(): string {
    const t = (this.title() || 'Event').trim();
    return t.length > 46 ? `${t.slice(0, 45).trimEnd()}…` : t;
  }

  protected dateLabel(): string {
    return formatEventDateBadge(this.date()).toUpperCase();
  }

  protected fallbackGradient(): string {
    const t = this.tones();
    return `linear-gradient(150deg, ${t.mid} 0%, ${t.deep} 62%), ${t.deep}`;
  }

  protected bloomA(): string {
    return `radial-gradient(circle, ${this.tones().ink}33 0%, transparent 70%)`;
  }

  protected bloomB(): string {
    return `radial-gradient(circle, ${this.tones().mid} 0%, transparent 70%)`;
  }

  protected ariaLabel(): string {
    const d = parseLocalDateTime(this.date());
    const when = d ? `, ${formatEventDateBadge(this.date())}` : '';
    return `${this.title() || 'Event'} artwork${when}`;
  }
}
