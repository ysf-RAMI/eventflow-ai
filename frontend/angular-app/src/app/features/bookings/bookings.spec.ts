import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { BookingsApi } from '../../core/api/bookings.api';
import { EventsApi } from '../../core/api/events.api';
import { SeatsApi } from '../../core/api/seats.api';
import { AvailabilityResponse, Booking, EventResponse, SeatResponse } from '../../core/models';
import { SeatSelectPage } from '../public/seat-select';
import { BookingsPage } from './bookings';

const event: EventResponse = {
  id: 'e-1',
  createdBy: 'a-1',
  title: 'Jazz Quartet Night',
  description: null,
  date: '2027-01-22T21:00:00',
  status: 'PUBLISHED',
  artworkUrl: null,
};

const availability: AvailabilityResponse = { eventId: 'e-1', total: 2, available: 2, held: 0, sold: 0 };

const seat: SeatResponse = { id: 's-1', eventId: 'e-1', label: 'A1', section: 'Stalls', priceCents: 4500, status: 'AVAILABLE' };

const booking: Booking = {
  id: 'b-12345678',
  customerId: 'c-1',
  eventId: 'e-1',
  inventoryHoldId: null,
  status: 'CONFIRMED',
  totalCents: 4500,
  holdExpiresAt: null,
  createdAt: '2027-01-01T10:00:00',
};

interface SharedFakes {
  seatsApi: { list: ReturnType<typeof vi.fn>; availability: ReturnType<typeof vi.fn> };
  bookingsApi: { reserve: ReturnType<typeof vi.fn>; list: ReturnType<typeof vi.fn>; startPayment: ReturnType<typeof vi.fn>; get: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn> };
  auth: {
    authenticated: ReturnType<typeof vi.fn>;
    isCustomer: ReturnType<typeof vi.fn>;
    isAdmin: ReturnType<typeof vi.fn>;
    initialized: ReturnType<typeof vi.fn>;
    login: ReturnType<typeof vi.fn>;
  };
}

/** jsdom lacks matchMedia; SeatGrid reads it at construction time. */
function stubMatchMedia(): void {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn(() => ({ matches: false, media: '', addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  });
}

/**
 * Boots SeatSelectPage (the page that submits the booking) and pre-selects one seat,
 * so the checkout flow is the handler under test.
 */
function setupSeatSelect(
  eventsApi: { get: () => Observable<unknown> },
  authOverrides: Partial<SharedFakes['auth']> = {},
  bookingsApiOverride?: SharedFakes['bookingsApi'],
): {
  fixture: ReturnType<typeof TestBed.createComponent<SeatSelectPage>>;
  cmp: SeatSelectPage;
  fakes: SharedFakes;
  router: { navigate: ReturnType<typeof vi.fn> };
} {
  const routerMock = { navigate: vi.fn(() => Promise.resolve(true)) };
  const fakes: SharedFakes = {
    seatsApi: { list: vi.fn(() => of([seat])), availability: vi.fn(() => of(availability)) },
    bookingsApi: bookingsApiOverride ?? {
      reserve: vi.fn(() => of(booking)),
      list: vi.fn(() => of([])),
      startPayment: vi.fn(() => of(booking)),
      get: vi.fn(() => of(booking)),
      cancel: vi.fn(() => of(undefined)),
    },
    auth: {
      authenticated: vi.fn(() => true),
      isCustomer: vi.fn(() => true),
      isAdmin: vi.fn(() => false),
      initialized: vi.fn(() => true),
      login: vi.fn(),
      ...authOverrides,
    },
  };
  stubMatchMedia();
  TestBed.configureTestingModule({
    providers: [
      { provide: Router, useValue: routerMock },
      { provide: EventsApi, useValue: eventsApi },
      { provide: SeatsApi, useValue: fakes.seatsApi },
      { provide: BookingsApi, useValue: fakes.bookingsApi },
      { provide: AuthService, useValue: fakes.auth },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { paramMap: convertToParamMap({ eventId: 'e-1' }) } },
      },
    ],
  });
  const fixture = TestBed.createComponent(SeatSelectPage);
  fixture.detectChanges();
  const cmp = fixture.componentInstance;
  cmp['onToggle'](seat);
  return { fixture, cmp, fakes, router: routerMock };
}

describe('Two-step checkout — SeatSelectPage', () => {
  const holdExpiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const heldBooking: Booking = {
    ...booking,
    status: 'HELD',
    inventoryHoldId: 'h-1',
    holdExpiresAt,
    seats: [{ seatId: 's-1', label: 'A1', priceCents: 4500 }],
  };

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('openCheckout reserves once and opens the modal with the HELD booking', () => {
    const { cmp, fakes } = setupSeatSelect({ get: () => of(event) }, {}, {
      reserve: vi.fn(() => of(heldBooking)),
      list: vi.fn(() => of([])),
      startPayment: vi.fn(),
      get: vi.fn(),
      cancel: vi.fn(),
    });

    cmp['openCheckout']();

    expect(fakes.bookingsApi.reserve).toHaveBeenCalledTimes(1);
    expect(fakes.bookingsApi.reserve).toHaveBeenCalledWith({
      eventId: 'e-1',
      items: [{ seatId: 's-1', priceCents: 4500 }],
    });
    expect(cmp['checkout']()?.status).toBe('HELD');
    expect(cmp['checkoutPhase']()).toBe('held');
  });

  it('does not reserve for a visitor who is not a booking customer', () => {
    const api = { reserve: vi.fn(), list: vi.fn(() => of([])), startPayment: vi.fn(), get: vi.fn(), cancel: vi.fn() };
    const { cmp } = setupSeatSelect({ get: () => of(event) }, { isCustomer: vi.fn(() => false) }, api);

    cmp['openCheckout']();

    expect(api.reserve).not.toHaveBeenCalled();
  });

  it('does not reserve an event that has ended', () => {
    const pastEvent: EventResponse = { ...event, date: '2020-01-22T21:00:00' };
    const api = { reserve: vi.fn(), list: vi.fn(() => of([])), startPayment: vi.fn(), get: vi.fn(), cancel: vi.fn() };
    const { cmp } = setupSeatSelect({ get: () => of(pastEvent) }, {}, api);

    cmp['openCheckout']();

    expect(api.reserve).not.toHaveBeenCalled();
  });

  it('surfaces a conflict and refreshes the grid when the reserve is rejected with 409', () => {
    const api = {
      reserve: vi.fn(() => throwError(() => ({ status: 409 }))),
      list: vi.fn(() => of([])), startPayment: vi.fn(), get: vi.fn(), cancel: vi.fn(),
    };
    const { cmp, fakes } = setupSeatSelect({ get: () => of(event) }, {}, api);

    cmp['openCheckout']();

    expect(cmp['conflict']()).toContain('no longer available');
    expect(fakes.seatsApi.list).toHaveBeenCalledTimes(2); // initial load + refresh
  });

  it('confirmPayment starts the payment and navigates once the booking confirms', () => {
    vi.useFakeTimers();
    const confirmed: Booking = { ...heldBooking, status: 'CONFIRMED' };
    const api = {
      reserve: vi.fn(() => of(heldBooking)),
      list: vi.fn(() => of([])),
      startPayment: vi.fn(() => of(heldBooking)),
      get: vi.fn(() => of(confirmed)),
      cancel: vi.fn(),
    };
    const { cmp, router } = setupSeatSelect({ get: () => of(event) }, {}, api);

    cmp['openCheckout']();
    cmp['confirmPayment']();
    expect(cmp['checkoutPhase']()).toBe('paying');
    vi.advanceTimersByTime(2000); // first poll

    expect(api.startPayment).toHaveBeenCalledWith('b-12345678');
    expect(api.get).toHaveBeenCalledWith('b-12345678');
    expect(router.navigate).toHaveBeenCalledWith(['/bookings', 'b-12345678']);
  });

  it('an expired hold at payment start lands in the expired phase', () => {
    const api = {
      reserve: vi.fn(() => of(heldBooking)),
      list: vi.fn(() => of([])),
      startPayment: vi.fn(() => throwError(() => ({ status: 409, error: 'Your seat hold has expired' }))),
      get: vi.fn(),
      cancel: vi.fn(),
    };
    const { cmp } = setupSeatSelect({ get: () => of(event) }, {}, api);

    cmp['openCheckout']();
    cmp['confirmPayment']();

    expect(cmp['checkoutPhase']()).toBe('expired');
  });

  it('cancelCheckout releases the hold and closes the modal', () => {
    const api = {
      reserve: vi.fn(() => of(heldBooking)),
      list: vi.fn(() => of([])),
      startPayment: vi.fn(),
      get: vi.fn(),
      cancel: vi.fn(() => of(undefined)),
    };
    const { cmp, fakes } = setupSeatSelect({ get: () => of(event) }, {}, api);

    cmp['openCheckout']();
    cmp['cancelCheckout']();

    expect(api.cancel).toHaveBeenCalledWith('b-12345678');
    expect(cmp['checkout']()).toBeNull();
    expect(fakes.seatsApi.list).toHaveBeenCalledTimes(2); // initial load + refresh
  });
});

describe('BookingsPage — wallet loading and error retry', () => {
  let bookingsApi: { list: ReturnType<typeof vi.fn> };
  let eventsApi: { list: ReturnType<typeof vi.fn> };
  let fixture: ReturnType<typeof TestBed.createComponent<BookingsPage>>;

  function setup(listResult: () => Observable<Booking[]> = () => of([booking])): BookingsPage {
    bookingsApi = { list: vi.fn(listResult) };
    eventsApi = { list: vi.fn(() => of([event])) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: BookingsApi, useValue: bookingsApi },
        { provide: EventsApi, useValue: eventsApi },
      ],
    });
    fixture = TestBed.createComponent(BookingsPage);
    fixture.detectChanges();
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  afterEach(() => {
    fixture?.destroy();
  });

  it('sets the error state when bookings fail to load, and the retry action recovers', () => {
    const cmp = setup(() => throwError(() => ({ status: 500 })));

    expect(cmp['error']()).toBe(true);
    expect(cmp['loading']()).toBe(false);

    bookingsApi.list.mockReturnValue(of([booking]));
    cmp['load']();
    fixture.detectChanges();

    expect(cmp['error']()).toBe(false);
    expect(cmp['bookings']()).toEqual([booking]);
    const badge = fixture.nativeElement.querySelector('app-status-badge');
    expect(badge?.textContent?.trim()).toBe('Confirmed');
  });

  it('renders the error state block with a retry action while errored', () => {
    setup(() => throwError(() => ({ status: 503 })));

    const block = fixture.nativeElement.querySelector('app-state-block');
    expect(block?.textContent).toContain('Bookings could not be loaded');
  });
});
