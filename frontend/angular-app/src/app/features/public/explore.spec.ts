import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { EventsApi } from '../../core/api/events.api';
import { EventResponse } from '../../core/models';
import { ExplorePage } from './explore';

const jazzNight: EventResponse = {
  id: 'e-1',
  createdBy: 'a-1',
  title: 'Jazz Quartet Night',
  description: null,
  date: '2027-01-22T21:00:00',
  status: 'PUBLISHED',
  artworkUrl: null,
};

const techno: EventResponse = { ...jazzNight, id: 'e-2', title: 'Harbour Techno', date: '2027-01-22T23:00:00' };

describe('ExplorePage — search', () => {
  let eventsApi: { list: ReturnType<typeof vi.fn> };
  let router: { navigate: ReturnType<typeof vi.fn> };
  let fixture: ReturnType<typeof TestBed.createComponent<ExplorePage>>;

  function setup(queryParams: Record<string, string> = {}): ExplorePage {
    eventsApi = { list: vi.fn(() => of([jazzNight, techno])) };
    router = { navigate: vi.fn(() => Promise.resolve(true)) };
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: router },
        { provide: EventsApi, useValue: eventsApi },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } },
        },
      ],
    });
    fixture = TestBed.createComponent(ExplorePage);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
  });

  it('loads the catalogue on init without any filters', () => {
    const cmp = setup();

    expect(eventsApi.list).toHaveBeenCalledWith({ q: undefined, dateFrom: undefined, dateTo: undefined });
    expect(cmp['events']()).toHaveLength(2);
  });

  it('picks up the q query param on init', () => {
    const cmp = setup({ q: 'jazz' });

    expect(eventsApi.list).toHaveBeenCalledWith({ q: 'jazz', dateFrom: undefined, dateTo: undefined });
    expect(cmp['q']).toBe('jazz');
  });

  it('debounces typing and calls list() with the q param once', () => {
    vi.useFakeTimers();
    const cmp = setup();

    cmp['onQueryChange']('jazz');
    expect(eventsApi.list).toHaveBeenCalledTimes(1); // initial load only — debounce pending

    vi.advanceTimersByTime(300);

    expect(eventsApi.list).toHaveBeenCalledTimes(2);
    expect(eventsApi.list).toHaveBeenLastCalledWith({ q: 'jazz', dateFrom: undefined, dateTo: undefined });
    expect(cmp['q']).toBe('jazz');
  });

  it('renders the results as date-grouped rows', () => {
    setup();

    const titles = [...fixture.nativeElement.querySelectorAll('.row-title')].map((t) => t.textContent?.trim());
    expect(titles).toEqual(['Jazz Quartet Night', 'Harbour Techno']);
  });

  it('shows the empty state when there are no results', () => {
    eventsApi = { list: vi.fn(() => of([])) };
    router = { navigate: vi.fn(() => Promise.resolve(true)) };
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: router },
        { provide: EventsApi, useValue: eventsApi },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      ],
    });
    fixture = TestBed.createComponent(ExplorePage);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.state-title')?.textContent?.trim()).toBe('No upcoming events');
  });

  it('shows the no-match state when a search returns nothing', () => {
    vi.useFakeTimers();
    const cmp = setup();

    eventsApi.list.mockReturnValue(of([]));
    cmp['onQueryChange']('jazz');
    vi.advanceTimersByTime(300);
    fixture.detectChanges();

    expect(cmp['q']).toBe('jazz');
    expect(fixture.nativeElement.querySelector('.state-title')?.textContent?.trim()).toBe('No events match');
  });

  it('sets the error state when the search API fails', () => {
    eventsApi = { list: vi.fn(() => throwError(() => ({ status: 500 }))) };
    router = { navigate: vi.fn(() => Promise.resolve(true)) };
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: router },
        { provide: EventsApi, useValue: eventsApi },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      ],
    });
    fixture = TestBed.createComponent(ExplorePage);
    fixture.detectChanges();

    const banner = fixture.nativeElement.querySelector('[role="alert"]');
    expect(banner?.textContent).toContain('Events could not be loaded');
  });
});
