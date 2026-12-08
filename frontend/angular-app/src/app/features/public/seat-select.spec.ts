import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { BookingsApi } from '../../core/api/bookings.api';
import { EventsApi } from '../../core/api/events.api';
import { SeatsApi } from '../../core/api/seats.api';
import { AvailabilityResponse, Booking, EventResponse, SeatResponse } from '../../core/models';
import { SeatSelectPage } from './seat-select';

const event: EventResponse = {
  id: 'e-1',
  createdBy: 'a-1',
  title: 'Jazz Quartet Night',
  description: null,
  date: '2027-01-22T21:00:00',
  status: 'PUBLISHED',
  artworkUrl: null,
};

const availability: AvailabilityResponse = { eventId: 'e-1', total: 4, available: 2, held: 1, sold: 1 };

const availableA1: SeatResponse = { id: 's-1', eventId: 'e-1', label: 'A1', section: 'Stalls', priceCents: 4500, status: 'AVAILABLE' };
const availableA2: SeatResponse = { id: 's-2', eventId: 'e-1', label: 'A2', section: 'Stalls', priceCents: 4620, status: 'AVAILABLE' };
const held: SeatResponse = { id: 's-3', eventId: 'e-1', label: 'B1', section: 'Stalls', priceCents: 3000, status: 'HELD' };
const sold: SeatResponse = { id: 's-4', eventId: 'e-1', label: 'B2', section: 'Stalls', priceCents: 3000, status: 'SOLD' };

const seats = [availableA1, availableA2, held, sold];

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

describe('SeatSelectPage — seat selection', () => {
  let eventsApi: { get: ReturnType<typeof vi.fn> };
  let seatsApi: { list: ReturnType<typeof vi.fn>; availability: ReturnType<typeof vi.fn> };
  let bookingsApi: { create: ReturnType<typeof vi.fn>; list: ReturnType<typeof vi.fn> };
  let auth: {
    authenticated: ReturnType<typeof vi.fn>;
    isCustomer: ReturnType<typeof vi.fn>;
    isAdmin: ReturnType<typeof vi.fn>;
    initialized: ReturnType<typeof vi.fn>;
    login: ReturnType<typeof vi.fn>;
  };
  let router: { navigate: ReturnType<typeof vi.fn> };
  let fixture: ReturnType<typeof TestBed.createComponent<SeatSelectPage>>;

  function setup(): SeatSelectPage {
    // jsdom lacks matchMedia; SeatGrid reads it at construction time.
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn(() => ({ matches: false, media: '', addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    });
    eventsApi = { get: vi.fn(() => of(event)) };
    seatsApi = { list: vi.fn(() => of(seats)), availability: vi.fn(() => of(availability)) };
    bookingsApi = { create: vi.fn(() => of(booking)), list: vi.fn(() => of([])) };
    auth = {
      authenticated: vi.fn(() => true),
      isCustomer: vi.fn(() => true),
      isAdmin: vi.fn(() => false),
      initialized: vi.fn(() => true),
      login: vi.fn(),
    };
    router = { navigate: vi.fn(() => Promise.resolve(true)) };
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: router },
        { provide: EventsApi, useValue: eventsApi },
        { provide: SeatsApi, useValue: seatsApi },
        { provide: BookingsApi, useValue: bookingsApi },
        { provide: AuthService, useValue: auth },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ eventId: 'e-1' }) } },
        },
      ],
    });
    fixture = TestBed.createComponent(SeatSelectPage);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  afterEach(() => {
    fixture?.destroy();
  });

  function seatButton(id: string): HTMLButtonElement {
    return fixture.nativeElement.querySelector(`button[data-seat-id="${id}"]`);
  }

  it('adds an available seat to the selection when clicked, and deselects on second click', () => {
    const cmp = setup();

    seatButton('s-1').click();
    fixture.detectChanges();
    expect(cmp['selected']().map((s) => s.id)).toEqual(['s-1']);
    expect(seatButton('s-1').getAttribute('aria-pressed')).toBe('true');

    seatButton('s-1').click();
    fixture.detectChanges();
    expect(cmp['selected']()).toEqual([]);
    expect(seatButton('s-1').getAttribute('aria-pressed')).toBe('false');
  });

  it('sums selected priceCents into the bare unitless price summary', () => {
    const cmp = setup();

    expect(cmp['totalCents']()).toBe(0);

    seatButton('s-1').click();
    seatButton('s-2').click();
    fixture.detectChanges();
    expect(cmp['totalCents']()).toBe(9120);

    const total = fixture.nativeElement.querySelector('.mobile-bar-info .total');
    expect(total?.textContent?.trim()).toBe('91.20');
  });

  it('renders held and sold seats as disabled buttons, so they cannot be selected', () => {
    const cmp = setup();

    expect(seatButton('s-1').disabled).toBe(false);
    expect(seatButton('s-3').disabled).toBe(true);
    expect(seatButton('s-4').disabled).toBe(true);

    seatButton('s-3').click();
    seatButton('s-4').click();
    expect(cmp['selected']()).toEqual([]);
  });

  it('prunes a selected seat that became unavailable after a refresh', () => {
    const cmp = setup();
    seatButton('s-1').click();
    seatButton('s-2').click();
    expect(cmp['selected']()).toHaveLength(2);

    seatsApi.list.mockReturnValue(of([availableA1, { ...availableA2, status: 'HELD' }, held, sold]));
    cmp['refresh']();

    expect(cmp['selected']().map((s) => s.id)).toEqual(['s-1']);
  });
});
