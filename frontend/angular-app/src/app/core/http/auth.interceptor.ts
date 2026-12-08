import { HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { from, switchMap, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { AuthService } from '../auth/auth.service';
import { APP_CONFIG } from '../config';

/**
 * Attaches the Keycloak access token to API calls. On a 401 it attempts one silent
 * token refresh and resends once; if that fails the error propagates to the caller.
 * Retried requests go through `next` directly, so the interceptor cannot loop.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(APP_CONFIG.apiBaseUrl)) {
    return next(req);
  }
  const auth = inject(AuthService);

  const send = (token: string | undefined) =>
    next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req);

  return send(auth.accessToken()).pipe(
    catchError((err) => {
      if (err.status !== 401 || !auth.authenticated()) {
        return throwError(() => err);
      }
      return from(auth.ensureFreshToken(30)).pipe(
        switchMap((fresh) =>
          fresh ? send(auth.accessToken()) : throwError(() => err),
        ),
      );
    }),
  );
};
