import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';

/**
 * Admin workspace shell — Linear/Hi.Events inspired: slim rail with workspace
 * identity, sectioned nav, and an account footer. Collapses to a top bar on
 * small screens.
 */
@Component({
  selector: 'app-admin-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="shell">
      <aside class="rail" aria-label="Admin workspace">
        <a class="brand" routerLink="/admin/events/new">
          <span class="brand-mark" aria-hidden="true">EF</span>
          <span class="brand-text">EventFlow<em>Workspace</em></span>
        </a>

        <nav class="nav" aria-label="Workspace">
          <p class="nav-label">Manage</p>
          <a routerLink="/admin/events" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: false }">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>
            Events
          </a>
          <a routerLink="/admin/events/new" routerLinkActive="active">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
            New event
          </a>
        </nav>

        <div class="rail-foot">
          <a class="nav-link external" routerLink="/" target="_blank" rel="noopener" aria-label="View public site">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18"/></svg>
            <span>View public site</span>
          </a>
          <div class="who">
            <span class="avatar" aria-hidden="true">{{ initials() }}</span>
            <span class="who-meta">
              <span class="who-name">{{ displayName() }}</span>
              <span class="who-role">Administrator</span>
            </span>
          </div>
        </div>
      </aside>

      <main class="content" id="main">
        <router-outlet />
      </main>
    </div>
  `,
  styles: `
    .shell { display: grid; grid-template-columns: var(--admin-rail) 1fr; min-height: 100vh; background: var(--canvas); }
    .rail {
      border-right: 1px solid var(--line);
      background: var(--surface);
      padding: var(--space-5) var(--space-3);
      display: flex; flex-direction: column;
      position: sticky; top: 0; height: 100vh;
    }
    .brand {
      display: flex; align-items: center; gap: var(--space-3);
      padding: var(--space-2) var(--space-3) var(--space-6);
      text-decoration: none; color: var(--ink);
    }
    .brand-mark {
      width: 30px; height: 30px; border-radius: var(--radius-md);
      background: var(--signal); color: var(--signal-ink);
      display: flex; align-items: center; justify-content: center;
      font-family: var(--font-display); font-size: 13px; font-weight: 700;
    }
    .brand-text { font-family: var(--font-display); font-size: var(--fs-body); font-weight: 600; letter-spacing: -0.01em; line-height: 1.1; }
    .brand-text em { display: block; font-style: normal; font-family: var(--font-mono); font-size: 10px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--ink-faint); }

    .nav { display: flex; flex-direction: column; gap: 2px; }
    .nav-label {
      font-family: var(--font-mono); font-size: 10px; font-weight: 600;
      letter-spacing: 0.14em; text-transform: uppercase; color: var(--ink-faint);
      padding: 0 var(--space-3); margin: 0 0 var(--space-2);
    }
    .nav a {
      display: flex; align-items: center; gap: var(--space-3);
      padding: var(--space-2) var(--space-3); border-radius: var(--radius-md);
      color: var(--ink-dim); text-decoration: none; font-size: var(--fs-secondary); font-weight: 500;
      min-height: var(--control-compact);
      transition: background var(--motion-fast) var(--ease-out), color var(--motion-fast) var(--ease-out);
    }
    .nav a svg { opacity: 0.7; }
    .nav a:hover { background: var(--surface-2); color: var(--ink); text-decoration: none; }
    .nav a.active { background: var(--signal-dim); color: var(--signal-text); }
    .nav a.active svg { opacity: 1; }

    .rail-foot { margin-top: auto; display: flex; flex-direction: column; gap: var(--space-2); }
    .nav-link {
      display: flex; align-items: center; gap: var(--space-3);
      padding: var(--space-2) var(--space-3); border-radius: var(--radius-md);
      color: var(--ink-dim); text-decoration: none; font-size: var(--fs-secondary); font-weight: 500;
      min-height: var(--control-compact);
      transition: background var(--motion-fast) var(--ease-out), color var(--motion-fast) var(--ease-out);
    }
    .nav-link:hover { background: var(--surface-2); color: var(--ink); text-decoration: none; }

    .who { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3); border-top: 1px solid var(--line); margin-top: var(--space-2); }
    .avatar {
      width: 32px; height: 32px; flex-shrink: 0; border-radius: 50%;
      background: var(--surface-3); color: var(--ink-dim);
      display: flex; align-items: center; justify-content: center;
      font-family: var(--font-display); font-size: 13px; font-weight: 600;
    }
    .who-meta { display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
    .who-name { font-size: var(--fs-small); font-weight: 600; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .who-role { font-family: var(--font-mono); font-size: 10px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--ink-faint); }

    .content { padding: var(--space-10) var(--space-10); max-width: 1080px; min-width: 0; }

    @media (max-width: 767px) {
      .shell { grid-template-columns: minmax(0, 1fr); }
      .rail {
        position: static; height: auto; flex-direction: row; flex-wrap: wrap; align-items: center;
        gap: var(--space-2) var(--space-3); padding: var(--space-3) var(--space-4);
        border-right: 0; border-bottom: 1px solid var(--line);
      }
      .brand { padding: 0; flex: 1 1 auto; min-width: 0; }
      .brand-text { font-size: var(--fs-secondary); }
      .brand-text em { display: none; }
      .nav { order: 3; width: 100%; flex-direction: row; gap: var(--space-2); }
      .nav-label { display: none; }
      .nav a {
        flex: 1; justify-content: center; min-height: 40px;
        background: var(--surface-2); border: 1px solid var(--line);
        white-space: nowrap;
      }
      .rail-foot { order: 2; flex-direction: row; align-items: center; margin: 0; gap: var(--space-2); }
      .nav-link { min-height: 40px; padding: var(--space-2); }
      .nav-link span, .nav-link svg { display: none; }
      .nav-link::before { content: '↗'; font-size: 15px; color: var(--ink-dim); }
      .who { border-top: 0; padding: 0; }
      .who-meta { display: none; }
      .content { padding: var(--space-6) var(--space-4); }
    }
  `,
})
export class AdminLayout {
  protected readonly auth = inject(AuthService);

  protected readonly displayName = () => {
    const p = this.auth.profile();
    return p?.name || p?.email || 'Administrator';
  };

  protected readonly initials = () => {
    const src = this.displayName();
    return src.slice(0, 2).toUpperCase();
  };
}
