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
  bookingsApi: { create: ReturnType<typeof vi.fn>; list: ReturnType<typeof vi.fn> };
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
 * so `performBooking()` is the request handler under test.
 */
function setupSeatSelect(
  eventsApi: { get: () => Observable<unknown> },
  authOverrides: Partial<SharedFakes['auth']> = {},
): {
  fixture: ReturnType<typeof TestBed.createComponent<SeatSelectPage>>;
  cmp: SeatSelectPage;
  fakes: SharedFakes;
} {
  const fakes: SharedFakes = {
    seatsApi: { list: vi.fn(() => of([seat])), availability: vi.fn(() => of(availability)) },
    bookingsApi: { create: vi.fn(() => of(booking)), list: vi.fn(() => of([])) },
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
      { provide: Router, useValue: { navigate: vi.fn(() => Promise.resolve(true)) } },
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
  return { fixture, cmp, fakes };
}

describe('Booking request handling — SeatSelectPage.performBooking()', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('submits the atomic create call once with the selected seats', async () => {
    const { cmp, fakes } = setupSeatSelect({ get: () => of(event) });

    await cmp['performBooking']();

    expect(fakes.bookingsApi.create).toHaveBeenCalledTimes(1);
    expect(fakes.bookingsApi.create).toHaveBeenCalledWith({
      eventId: 'e-1',
      items: [{ seatId: 's-1', priceCents: 4500 }],
    });
    expect(cmp['submitting']()).toBe(false);
  });

  it('ignores further review confirmations while a submission is pending', () => {
    const { cmp, fakes } = setupSeatSelect({ get: () => of(event) });
    const pending = new Subject<Booking>();
    fakes.bookingsApi.create.mockReturnValue(pending);

    cmp['performBooking']();
    cmp['performBooking']();

    expect(fakes.bookingsApi.create).toHaveBeenCalledTimes(1);
    expect(cmp['submitting']()).toBe(true);
    pending.complete();
  });

  it('does not submit at all when the visitor is not a booking customer', async () => {
    const { cmp, fakes } = setupSeatSelect({ get: () => of(event) }, { isCustomer: vi.fn(() => false) });

    await cmp['performBooking']();

    expect(fakes.bookingsApi.create).not.toHaveBeenCalled();
  });

  it('opens the review step on openReview and books on confirmReview', async () => {
    const { cmp, fakes } = setupSeatSelect({ get: () => of(event) });

    cmp['openReview']();
    expect(cmp['reviewOpen']()).toBe(true);
    expect(fakes.bookingsApi.create).not.toHaveBeenCalled();

    cmp['confirmReview']();
    expect(cmp['reviewOpen']()).toBe(false);
    await Promise.resolve();
    expect(fakes.bookingsApi.create).toHaveBeenCalledTimes(1);
  });

  it('does not open the review step with no seats selected', () => {
    const { cmp, fakes } = setupSeatSelect({ get: () => of(event) });
    cmp['clearSelection']();

    cmp['openReview']();

    expect(cmp['reviewOpen']()).toBe(false);
    expect(fakes.bookingsApi.create).not.toHaveBeenCalled();
  });

  it('does not open the review step for a past event', () => {
    const pastEvent: EventResponse = { ...event, date: '2020-01-22T21:00:00' };
    const { cmp, fakes } = setupSeatSelect({ get: () => of(pastEvent) });

    cmp['openReview']();

    expect(cmp['isPastEvent']()).toBe(true);
    expect(cmp['reviewOpen']()).toBe(false);
    expect(fakes.bookingsApi.create).not.toHaveBeenCalled();
  });

  it('surfaces a conflict on 409 and refreshes the grid', async () => {
    const { cmp, fakes } = setupSeatSelect({ get: () => of(event) });
    fakes.bookingsApi.create.mockReturnValueOnce(throwError(() => ({ status: 409 })));

    await cmp['performBooking']();

    expect(cmp['submitting']()).toBe(false);
    expect(cmp['conflict']()).toContain('no longer available');
    expect(fakes.seatsApi.list).toHaveBeenCalledTimes(2); // initial load + refresh
  });

  it('surfaces a retryable message on other API errors', async () => {
    const { cmp, fakes } = setupSeatSelect({ get: () => of(event) });
    fakes.bookingsApi.create.mockReturnValueOnce(throwError(() => ({ status: 500 })));

    await cmp['performBooking']();

    expect(cmp['submitting']()).toBe(false);
    expect(cmp['conflict']()).toContain('try again');
  });

  it('redirects to login when the API rejects with 401', async () => {
    const { cmp, fakes } = setupSeatSelect({ get: () => of(event) });
    fakes.bookingsApi.create.mockReturnValueOnce(throwError(() => ({ status: 401 })));

    await cmp['performBooking']();

    expect(fakes.auth.login).toHaveBeenCalledWith('/events/e-1/seats');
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
