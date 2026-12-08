import { Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

const FRIENDLY_ROLES: Record<string, string> = {
  CUSTOMER: 'Customer',
  ADMIN: 'Administrator',
  offline_access: '',
  default_roles_eventflow: '',
  uma_authorization: '',
};

/**
 * Customer-facing account page. Realm roles are mapped to plain-language
 * labels — internal names like offline_access never reach the UI.
 */
@Component({
  selector: 'app-account',
  imports: [RouterLink],
  template: `
    <div class="container page">
      <header class="page-head">
        <div>
          <p class="eyebrow">Account</p>
          <h1>Your account</h1>
        </div>
      </header>

      @if (auth.initialized() && !auth.authenticated()) {
        <div class="signin panel">
          <h2>Sign in to EventFlow</h2>
          <p class="meta">Your bookings, seat selections and the AI assistant all live behind your sign-in.</p>
          <button class="btn btn-primary" type="button" (click)="auth.login('/account')">Sign in</button>
        </div>
      } @else if (auth.profile(); as p) {
        <div class="layout">
          <section class="panel identity" aria-labelledby="who">
            <div class="avatar" aria-hidden="true">{{ initials() }}</div>
            <div class="identity-main">
              <p class="eyebrow small">Signed in as</p>
              <h2 id="who">{{ p.name || p.email || 'Your account' }}</h2>
              @if (p.name && p.email) {
                <p class="meta email">{{ p.email }}</p>
              }
              @if (roleLabels().length > 0) {
                <ul class="role-list" aria-label="Account type">
                  @for (r of roleLabels(); track r) {
                    <li>{{ r }}</li>
                  }
                </ul>
              }
            </div>
          </section>

          <section class="panel links" aria-labelledby="links-h">
            <h2 id="links-h">Go to</h2>
            @if (!auth.isAdmin()) {
              <a class="link-row" routerLink="/bookings">
                <span class="link-main">
                  <span class="link-title">My bookings</span>
                  <span class="link-sub">Reservations and references</span>
                </span>
                <span class="arrow" aria-hidden="true">→</span>
              </a>
            }
            <a class="link-row" routerLink="/assistant">
              <span class="link-main">
                <span class="link-title">EventFlow AI</span>
                <span class="link-sub">Ask about events, seats and policies</span>
              </span>
              <span class="arrow" aria-hidden="true">→</span>
            </a>
            @if (auth.isAdmin()) {
              <a class="link-row" routerLink="/admin/events">
                <span class="link-main">
                  <span class="link-title">Event workspace</span>
                  <span class="link-sub">Create and publish events</span>
                </span>
                <span class="arrow" aria-hidden="true">→</span>
              </a>
            }
          </section>

          <section class="panel session" aria-labelledby="session-h">
            <h2 id="session-h">Session</h2>
            <p class="meta">You're signed in through the EventFlow identity provider. Signing out ends the session on this device.</p>
            <button class="btn btn-ghost btn-block" type="button" (click)="auth.logout()">Sign out</button>
          </section>
        </div>
      } @else {
        <div class="panel loading" role="status">
          <span class="skeleton" style="width: 180px; height: 16px;"></span>
          <span class="skeleton" style="width: 240px; height: 12px;"></span>
        </div>
      }
    </div>
  `,
  styles: `
    .page { padding-block: var(--space-10) var(--space-16); max-width: 980px; }
    .page-head { margin-bottom: var(--space-8); }
    .page-head h1 { margin-bottom: 0; }

    .signin { padding: var(--space-10); text-align: center; }
    .signin h2 { margin-bottom: var(--space-2); }
    .signin .meta { margin-bottom: var(--space-6); }

    .layout {
      display: grid; grid-template-columns: minmax(0, 1fr) 300px;
      gap: var(--space-5); align-items: start;
    }
    .panel { padding: var(--space-6); }
    .identity { display: flex; align-items: center; gap: var(--space-5); }
    .avatar {
      width: 68px; height: 68px; flex-shrink: 0;
      border-radius: 50%;
      background: var(--signal); color: var(--signal-ink);
      display: flex; align-items: center; justify-content: center;
      font-family: var(--font-display); font-size: 25px; font-weight: 600;
      letter-spacing: -0.02em;
    }
    .identity-main { min-width: 0; }
    .eyebrow.small { margin: 0 0 var(--space-1); font-size: 10.5px; color: var(--ink-faint); }
    .identity-main h2 { font-size: 24px; margin: 0 0 var(--space-1); letter-spacing: -0.02em; }
    .email { margin: 0; }
    .role-list { list-style: none; margin: var(--space-3) 0 0; padding: 0; display: flex; gap: var(--space-2); flex-wrap: wrap; }
    .role-list li {
      font-family: var(--font-mono); font-size: 10.5px; font-weight: 600;
      letter-spacing: 0.06em; text-transform: uppercase;
      padding: 3px var(--space-3); border-radius: var(--radius-pill);
      background: var(--signal-dim); color: var(--signal-text);
      border: 1px solid rgba(168,196,0,.45);
    }

    .links { padding: var(--space-3) var(--space-6); }
    .links h2, .session h2 {
      font-family: var(--font-mono); font-size: 10.5px; font-weight: 600;
      letter-spacing: 0.14em; text-transform: uppercase; color: var(--ink-faint);
      margin: var(--space-4) 0 var(--space-2);
    }
    .link-row {
      display: flex; justify-content: space-between; align-items: center; gap: var(--space-4);
      padding: var(--space-3) 0; border-top: 1px solid var(--line);
      text-decoration: none; color: var(--ink);
      transition: color var(--motion-fast) var(--ease-out);
    }
    .link-row:first-of-type { border-top: 0; }
    .link-main { display: flex; flex-direction: column; gap: 1px; }
    .link-title { font-weight: 550; font-size: var(--fs-body); }
    .link-sub { font-size: var(--fs-small); color: var(--ink-faint); }
    .link-row:hover { color: var(--signal-text); text-decoration: none; }
    .arrow { color: var(--ink-faint); transition: transform var(--motion-fast) var(--ease-out); }
    .link-row:hover .arrow { transform: translateX(3px); color: var(--signal-text); }

    .session { display: flex; flex-direction: column; }
    .session .meta { font-size: var(--fs-small); margin-bottom: var(--space-4); line-height: 1.5; }
    .btn-block { width: 100%; margin-top: auto; }

    .loading { display: flex; flex-direction: column; gap: var(--space-3); }

    @media (max-width: 860px) {
      .layout { grid-template-columns: minmax(0, 1fr); }
      .session { order: 3; }
    }
  `,
})
export class AccountPage implements OnInit {
  protected readonly auth = inject(AuthService);

  protected readonly roleLabels = computed(() =>
    this.auth.roles()
      .map((r) => FRIENDLY_ROLES[r] ?? '')
      .filter(Boolean),
  );

  protected readonly initials = computed(() => {
    const p = this.auth.profile();
    const src = p?.name || p?.email || '?';
    return src.slice(0, 2).toUpperCase();
  });

  ngOnInit(): void {
    void this.auth.init();
  }
}
