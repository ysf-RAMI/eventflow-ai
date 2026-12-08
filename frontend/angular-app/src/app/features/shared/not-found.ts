import { Component } from '@angular/core';
import { ErrorPage } from '../../shared/error-page';

@Component({
  selector: 'app-not-found',
  imports: [ErrorPage],
  template: `
    <div class="container">
      <app-error-page
        code="404"
        eyebrow="Not found"
        heading="This page doesn't exist"
        message="The link may be out of date, or the event it pointed to is no longer published."
        primaryLabel="Explore events"
        primaryLink="/events"
        secondaryLabel="Go home"
        secondaryLink="/"
      />
    </div>
  `,
})
export class NotFoundPage {}
