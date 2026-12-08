import { Injectable, inject, signal } from '@angular/core';
import Keycloak from 'keycloak-js';
import { APP_CONFIG } from '../config';

export interface AppProfile {
  name: string;
  email: string;
  roles: string[];
}

const RETURN_URL_KEY = 'ef.returnUrl';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly kc = new Keycloak({
    url: APP_CONFIG.keycloak.url,
    realm: APP_CONFIG.keycloak.realm,
    clientId: APP_CONFIG.keycloak.clientId,
  });

  readonly authenticated = signal(false);
  readonly roles = signal<string[]>([]);
  readonly profile = signal<AppProfile | null>(null);
  readonly initialized = signal(false);

  private initPromise: Promise<boolean> | null = null;

  /** Initialize once; safe to call from APP_INITIALIZER and guards. */
  init(): Promise<boolean> {
    this.initPromise ??= this.kc
      .init({
        onLoad: 'check-sso',
        silentCheckSsoRedirectUri: `${window.location.origin}/silent-check-sso.html`,
        pkceMethod: 'S256',
        // Tokens live in memory only, so cross-tab session polling buys nothing —
        // and its iframe fails under third-party-cookie restrictions, which used
        // to reject init() and leave a valid SSO session looking signed out.
        checkLoginIframe: false,
      })
      .then((authenticated) => {
        this.applyState(authenticated);
        this.initialized.set(true);
        return authenticated;
      })
      .catch((err) => {
        this.initialized.set(true);
        console.error('Keycloak init failed', err);
        return false;
      });
    return this.initPromise;
  }

  private applyState(authenticated: boolean): void {
    this.authenticated.set(authenticated);
    if (!authenticated) {
      this.roles.set([]);
      this.profile.set(null);
      return;
    }
    const tokenRoles = (this.kc.realmAccess as { roles?: string[] } | undefined)?.roles ?? [];
    this.roles.set(tokenRoles);
    const claims = this.kc.tokenParsed;
    this.profile.set({
      name: String(claims?.['name'] ?? claims?.['preferred_username'] ?? ''),
      email: String(claims?.['email'] ?? ''),
      roles: tokenRoles,
    });
  }

  hasRole(role: string): boolean {
    return this.roles().includes(role);
  }

  isAdmin(): boolean {
    return this.hasRole('ADMIN');
  }

  isCustomer(): boolean {
    return this.hasRole('CUSTOMER') && !this.isAdmin();
  }

  accessToken(): string | undefined {
    return this.kc.token;
  }

  /**
   * Refresh the token if it expires within `minValidity` seconds.
   * Returns true when a usable token exists afterwards.
   */
  async ensureFreshToken(minValidity = 30): Promise<boolean> {
    try {
      await this.kc.updateToken(minValidity);
    } catch {
      // refresh failed — fall through to state check
    }
    this.applyState(this.kc.authenticated ?? false);
    return this.authenticated();
  }

  /** Redirect to Keycloak login, remembering where to return. */
  login(returnUrl?: string): void {
    const target = returnUrl ?? this.currentReturnUrl();
    if (returnUrl) {
      sessionStorage.setItem(RETURN_URL_KEY, returnUrl);
    }
    void this.kc.login({ redirectUri: window.location.origin + target });
  }

  consumeReturnUrl(): string {
    const url = sessionStorage.getItem(RETURN_URL_KEY) ?? '/';
    sessionStorage.removeItem(RETURN_URL_KEY);
    return url.startsWith('/') ? url : '/';
  }

  private currentReturnUrl(): string {
    const path = window.location.pathname + window.location.search;
    return path && path !== '/' ? path : '/';
  }

  logout(): void {
    // OIDC RP-initiated logout via POST carries id_token_hint + post_logout_redirect_uri,
    // which Keycloak requires to skip its interstitial confirmation page.
    this.applyState(false);
    this.kc.logout({
      redirectUri: window.location.origin + '/',
      logoutMethod: 'POST',
    });
  }
}
