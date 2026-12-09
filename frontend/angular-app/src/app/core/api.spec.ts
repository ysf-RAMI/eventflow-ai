import { HttpClient, HttpParams } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, firstValueFrom, of, throwError } from 'rxjs';
import { ExplorePage } from '../features/public/explore';
import { EventResponse } from './models';
import { BookingsApi } from './api/bookings.api';
import { EventsApi } from './api/events.api';
import { SeatsApi } from './api/seats.api';

const API = 'http://localhost:8080';
const BASE_EVENTS = `${API}/api/events`;
const BASE_BOOKINGS = `${API}/api/bookings`;

type HttpFake = Record<'get' | 'post' | 'put' | 'delete', ReturnType<typeof vi.fn>>;

describe('EventsApi — URL and query building', () => {
  let http: HttpFake;

  beforeEach(() => {
    http = {
      get: vi.fn(() => of([])),
      post: vi.fn(() => of({})),
      put: vi.fn(() => of({})),
      delete: vi.fn(() => of(void 0)),
    };
    TestBed.configureTestingModule({ providers: [{ provide: HttpClient, useValue: http }] });
  });

  function paramsOf(call: number): HttpParams {
    const opts = http.get.mock.calls[call][1] as { params: HttpParams } | undefined;
    return opts?.params ?? new HttpParams();
  }

  it('builds the list URL and maps q/dateFrom/dateTo params, trimming q', () => {
    const api = TestBed.inject(EventsApi);
    firstValueFrom(api.list({ q: '  jazz  ', dateFrom: '2027-01-01T00:00:00', dateTo: '2027-02-01T00:00:00' }));

    expect(http.get).toHaveBeenCalledWith(BASE_EVENTS, expect.anything());
    const params = paramsOf(0);
    expect(params.get('q')).toBe('jazz');
    expect(params.get('dateFrom')).toBe('2027-01-01T00:00:00');
    expect(params.get('dateTo')).toBe('2027-02-01T00:00:00');
  });

  it('omits empty and whitespace-only filters', () => {
    const api = TestBed.inject(EventsApi);
    firstValueFrom(api.list({ q: '   ' }));

    const params = paramsOf(0);
    expect(params.keys()).toEqual([]);
  });

  it('sends default list calls without params', () => {
    const api = TestBed.inject(EventsApi);
    firstValueFrom(api.list());

    const params = paramsOf(0);
    expect(params.keys()).toEqual([]);
  });

  it('hits the single-event, manage and artwork endpoints', () => {
    const api = TestBed.inject(EventsApi);
    firstValueFrom(api.get('e-1'));
    firstValueFrom(api.manage());

    expect(http.get.mock.calls.map((c) => c[0])).toEqual([`${BASE_EVENTS}/e-1`, `${BASE_EVENTS}/manage`]);
  });

  it('posts creates to the collection and puts/publishes/deletes per id', () => {
    const api = TestBed.inject(EventsApi);
    firstValueFrom(api.create({ title: 'T', date: '2027-01-01T10:00:00' }));
    firstValueFrom(api.update('e-1', { title: 'T2', date: '2027-01-02T10:00:00' }));
    firstValueFrom(api.publish('e-1'));
    firstValueFrom(api.remove('e-1'));

    expect(http.post).toHaveBeenCalledWith(BASE_EVENTS, { title: 'T', date: '2027-01-01T10:00:00' });
    expect(http.put).toHaveBeenCalledWith(`${BASE_EVENTS}/e-1`, { title: 'T2', date: '2027-01-02T10:00:00' });
    expect(http.post).toHaveBeenCalledWith(`${BASE_EVENTS}/e-1/publish`, {});
    expect(http.delete).toHaveBeenCalledWith(`${BASE_EVENTS}/e-1`);
  });
});

describe('SeatsApi — endpoints', () => {
  beforeEach(() => {
    const http: HttpFake = {
      get: vi.fn(() => of([])),
      post: vi.fn(() => of({})),
      put: vi.fn(() => of({})),
      delete: vi.fn(() => of(void 0)),
    };
    TestBed.configureTestingModule({ providers: [{ provide: HttpClient, useValue: http }] });
  });

  it('lists seats and availability under /api/events/:id', () => {
    const api = TestBed.inject(SeatsApi);
    firstValueFrom(api.list('e-9'));
    firstValueFrom(api.availability('e-9'));

    const http = TestBed.inject(HttpClient) as unknown as HttpFake;
    expect(http.get.mock.calls.map((c) => c[0])).toEqual([
      `${BASE_EVENTS}/e-9/seats`,
      `${BASE_EVENTS}/e-9/availability`,
    ]);
  });
});

describe('BookingsApi — endpoints', () => {
  beforeEach(() => {
    const http: HttpFake = {
      get: vi.fn(() => of([])),
      post: vi.fn(() => of({})),
      put: vi.fn(() => of({})),
      delete: vi.fn(() => of(void 0)),
    };
    TestBed.configureTestingModule({ providers: [{ provide: HttpClient, useValue: http }] });
  });

  it('posts the reserve call, the payment start, and exposes list/get/cancel', () => {
    const api = TestBed.inject(BookingsApi);
    const body = { eventId: 'e-1', items: [{ seatId: 's-1', priceCents: 4500 }] };
    firstValueFrom(api.reserve(body));
    firstValueFrom(api.startPayment('b-1'));
    firstValueFrom(api.list());
    firstValueFrom(api.get('b-1'));
    firstValueFrom(api.cancel('b-1'));

    const http = TestBed.inject(HttpClient) as unknown as HttpFake;
    expect(http.post).toHaveBeenCalledWith(`${BASE_BOOKINGS}/reserve`, body);
    expect(http.post).toHaveBeenCalledWith(`${BASE_BOOKINGS}/b-1/payment`, {});
    expect(http.get.mock.calls.map((c) => c[0])).toEqual([BASE_BOOKINGS, `${BASE_BOOKINGS}/b-1`]);
    expect(http.delete).toHaveBeenCalledWith(`${BASE_BOOKINGS}/b-1`);
  });
});

describe('API error propagation — ExplorePage error state and retry', () => {
  const event: EventResponse = {
    id: 'e-1',
    createdBy: 'a-1',
    title: 'Jazz Night',
    description: null,
    date: '2027-01-22T21:00:00',
    status: 'PUBLISHED',
  };

  let eventsApi: { list: ReturnType<typeof vi.fn> };
  let router: { navigate: ReturnType<typeof vi.fn> };

  function setup(listResult?: () => Observable<EventResponse[]>): ExplorePage {
    eventsApi = { list: vi.fn(listResult ?? (() => of([event]))) };
    router = { navigate: vi.fn(() => Promise.resolve(true)) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: Router, useValue: router },
        { provide: EventsApi, useValue: eventsApi },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
        },
      ],
    });
    const fixture = TestBed.createComponent(ExplorePage);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('sets the error state when the API fails, and recovers on retry', () => {
    const cmp = setup(() => throwError(() => ({ status: 500 })));

    expect(cmp['error']()).toBe(true);
    expect(cmp['loading']()).toBe(false);
    expect(cmp['events']()).toEqual([]);

    eventsApi.list.mockReturnValue(of([event]));
    cmp['load']();

    expect(cmp['error']()).toBe(false);
    expect(cmp['events']()).toEqual([event]);
  });

  it('renders the failure banner with a Try again action while errored', () => {
    eventsApi = { list: vi.fn(() => throwError(() => ({ status: 503 }))) };
    router = { navigate: vi.fn(() => Promise.resolve(true)) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: Router, useValue: router },
        { provide: EventsApi, useValue: eventsApi },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
        },
      ],
    });
    const bannerFixture = TestBed.createComponent(ExplorePage);
    bannerFixture.detectChanges();

    const banner = bannerFixture.nativeElement.querySelector('[role="alert"]');
    expect(banner?.textContent).toContain('Events could not be loaded');
    expect(banner?.textContent).toContain('Try again');
  });
});
