import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { APP_CONFIG } from '../config';
import { AvailabilityResponse, SeatResponse } from '../models';

@Injectable({ providedIn: 'root' })
export class SeatsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${APP_CONFIG.apiBaseUrl}/api/events`;

  list(eventId: string): Observable<SeatResponse[]> {
    return this.http.get<SeatResponse[]>(`${this.base}/${eventId}/seats`);
  }

  availability(eventId: string): Observable<AvailabilityResponse> {
    return this.http.get<AvailabilityResponse>(`${this.base}/${eventId}/availability`);
  }
}
