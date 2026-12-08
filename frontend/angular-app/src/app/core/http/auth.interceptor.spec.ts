import { HttpErrorResponse, HttpEvent, HttpRequest, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { authInterceptor } from './auth.interceptor';

const API = 'http://localhost:8080';

type NextFn = (req: HttpRequest<unknown>) => Observable<HttpEvent<unknown>>;

interface AuthFake {
  accessToken: ReturnType<typeof vi.fn>;
  authenticated: ReturnType<typeof vi.fn>;
  ensureFreshToken: ReturnType<typeof vi.fn>;
}

function setup(overrides: Partial<AuthFake> = {}): AuthFake {
  const auth: AuthFake = {
    accessToken: vi.fn(() => 'token-1'),
    authenticated: vi.fn(() => true),
    ensureFreshToken: vi.fn(() => Promise.resolve(true)),
    ...overrides,
  };
  TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: auth }] });
  return auth;
}

function request(url: string): HttpRequest<unknown> {
  return new HttpRequest('GET', url);
}

function ok(): HttpResponse<unknown> {
  return new HttpResponse({ status: 200 });
}

/** Runs the interceptor fn inside the injection context and returns the final outcome. */
function run(req: HttpRequest<unknown>, next: NextFn) {
  return TestBed.runInInjectionContext(() => firstValueFrom(authInterceptor(req, next)));
}

describe('authInterceptor', () => {
  it('attaches the Bearer token to API-base requests', async () => {
    setup();
    const next = vi.fn((req: HttpRequest<unknown>) => of(ok()));

    await run(request(`${API}/api/events`), next);

    expect(next).toHaveBeenCalledTimes(1);
    const sent = next.mock.calls[0][0] as HttpRequest<unknown>;
    expect(sent.headers.get('Authorization')).toBe('Bearer token-1');
  });

  it('sends requests without a header when there is no token', async () => {
    setup({ accessToken: vi.fn(() => undefined) });
    const next = vi.fn((req: HttpRequest<unknown>) => of(ok()));

    await run(request(`${API}/api/events`), next);

    const sent = next.mock.calls[0][0] as HttpRequest<unknown>;
    expect(sent.headers.get('Authorization')).toBeNull();
  });

  it('passes foreign URLs through untouched, even with a token', async () => {
    setup();
    const next = vi.fn((req: HttpRequest<unknown>) => of(ok()));

    await run(request('https://cdn.example.com/artwork.webp'), next);

    const sent = next.mock.calls[0][0] as HttpRequest<unknown>;
    expect(sent.url).toBe('https://cdn.example.com/artwork.webp');
    expect(sent.headers.get('Authorization')).toBeNull();
    expect(next.mock.calls[0][0]).toBeInstanceOf(HttpRequest);
  });

  it('refreshes the token once and resends after a 401', async () => {
    const auth = setup({
      accessToken: vi.fn().mockReturnValueOnce('stale').mockReturnValueOnce('fresh'),
      ensureFreshToken: vi.fn(() => Promise.resolve(true)),
    });
    const next = vi
      .fn((req: HttpRequest<unknown>) => of(ok()))
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 401 })))
      .mockReturnValueOnce(of(ok()));

    const res = await run(request(`${API}/api/bookings`), next);

    expect(auth.ensureFreshToken).toHaveBeenCalledWith(30);
    expect(next).toHaveBeenCalledTimes(2);
    const resent = next.mock.calls[1][0] as HttpRequest<unknown>;
    expect(resent.headers.get('Authorization')).toBe('Bearer fresh');
    expect(res).toBeInstanceOf(HttpResponse);
  });

  it('propagates a 401 when the refresh does not yield a fresh token', async () => {
    const auth = setup({ ensureFreshToken: vi.fn(() => Promise.resolve(false)) });
    const err = new HttpErrorResponse({ status: 401 });
    const next: NextFn = vi.fn(() => throwError(() => err));

    await expect(run(request(`${API}/api/bookings`), next)).rejects.toBe(err);
    expect(auth.ensureFreshToken).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('propagates a 401 for unauthenticated callers without refreshing', async () => {
    const auth = setup({ authenticated: vi.fn(() => false) });
    const err = new HttpErrorResponse({ status: 401 });
    const next: NextFn = vi.fn(() => throwError(() => err));

    await expect(run(request(`${API}/api/bookings`), next)).rejects.toBe(err);
    expect(auth.ensureFreshToken).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('propagates non-401 errors without attempting a refresh', async () => {
    const auth = setup();
    const err = new HttpErrorResponse({ status: 500 });
    const next: NextFn = vi.fn(() => throwError(() => err));

    await expect(run(request(`${API}/api/events`), next)).rejects.toBe(err);
    expect(auth.ensureFreshToken).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });
});
