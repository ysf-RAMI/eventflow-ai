import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';

/**
 * Global navigation. Desktop: wordmark + links + account menu.
 * Mobile: compact top bar + fixed bottom tab bar (app-like, no wrapped labels).
 */
@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <a class="skip-link" href="#main">Skip to content</a>
    <header class="header">
      <div class="container bar">
        <a class="brand" routerLink="/" aria-label="EventFlow home">
          <span class="brand-name">EventFlow</span><span class="brand-dot" aria-hidden="true">.</span>
        </a>
        <nav class="nav" aria-label="Primary">
          <a routerLink="/events" routerLinkActive="active">Explore</a>
          <a routerLink="/assistant" routerLinkActive="active" class="ai-link">
            <span aria-hidden="true">✦</span> Assistant
          </a>
          @if (auth.isCustomer()) {
            <a routerLink="/bookings" routerLinkActive="active">My bookings</a>
          }
          @if (auth.isAdmin()) {
            <a routerLink="/admin" routerLinkActive="active">Admin</a>
          }
        </nav>
        <div class="account">
          @if (!auth.initialized()) {
            <!-- Silent SSO still resolving: show a neutral skeleton instead of a Sign in button,
                 so an already-logged-in user never sees the signed-out state flash. -->
            <span class="avatar skeleton" aria-hidden="true"></span>
          } @else if (auth.authenticated()) {
            <div class="menu-wrap">
              <button
                class="avatar"
                type="button"
                [attr.aria-expanded]="menuOpen()"
                aria-haspopup="menu"
                aria-label="Account menu"
                (click)="menuOpen.set(!menuOpen())"
              >{{ initials() }}</button>
              @if (menuOpen()) {
                <div class="menu" role="menu">
                  <div class="menu-who">
                    <span class="menu-name">{{ auth.profile()?.name || auth.profile()?.email }}</span>
                    <span class="meta">{{ auth.profile()?.email }}</span>
                  </div>
                  <a role="menuitem" routerLink="/account" (click)="menuOpen.set(false)">Account</a>
                  @if (auth.isAdmin()) {
                    <a role="menuitem" routerLink="/admin" (click)="menuOpen.set(false)">Admin workspace</a>
                  }
                  <button role="menuitem" type="button" class="menu-out" (click)="signOut()">Sign out</button>
                </div>
              }
            </div>
          } @else {
            <button class="btn btn-ghost btn-sm" type="button" (click)="signIn()">Sign in</button>
          }
        </div>
      </div>
    </header>

    <!-- Mobile bottom navigation -->
    <nav class="tabbar" aria-label="Primary mobile">
      <a routerLink="/events" routerLinkActive="active" aria-label="Explore events">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <span>Explore</span>
      </a>
      <a routerLink="/assistant" routerLinkActive="active" class="ai" aria-label="AI assistant">
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l1.9 5.7L19.5 9l-5.6 1.9L12 16.5l-1.9-5.6L4.5 9l5.6-1.3z"/></svg>
        <span>Assistant</span>
      </a>
      @if (auth.isCustomer()) {
        <a routerLink="/bookings" routerLinkActive="active" aria-label="My bookings">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/></svg>
          <span>Bookings</span>
        </a>
      } @else {
        <a routerLink="/events" fragment="top" (click)="scrollTop()" aria-label="Back to top">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6"/></svg>
          <span>Top</span>
        </a>
      }
      <a routerLink="/account" routerLinkActive="active" aria-label="Account">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>
        <span>Account</span>
      </a>
    </nav>
  `,
  styles: `
    .header {
      position: sticky; top: 0; z-index: 50;
      background: var(--canvas-glass);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border-bottom: 1px solid var(--line);
    }
    .bar {
      display: flex; align-items: center; gap: var(--space-6);
      min-height: 64px;
    }
    .brand { display: inline-flex; align-items: baseline; text-decoration: none; }
    .brand-name {
      font-family: var(--font-display);
      font-size: 24px; font-weight: 560; letter-spacing: -0.02em;
      color: var(--ink);
    }
    .brand-dot { color: var(--signal-text); font-size: 26px; margin-left: 1px; }
    .nav { display: flex; gap: var(--space-1); flex: 1; }
    .nav a {
      position: relative;
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-md);
      color: var(--ink-dim);
      text-decoration: none;
      font-size: var(--fs-secondary);
      font-weight: 500;
      min-height: var(--touch-target);
      display: inline-flex; align-items: center; gap: var(--space-1);
      transition: color var(--motion-fast) var(--ease-out), background var(--motion-fast) var(--ease-out);
    }
    .nav a:hover { color: var(--ink); background: var(--surface-2); }
    .nav a.active { color: var(--ink); font-weight: 600; }
    .nav a.active::after {
      content: ''; position: absolute; left: var(--space-3); right: var(--space-3); bottom: 4px;
      height: 2px; border-radius: 2px; background: var(--signal);
    }
    .ai-link { color: var(--ink-dim); }
    .ai-link span { font-size: 11px; }
    .account { display: flex; align-items: center; gap: var(--space-3); }

    .menu-wrap { position: relative; }
    .avatar {
      width: 36px; height: 36px; border-radius: 50%;
      border: 1px solid var(--line-strong);
      background: var(--surface-2); color: var(--signal-text);
      font-family: var(--font-mono); font-size: 13px; font-weight: 600;
      cursor: pointer; display: inline-flex; align-items: center; justify-content: center;
      transition: border-color var(--motion-fast) var(--ease-out);
    }
    .avatar:hover { border-color: var(--signal-text); }
    .avatar.skeleton { animation: avatar-pulse 1.2s ease-in-out infinite; }
    @keyframes avatar-pulse { 0%, 100% { opacity: 0.45; } 50% { opacity: 0.85; } }
    .menu {
      position: absolute; right: 0; top: calc(100% + 8px);
      min-width: 220px; padding: var(--space-2);
      background: var(--surface-2); border: 1px solid var(--line-strong);
      border-radius: var(--radius-lg); box-shadow: var(--shadow-overlay);
      animation: menu-in var(--motion-fast) var(--ease-out);
    }
    @keyframes menu-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
    .menu-who { padding: var(--space-3); border-bottom: 1px solid var(--line); margin-bottom: var(--space-2); display: flex; flex-direction: column; }
    .menu-name { font-weight: 600; font-size: var(--fs-secondary); }
    .menu a, .menu .menu-out {
      display: flex; align-items: center; width: 100%;
      padding: var(--space-2) var(--space-3); border-radius: var(--radius-md);
      color: var(--ink); text-decoration: none; font-size: var(--fs-secondary);
      background: none; border: 0; font: inherit; cursor: pointer; text-align: left;
    }
    .menu a:hover, .menu .menu-out:hover { background: var(--surface-3); }

    /* mobile bottom tabs */
    .tabbar {
      display: none;
      position: fixed; bottom: 0; left: 0; right: 0; z-index: 50;
      background: var(--canvas-glass);
      backdrop-filter: blur(14px);
      border-top: 1px solid var(--line);
      padding: 6px var(--space-2) calc(6px + env(safe-area-inset-bottom));
    }
    .tabbar a {
      flex: 1; display: flex; flex-direction: column; align-items: center; gap: 3px;
      padding: var(--space-2) 0; min-height: 52px;
      color: var(--ink-faint); text-decoration: none;
      font-size: 10.5px; font-weight: 550; letter-spacing: 0.02em;
    }
    .tabbar svg { width: 21px; height: 21px; }
    .tabbar a.active { color: var(--signal-text); }
    .tabbar a.ai svg { color: var(--signal); }

    @media (max-width: 767px) {
      .nav { display: none; }
      .who-name { display: none; }
      .tabbar { display: flex; }
      .bar { min-height: 56px; }
    }
    @media (min-width: 768px) {
      body { padding-bottom: 0; }
    }
  `,
})
export class AppHeader {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly menuOpen = signal(false);

  constructor() {
    // Public routes have no guard; the header owns session bootstrap.
    void this.auth.init();
  }

  @HostListener('document:click', ['$event'])
  onDocClick(event: MouseEvent): void {
    const wrap = (event.target as HTMLElement).closest('.menu-wrap');
    if (!wrap) this.menuOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  onEsc(): void {
    this.menuOpen.set(false);
  }

  protected initials(): string {
    const name = this.auth.profile()?.name || this.auth.profile()?.email || '?';
    return name.trim().charAt(0).toUpperCase();
  }

  signIn(): void {
    this.auth.login();
  }

  signOut(): void {
    this.menuOpen.set(false);
    this.auth.logout();
  }

  scrollTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
