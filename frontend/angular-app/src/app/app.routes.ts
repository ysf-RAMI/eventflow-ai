import { Routes } from '@angular/router';
import { authGuard, adminGuard, authInitGuard } from './core/auth/auth.guard';
import { unsavedChangesGuard } from './features/admin/admin-event-edit';
import { PublicLayout } from './layouts/public-layout';
import { AdminLayout } from './layouts/admin-layout';
import { ForbiddenPage } from './features/shared/forbidden';
import { NotFoundPage } from './features/shared/not-found';

export const routes: Routes = [
  {
    path: 'admin',
    component: AdminLayout,
    canActivate: [adminGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'events/new' },
      {
        path: 'events',
        loadComponent: () => import('./features/admin/admin-events').then((m) => m.AdminEventsPage),
        title: 'Admin events — EventFlow',
        data: { title: 'Admin events' },
      },
      {
        path: 'events/new',
        loadComponent: () => import('./features/admin/admin-event-new').then((m) => m.AdminEventNewPage),
        title: 'Create event — EventFlow',
        data: { title: 'Create event' },
      },
      {
        path: 'events/:eventId/edit',
        loadComponent: () => import('./features/admin/admin-event-edit').then((m) => m.AdminEventEditPage),
        canDeactivate: [unsavedChangesGuard],
        title: 'Edit event — EventFlow',
        data: { title: 'Edit event' },
      },
    ],
  },
  {
    path: '',
    component: PublicLayout,
    children: [
      {
        path: '',
        loadComponent: () => import('./features/public/home').then((m) => m.HomePage),
        title: 'EventFlow — Find your next event',
        data: { title: 'Home' },
      },
      {
        path: 'events',
        loadComponent: () => import('./features/public/explore').then((m) => m.ExplorePage),
        title: 'Explore events — EventFlow',
        data: { title: 'Explore' },
      },
      {
        path: 'events/:eventId',
        loadComponent: () => import('./features/public/event-detail').then((m) => m.EventDetailPage),
        title: 'Event — EventFlow',
        data: { title: 'Event' },
      },
      {
        path: 'events/:eventId/seats',
        loadComponent: () => import('./features/public/seat-select').then((m) => m.SeatSelectPage),
        title: 'Choose seats — EventFlow',
        data: { title: 'Choose seats' },
      },
      {
        path: 'bookings',
        loadComponent: () => import('./features/bookings/bookings').then((m) => m.BookingsPage),
        title: 'My bookings — EventFlow',
        canActivate: [authGuard],
        data: { title: 'My bookings' },
      },
      {
        path: 'bookings/:bookingId',
        loadComponent: () => import('./features/bookings/booking-detail').then((m) => m.BookingDetailPage),
        title: 'Booking — EventFlow',
        canActivate: [authGuard],
        data: { title: 'Booking' },
      },
      {
        path: 'account',
        loadComponent: () => import('./features/account/account').then((m) => m.AccountPage),
        title: 'Account — EventFlow',
        canActivate: [authGuard],
        data: { title: 'Account' },
      },
      {
        path: 'assistant',
        loadComponent: () => import('./features/assistant/assistant').then((m) => m.AssistantPage),
        title: 'Assistant — EventFlow',
        canActivate: [authInitGuard],
        data: { title: 'Assistant' },
      },
      {
        path: 'policies',
        loadComponent: () => import('./features/public/policies').then((m) => m.PoliciesPage),
        title: 'Policies — EventFlow',
        data: { title: 'Policies' },
      },
      {
        // Deep links from assistant citations: /policies/<doc>#<section>.
        path: 'policies/:docName',
        loadComponent: () => import('./features/public/policies').then((m) => m.PoliciesPage),
        title: 'Policies — EventFlow',
        data: { title: 'Policies' },
      },
      {
        path: 'forbidden',
        component: ForbiddenPage,
        title: 'Access denied — EventFlow',
        data: { title: 'Access denied' },
      },
      {
        path: '**',
        component: NotFoundPage,
        title: 'Not found — EventFlow',
        data: { title: 'Not found' },
      },
    ],
  },
];
