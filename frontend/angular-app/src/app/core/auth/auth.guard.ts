import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/** Requires an authenticated user; redirects to Keycloak login with a return path. */
export const authGuard: CanActivateFn = async (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.init();
  if (auth.authenticated()) {
    if (auth.isAdmin() && isCustomerRoute(state.url)) {
      return router.createUrlTree(['/forbidden']);
    }
    return true;
  }
  auth.login(state.url);
  return false;
};

function isCustomerRoute(url: string): boolean {
  // /account is identity + sign-out for every authenticated user; only the
  // customer-only booking surfaces are off-limits to admins.
  return url.startsWith('/bookings');
}

/** Requires the ADMIN realm role. */
export const adminGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.init();
  if (!auth.authenticated()) {
    // Return to the requested admin URL (deep links like /admin/events/:id/edit),
    // not a fixed landing page.
    auth.login(state.url);
    return false;
  }
  if (!auth.isAdmin()) {
    return router.createUrlTree(['/forbidden']);
  }
  return true;
};

/** Optional: resolves once Keycloak has finished check-sso. */
export const authInitGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  await auth.init();
  return true;
};
