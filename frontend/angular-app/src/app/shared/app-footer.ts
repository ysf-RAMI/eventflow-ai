import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-footer',
  imports: [RouterLink],
  template: `
    <footer class="footer">
      <div class="container grid">
        <div class="brand-col">
          <span class="brand">EventFlow<span class="dot">.</span></span>
          <p class="meta">Discover live events and reserve seats. Payments are simulated — no real money is charged.</p>
        </div>
        <nav class="col" aria-label="Footer">
          <span class="col-title">Discover</span>
          <a routerLink="/events">Explore events</a>
          <a routerLink="/assistant">AI assistant</a>
          <a routerLink="/policies">Booking policies</a>
        </nav>
        <nav class="col" aria-label="Account">
          <span class="col-title">Account</span>
          <a routerLink="/bookings">My bookings</a>
          <a routerLink="/account">Account</a>
        </nav>
      </div>
      <div class="container legal">
        <span class="meta">EventFlow — demonstration environment.</span>
      </div>
    </footer>
  `,
  styles: `
    .footer {
      border-top: 1px solid var(--line);
      margin-top: var(--space-20);
      padding-top: var(--space-12);
      background: var(--surface);
    }
    .grid {
      display: grid; grid-template-columns: 2fr 1fr 1fr;
      gap: var(--space-8); padding-bottom: var(--space-8);
    }
    .brand {
      font-family: var(--font-display); font-size: 22px; font-weight: 560;
      color: var(--ink); letter-spacing: -0.02em;
    }
    .brand .dot { color: var(--signal); }
    .brand-col .meta { margin-top: var(--space-3); max-width: 340px; }
    .col { display: flex; flex-direction: column; gap: var(--space-2); }
    .col-title {
      font-family: var(--font-mono); font-size: 11px; letter-spacing: 0.14em;
      text-transform: uppercase; color: var(--ink-faint); margin-bottom: var(--space-2);
    }
    .col a { color: var(--ink-dim); text-decoration: none; font-size: var(--fs-secondary); }
    .col a:hover { color: var(--signal-text); }
    .legal { border-top: 1px solid var(--line); padding-block: var(--space-5); }
    @media (max-width: 640px) {
      .grid { grid-template-columns: minmax(0, 1fr); gap: var(--space-6); }
    }
    @media (max-width: 767px) {
      /* keep the last line clear of the fixed mobile tab bar */
      .legal { padding-bottom: calc(var(--space-5) + 72px); }
    }
  `,
})
export class AppFooter {}
