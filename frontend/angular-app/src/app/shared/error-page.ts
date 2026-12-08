import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * Shared 404 / 403 surface: oversized numeral, plain explanation, two ways out.
 * No stack traces, no hints about what exists behind a denied route.
 */
@Component({
  selector: 'app-error-page',
  imports: [RouterLink],
  template: `
    <section class="err" [attr.aria-labelledby]="'err-title'">
      <div class="code-wrap" aria-hidden="true">
        <span class="code">{{ code() }}</span>
      </div>
      <div class="body">
        <p class="eyebrow">{{ eyebrow() }}</p>
        <h1 id="err-title">{{ heading() }}</h1>
        <p class="meta message">{{ message() }}</p>
        <div class="actions">
          <a class="btn btn-primary" [routerLink]="primaryLink()">{{ primaryLabel() }}</a>
          <a class="btn btn-ghost" [routerLink]="secondaryLink()">{{ secondaryLabel() }}</a>
        </div>
      </div>
    </section>
  `,
  styles: `
    .err {
      display: grid;
      grid-template-columns: minmax(0, 220px) minmax(0, 1fr);
      gap: var(--space-10);
      align-items: center;
      padding-block: var(--space-24);
      max-width: 860px;
    }
    .code-wrap { border-right: 1px solid var(--line); }
    .code {
      display: block;
      font-family: var(--font-display);
      font-size: clamp(88px, 14vw, 148px);
      line-height: 0.82;
      letter-spacing: -0.05em;
      color: var(--ink-faint);
    }
    .eyebrow { margin-bottom: var(--space-3); }
    h1 { font-size: clamp(28px, 3.6vw, 40px); letter-spacing: -0.025em; margin: 0 0 var(--space-3); }
    .message { max-width: 44ch; margin: 0 0 var(--space-6); }
    .actions { display: flex; gap: var(--space-3); flex-wrap: wrap; }

    @media (max-width: 640px) {
      .err { grid-template-columns: minmax(0, 1fr); gap: var(--space-5); padding-block: var(--space-12); }
      .code-wrap { border-right: 0; }
      .code { font-size: 64px; }
    }
  `,
})
export class ErrorPage {
  readonly code = input('404');
  readonly eyebrow = input('Not found');
  readonly heading = input('Page not found');
  readonly message = input("The page you're looking for doesn't exist or has moved.");
  readonly primaryLabel = input('Explore events');
  readonly primaryLink = input('/events');
  readonly secondaryLabel = input('Go home');
  readonly secondaryLink = input('/');
}
