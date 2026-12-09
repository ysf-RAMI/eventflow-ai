import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { APP_CONFIG } from '../config';
import { Booking, BookingCreateRequest } from '../models';

@Injectable({ providedIn: 'root' })
export class BookingsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${APP_CONFIG.apiBaseUrl}/api/bookings`;

  /** Step 1 — reserve: creates a REAL seat hold and returns the HELD booking. */
  reserve(request: BookingCreateRequest): Observable<Booking> {
    return this.http.post<Booking>(`${this.base}/reserve`, request);
  }

  /** Step 2 — pay: starts the demo payment; poll {@link get} until the status leaves PROCESSING. */
  startPayment(bookingId: string): Observable<Booking> {
    return this.http.post<Booking>(`${this.base}/${bookingId}/payment`, {});
  }

  list(): Observable<Booking[]> {
    return this.http.get<Booking[]>(this.base);
  }

  get(id: string): Observable<Booking> {
    return this.http.get<Booking>(`${this.base}/${id}`);
  }

  cancel(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
