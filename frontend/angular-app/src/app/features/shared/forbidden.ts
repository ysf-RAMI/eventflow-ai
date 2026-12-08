import { Component } from '@angular/core';
import { ErrorPage } from '../../shared/error-page';

@Component({
  selector: 'app-forbidden',
  imports: [ErrorPage],
  template: `
    <div class="container">
      <app-error-page
        code="403"
        eyebrow="Access denied"
        heading="You don't have access to this page"
        message="This area needs a role your account doesn't have. Browsing and booking as a customer still works."
        primaryLabel="Back to Explore"
        primaryLink="/events"
        secondaryLabel="Your account"
        secondaryLink="/account"
      />
    </div>
  `,
})
export class ForbiddenPage {}
