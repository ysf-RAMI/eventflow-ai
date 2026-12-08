import { TestBed } from '@angular/core/testing';
import { APP_CONFIG } from '../core/config';
import { EventArtwork } from './event-artwork';

const DATE = '2027-01-22T21:00:00';

describe('EventArtwork — generative fallback', () => {
  function make(inputs: { title?: string; artworkUrl?: string | null; variant?: 'card' | 'hero' | 'thumb'; showTitle?: boolean }) {
    const fixture = TestBed.createComponent(EventArtwork);
    const ref = fixture.componentRef;
    ref.setInput('eventId', 'e-1');
    ref.setInput('date', DATE);
    ref.setInput('title', inputs.title ?? 'Gala Night');
    ref.setInput('artworkUrl', inputs.artworkUrl ?? null);
    if (inputs.variant) ref.setInput('variant', inputs.variant);
    if (inputs.showTitle !== undefined) ref.setInput('showTitle', inputs.showTitle);
    fixture.detectChanges();
    return fixture;
  }

  it('renders the typographic poster (no <img>) when there is no artwork and no theme match', () => {
    const fixture = make({ title: 'Gala Night', showTitle: true });

    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    const fallback = fixture.nativeElement.querySelector('.fallback');
    expect(fallback).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.fb-title')?.textContent?.trim()).toBe('Gala Night');
  });

  it('builds the fallback from the real title and date, with tone gradients', () => {
    const fixture = make({ title: 'Gala Night' });

    const poster = fixture.nativeElement.querySelector('.poster') as HTMLElement;
    expect(poster.getAttribute('aria-label')).toBe('Gala Night artwork, Fri 22 Jan 2027');
    const gradient = (fixture.nativeElement.querySelector('.fallback') as HTMLElement).getAttribute('style');
    // jsdom serialises the colours as rgb(), so check structure and tones loosely.
    expect(gradient).toContain('linear-gradient(150deg, rgb(42, 39, 48) 0%, rgb(20, 19, 23) 62%)');
  });

  it('uses theme tones and falls back to the theme image when a theme keyword matches', () => {
    const fixture = make({ title: 'Jazz Quartet Night' });

    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(img).not.toBeNull();
    expect(img.getAttribute('src')).toBe('artwork/jazz.webp');
  });

  it('drops unsafe artwork URLs and renders the poster instead', () => {
    const fixture = make({ title: 'Gala Night', artworkUrl: 'javascript:alert(1)', showTitle: true });

    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(fixture.nativeElement.querySelector('.fb-title')?.textContent?.trim()).toBe('Gala Night');
  });
});

describe('EventArtwork — uploaded artwork', () => {
  function make(artworkUrl: string, variant?: 'card' | 'hero' | 'thumb') {
    const fixture = TestBed.createComponent(EventArtwork);
    const ref = fixture.componentRef;
    ref.setInput('eventId', 'e-1');
    ref.setInput('date', DATE);
    ref.setInput('title', 'Gala Night');
    ref.setInput('artworkUrl', artworkUrl);
    if (variant) ref.setInput('variant', variant);
    fixture.detectChanges();
    return fixture;
  }

  it('renders an <img> for a relative artwork URL, resolved against the API base, with lazy loading', () => {
    const fixture = make('/api/events/e-1/artwork?v=1');

    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(img).not.toBeNull();
    expect(img.getAttribute('src')).toBe(`${APP_CONFIG.apiBaseUrl}/api/events/e-1/artwork?v=1`);
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(fixture.nativeElement.querySelector('.fallback')).toBeNull();
  });

  it('keeps absolute http(s) artwork URLs as-is', () => {
    const fixture = make('https://cdn.example.com/poster.webp');

    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('https://cdn.example.com/poster.webp');
  });

  it('loads hero variants eagerly with high fetch priority', () => {
    const fixture = make('/api/events/e-1/artwork', 'hero');

    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('loading')).toBe('eager');
    expect(img.getAttribute('fetchpriority')).toBe('high');
  });

  it('falls back to the poster when the stored image fails to load', () => {
    const fixture = make('/api/events/e-1/artwork', 'thumb');
    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(img).not.toBeNull();

    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(fixture.nativeElement.querySelector('.fallback')).not.toBeNull();
  });
});
