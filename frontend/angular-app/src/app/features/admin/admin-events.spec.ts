import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { EventsApi } from '../../core/api/events.api';
import { SeatsApi } from '../../core/api/seats.api';
import { AvailabilityResponse, EventResponse } from '../../core/models';
import { AdminEventsPage } from './admin-events';

const draft: EventResponse = {
  id: 'e-1',
  createdBy: 'a-1',
  title: 'Unpublished Gala',
  description: null,
  date: '2027-02-01T20:00:00',
  status: 'DRAFT',
  artworkUrl: null,
};

const published: EventResponse = { ...draft, id: 'e-2', title: 'Open Season', date: '2027-03-01T20:00:00', status: 'PUBLISHED' };

const availability: AvailabilityResponse = { eventId: 'e-2', total: 100, available: 80, held: 10, sold: 10 };

describe('AdminEventsPage — workspace list', () => {
  let eventsApi: { manage: ReturnType<typeof vi.fn> };
  let seatsApi: { availability: ReturnType<typeof vi.fn> };
  let fixture: ReturnType<typeof TestBed.createComponent<AdminEventsPage>>;

  function setup(): AdminEventsPage {
    eventsApi = { manage: vi.fn(() => of([draft, published])) };
    seatsApi = { availability: vi.fn((id: string) => of({ ...availability, eventId: id })) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: EventsApi, useValue: eventsApi },
        { provide: SeatsApi, useValue: seatsApi },
      ],
    });
    fixture = TestBed.createComponent(AdminEventsPage);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  afterEach(() => {
    fixture?.destroy();
  });

  it('loads every event (including drafts) through EventsApi.manage()', () => {
    const cmp = setup();

    expect(eventsApi.manage).toHaveBeenCalledTimes(1);
    // Rows are sorted newest event date first.
    expect(cmp['rows']().map((r) => r.event.id)).toEqual(['e-2', 'e-1']);
  });

  it('renders DRAFT and PUBLISHED badges per row', () => {
    setup();

    const badges = [...fixture.nativeElement.querySelectorAll('app-status-badge')];
    expect(badges.map((b) => b.textContent?.trim())).toEqual(['Published', 'Draft']);
  });

  it('exposes an Edit link to /admin/events/:id/edit only for drafts', () => {
    setup();

    const editLinks = [...fixture.nativeElement.querySelectorAll('a')].filter(
      (a: HTMLAnchorElement) => a.textContent?.trim() === 'Edit',
    );
    expect(editLinks).toHaveLength(1);
    expect(editLinks[0].getAttribute('href')).toBe('/admin/events/e-1/edit');
  });

  it('fetches availability per event and shows the counts', () => {
    setup();

    expect(seatsApi.availability).toHaveBeenCalledWith('e-2');
    expect(fixture.nativeElement.textContent).toContain('80/100 seats');
  });

  it('shows the error state and recovers on retry when manage() fails', () => {
    eventsApi = { manage: vi.fn(() => throwError(() => ({ status: 500 }))) };
    seatsApi = { availability: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: EventsApi, useValue: eventsApi },
        { provide: SeatsApi, useValue: seatsApi },
      ],
    });
    fixture = TestBed.createComponent(AdminEventsPage);
    fixture.detectChanges();
    const cmp = fixture.componentInstance;

    expect(cmp['error']()).toBe(true);
    expect(fixture.nativeElement.querySelector('app-state-block')?.textContent).toContain('could not be loaded');

    eventsApi.manage.mockReturnValue(of([draft, published]));
    seatsApi.availability.mockReturnValue(of({ ...availability, eventId: 'x' }));
    cmp['load']();
    fixture.detectChanges();

    expect(cmp['error']()).toBe(false);
    expect(cmp['rows']()).toHaveLength(2);
  });

  it('shows the empty state when manage() returns no events', () => {
    eventsApi = { manage: vi.fn(() => of([])) };
    seatsApi = { availability: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: EventsApi, useValue: eventsApi },
        { provide: SeatsApi, useValue: seatsApi },
      ],
    });
    fixture = TestBed.createComponent(AdminEventsPage);
    fixture.detectChanges();
    const cmp = fixture.componentInstance;

    expect(eventsApi.manage).toHaveBeenCalledTimes(1);
    expect(cmp['rows']()).toEqual([]);
    expect(cmp['loading']()).toBe(false);
  });
});

describe('AdminEventsPage — title filter', () => {
  // The list filter is client-side over rows(); seed the rows signal directly
  // — no HTTP, no routing. Regression: `filtered` is a computed() and a plain
  // (non-signal) `query` property left the filter permanently showing the
  // unfiltered list.
  function pageWith(rows: EventResponse[]): AdminEventsPage {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: EventsApi, useValue: { manage: vi.fn(() => of(rows)) } },
        { provide: SeatsApi, useValue: { availability: vi.fn(() => of({ eventId: 'x', total: 0, available: 0, held: 0, sold: 0 })) } },
      ],
    });
    const fixture = TestBed.createComponent(AdminEventsPage);
    fixture.detectChanges();
    const cmp = fixture.componentInstance;
    fixture.destroy();
    return cmp;
  }

  it('shows every event when the filter is empty', () => {
    const cmp = pageWith([draft, published]);
    expect(cmp['filtered']()).toHaveLength(2);
  });

  it('keeps only matching titles when a filter is typed', () => {
    const cmp = pageWith([draft, published]);
    cmp['query'].set('gala');
    expect(cmp['filtered']().map((r) => r.event.id)).toEqual(['e-1']);
  });

  it('keeps nothing when no title matches the filter', () => {
    const cmp = pageWith([draft, published]);
    cmp['query'].set('non-matching');
    expect(cmp['filtered']()).toHaveLength(0);
  });

  it('re-evaluates when the filter changes (reactive dependency, not a stale computed)', () => {
    const cmp = pageWith([draft, published]);
    cmp['query'].set('gala');
    expect(cmp['filtered']()).toHaveLength(1);
    cmp['query'].set('');
    expect(cmp['filtered']()).toHaveLength(2);
  });
});
