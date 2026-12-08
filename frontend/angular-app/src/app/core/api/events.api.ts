import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpEvent, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { APP_CONFIG } from '../config';
import { EventResponse } from '../models';

export interface EventQuery {
  q?: string;
  dateFrom?: string;
  dateTo?: string;
}

@Injectable({ providedIn: 'root' })
export class EventsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${APP_CONFIG.apiBaseUrl}/api/events`;

  list(query: EventQuery = {}): Observable<EventResponse[]> {
    let params = new HttpParams();
    if (query.q?.trim()) params = params.set('q', query.q.trim());
    if (query.dateFrom) params = params.set('dateFrom', query.dateFrom);
    if (query.dateTo) params = params.set('dateTo', query.dateTo);
    return this.http.get<EventResponse[]>(this.base, { params });
  }

  get(id: string): Observable<EventResponse> {
    return this.http.get<EventResponse>(`${this.base}/${id}`);
  }

  /** ADMIN. All events including drafts. */
  manage(): Observable<EventResponse[]> {
    return this.http.get<EventResponse[]>(`${this.base}/manage`);
  }

  // ---- admin ----

  create(body: { title: string; description?: string | null; date: string }): Observable<EventResponse> {
    return this.http.post<EventResponse>(this.base, body);
  }

  update(id: string, body: { title: string; description?: string | null; date: string }): Observable<EventResponse> {
    return this.http.put<EventResponse>(`${this.base}/${id}`, body);
  }

  /** Admin price update for AVAILABLE seats (prices in cents); inventory skips HELD/SOLD. */
  setSeatPrices(
    id: string,
    prices: { label: string; priceCents: number }[],
  ): Observable<{ eventId: string; updated: number; skipped: number; unknownLabels: string[] }> {
    return this.http.put<{ eventId: string; updated: number; skipped: number; unknownLabels: string[] }>(
      `${this.base}/${id}/seat-prices`,
      { prices },
    );
  }

  publish(id: string): Observable<EventResponse> {
    return this.http.post<EventResponse>(`${this.base}/${id}/publish`, {});
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  /**
   * Upload/replace event artwork. Emits HttpEvents so callers can render
   * upload progress; the final Response event carries the updated event.
   */
  uploadArtwork(id: string, file: File): Observable<HttpEvent<EventResponse>> {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.http.post<EventResponse>(`${this.base}/${id}/artwork`, form, {
      reportProgress: true,
      observe: 'events',
    });
  }

  removeArtwork(id: string): Observable<EventResponse> {
    return this.http.delete<EventResponse>(`${this.base}/${id}/artwork`);
  }
}
