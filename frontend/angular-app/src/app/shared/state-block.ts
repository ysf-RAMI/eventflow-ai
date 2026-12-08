import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

export type StateKind = 'loading' | 'empty' | 'error';

/**
 * Shared async-state block. `loading` renders geometry-matched skeletons;
 * `empty` and `error` always offer exactly one recovery action.
 */
@Component({
  selector: 'app-state-block',
  imports: [RouterLink],
  template: `
    @if (kind() === 'loading') {
      <div class="state loading" role="status" aria-label="Loading">
        @for (i of [0, 1, 2]; track i) {
          <div class="skeleton" [style.height.px]="height()"></div>
        }
      </div>
    } @else if (kind() === 'empty') {
      <div class="state empty">
        <p class="state-title">{{ title() }}</p>
        @if (message()) { <p class="meta">{{ message() }}</p> }
        @if (actionLabel() && actionLink()) {
          <a class="btn btn-secondary" [routerLink]="actionLink()!">{{ actionLabel() }}</a>
        } @else if (actionLabel()) {
          <button class="btn btn-secondary" type="button" (click)="action.emit()">{{ actionLabel() }}</button>
        }
      </div>
    } @else {
      <div class="state error" role="alert">
        <p class="state-title">{{ title() }}</p>
        @if (message()) { <p class="meta">{{ message() }}</p> }
        <button class="btn btn-secondary" type="button" (click)="action.emit()">{{ actionLabel() || 'Try again' }}</button>
      </div>
    }
  `,
  styles: `
    .state { padding: var(--space-12) var(--space-6); text-align: center; }
    .state-title { font-family: var(--font-display); font-size: var(--fs-section); margin-bottom: var(--space-2); }
    .state .meta { margin-bottom: var(--space-6); }
    .loading { display: flex; flex-direction: column; gap: var(--space-3); text-align: left; }
    .error .state-title, .error .meta { color: var(--danger); }
  `,
})
export class StateBlock {
  readonly kind = input.required<StateKind>();
  readonly title = input('');
  readonly message = input('');
  readonly actionLabel = input('');
  readonly actionLink = input<string | null>(null);
  readonly height = input(120);
  readonly action = output<void>();
}
