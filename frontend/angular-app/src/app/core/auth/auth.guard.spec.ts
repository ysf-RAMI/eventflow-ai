import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { adminGuard, authGuard } from './auth.guard';
import { AuthService } from './auth.service';

interface AuthFake {
  init: ReturnType<typeof vi.fn>;
  authenticated: ReturnType<typeof vi.fn>;
  isAdmin: ReturnType<typeof vi.fn>;
  login: ReturnType<typeof vi.fn>;
}

function fakeAuth(authenticated: boolean, admin: boolean): AuthFake {
  return {
    init: vi.fn(() => Promise.resolve(authenticated)),
    authenticated: vi.fn(() => authenticated),
    isAdmin: vi.fn(() => admin),
    login: vi.fn(),
  };
}

function setup(auth: AuthFake): Router {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
  });
  return TestBed.inject(Router);
}

function runGuard(guard: typeof authGuard, url: string): Promise<boolean | UrlTree> {
  const route = {} as ActivatedRouteSnapshot;
  const state = { url } as RouterStateSnapshot;
  return TestBed.runInInjectionContext(() => guard(route, state)) as Promise<boolean | UrlTree>;
}

describe('authGuard', () => {
  it('redirects unauthenticated users to login with the return URL', async () => {
    const auth = fakeAuth(false, false);
    setup(auth);

    const result = await runGuard(authGuard, '/events/e-1/seats');

    expect(auth.init).toHaveBeenCalledTimes(1);
    expect(auth.login).toHaveBeenCalledWith('/events/e-1/seats');
    expect(result).toBe(false);
  });

  it('lets an authenticated customer through on public routes', async () => {
    const auth = fakeAuth(true, false);
    setup(auth);

    expect(await runGuard(authGuard, '/events/e-1')).toBe(true);
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('lets an authenticated admin through on public routes', async () => {
    const auth = fakeAuth(true, true);
    setup(auth);

    expect(await runGuard(authGuard, '/events/e-1')).toBe(true);
  });

  it('sends an admin hitting a customer booking route to /forbidden', async () => {
    const auth = fakeAuth(true, true);
    const router = setup(auth);

    const result = await runGuard(authGuard, '/bookings');

    expect(auth.login).not.toHaveBeenCalled();
    expect(result).toBeInstanceOf(UrlTree);
    expect(router.serializeUrl(result as UrlTree)).toBe('/forbidden');
  });

  it('allows an admin to open /account', async () => {
    const auth = fakeAuth(true, true);
    setup(auth);

    expect(await runGuard(authGuard, '/account')).toBe(true);
  });
});

describe('adminGuard', () => {
  it('redirects unauthenticated users to login for the admin area', async () => {
    const auth = fakeAuth(false, false);
    setup(auth);

    const result = await runGuard(adminGuard, '/admin/events');

    expect(auth.login).toHaveBeenCalledWith('/admin/events');
    expect(result).toBe(false);
  });

  it('preserves an admin deep link across login', async () => {
    const auth = fakeAuth(false, false);
    setup(auth);

    const result = await runGuard(adminGuard, '/admin/events/e-1/edit');

    expect(auth.login).toHaveBeenCalledWith('/admin/events/e-1/edit');
    expect(result).toBe(false);
  });

  it('sends an authenticated non-admin to /forbidden', async () => {
    const auth = fakeAuth(true, false);
    const router = setup(auth);

    const result = await runGuard(adminGuard, '/admin/events');

    expect(auth.login).not.toHaveBeenCalled();
    expect(result).toBeInstanceOf(UrlTree);
    expect(router.serializeUrl(result as UrlTree)).toBe('/forbidden');
  });

  it('lets an authenticated admin through', async () => {
    const auth = fakeAuth(true, true);
    setup(auth);

    expect(await runGuard(adminGuard, '/admin/events')).toBe(true);
  });
});
