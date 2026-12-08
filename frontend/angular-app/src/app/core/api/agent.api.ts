import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, TimeoutError, catchError, throwError, timeout } from 'rxjs';
import { APP_CONFIG } from '../config';
import { ChatRequest, ChatResponse } from '../models';

export class AgentError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

/** The agent may call several MCP tools before answering; beyond this we stop waiting. */
const ANSWER_TIMEOUT_MS = 60_000;

@Injectable({ providedIn: 'root' })
export class AgentApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${APP_CONFIG.apiBaseUrl}/api/agent/chat`;

  chat(message: string): Observable<ChatResponse> {
    const body: ChatRequest = { message };
    return this.http.post<ChatResponse>(this.url, body).pipe(
      timeout({ each: ANSWER_TIMEOUT_MS }),
      catchError((err: unknown) => {
        if (err instanceof TimeoutError) {
          return throwError(
            () => new AgentError('The assistant took too long to answer. You can try again.', 504),
          );
        }
        const http = err as HttpErrorResponse;
        if (http.status === 429) {
          const retry = Number(http.headers?.get('Retry-After') ?? '60');
          return throwError(() => new AgentError('Too many messages — wait a moment, then try again.', 429, retry));
        }
        if (http.status === 503) {
          return throwError(() => new AgentError('The assistant is unavailable right now.', 503));
        }
        if (http.status === 401 || http.status === 403) {
          return throwError(() => new AgentError('Sign in to use the assistant.', http.status));
        }
        return throwError(() => new AgentError('The assistant could not answer. Try again.', http.status));
      }),
    );
  }

  private readonly policiesUrl = `${APP_CONFIG.apiBaseUrl}/api/agent/policies`;

  /** Public policy documents (names + titles, no content). */
  policies(): Observable<{ name: string; title: string; url: string }[]> {
    return this.http.get<{ name: string; title: string; url: string }[]>(this.policiesUrl);
  }

  /** Raw markdown of one policy document. */
  policy(name: string): Observable<string> {
    return this.http.get(`${this.policiesUrl}/${encodeURIComponent(name)}`, { responseType: 'text' });
  }
}
