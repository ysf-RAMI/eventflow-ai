import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppHeader } from '../shared/app-header';
import { AppFooter } from '../shared/app-footer';

@Component({
  selector: 'app-public-layout',
  imports: [RouterOutlet, AppHeader, AppFooter],
  template: `
    <app-header />
    <main id="main" class="main">
      <router-outlet />
    </main>
    <app-footer />
  `,
  styles: `
    .main { min-height: 60vh; }
    @media (max-width: 767px) {
      /* clear the fixed mobile tab bar */
      .main { padding-bottom: 84px; }
    }
  `,
})
export class PublicLayout {}
