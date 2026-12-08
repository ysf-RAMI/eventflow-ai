import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink, CanDeactivateFn } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { EventsApi } from '../../core/api/events.api';
import { EventResponse } from '../../core/models';
import { APP_CONFIG } from '../../core/config';
import { formatEventDateTime, formatEventDateShort } from '../../core/format';
import { StatusBadge } from '../../shared/status-badge';
import { StateBlock } from '../../shared/state-block';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { EventArtwork } from '../../shared/event-artwork';

/** Components guarded by unsavedChangesGuard implement this. */
export interface UnsavedChanges {
  hasUnsavedChanges(): boolean;
}

/**
 * Confirms navigation away from a component with unsaved changes.
 * Returns true (allow) only when the component reports no pending edits.
 */
export const unsavedChangesGuard: CanDeactivateFn<UnsavedChanges> = (component) =>
  component.hasUnsavedChanges ? !component.hasUnsavedChanges() : true;

/**
 * Edit an existing DRAFT event (PUT /api/events/{id}, POST /api/events/{id}/publish).
 * Published events are immutable by API contract and show an explanatory state
 * instead of the form. Unsaved edits are protected by unsavedChangesGuard.
 */
@Component({
  selector: 'app-admin-event-edit',
  imports: [RouterLink, FormsModule, StatusBadge, StateBlock, ConfirmDialog, EventArtwork],
  template: `
    <header class="head">
      <div>
        <p class="eyebrow">Workspace</p>
        <h1>Edit event</h1>
        @if (event(); as ev) {
          <p class="meta num">{{ ev.title }}</p>
        }
      </div>
      <a class="meta back" routerLink="/admin/events">← All events</a>
    </header>

    @if (loading()) {
      <app-state-block kind="loading" [height]="220" />
    } @else if (notFound()) {
      <app-state-block
        kind="error"
        title="Event not found"
        message="This event may have been deleted, or the link is wrong."
        actionLabel="Back to all events"
        (action)="goToList()"
      />
    } @else if (event(); as ev) {
      @if (ev.status !== 'DRAFT') {
        <section class="panel locked" aria-live="polite">
          <app-status-badge kind="event" [status]="ev.status" />
          <h2>Published events can no longer be edited</h2>
          <p class="meta">
            Once an event is published its details and seat inventory are fixed, so the API only
            allows editing drafts. You can still manage its artwork.
          </p>
          <div class="actions">
            <a class="btn btn-primary" [routerLink]="['/events', ev.id]" target="_blank" rel="noopener">View public page ↗</a>
            <a class="btn btn-secondary" routerLink="/admin/events">Back to all events</a>
          </div>
        </section>
      } @else {
        <div class="editor">
          <form class="panel form" (ngSubmit)="save()" novalidate>
            <section class="form-section">
              <h2>Event details</h2>
              <div class="field">
                <label for="title">Title <span aria-hidden="true">*</span></label>
                <input id="title" name="title" type="text" [(ngModel)]="title" maxlength="200" required
                       [attr.aria-invalid]="titleInvalid()" aria-describedby="title-hint title-err" />
                <span id="title-hint" class="hint num" style="align-self: flex-end;">{{ title.length }}/200</span>
                @if (titleInvalid()) { <span id="title-err" class="error-text" role="alert">Title is required (max 200 characters).</span> }
              </div>
              <div class="field">
                <label for="date">Date and time <span aria-hidden="true">*</span></label>
                <input id="date" name="date" type="datetime-local" [(ngModel)]="date" required
                       [attr.aria-invalid]="dateInvalid()" aria-describedby="date-hint" />
                <span id="date-hint" class="hint">{{ timezoneLabel }} — stored exactly as entered, no timezone conversion.</span>
                @if (dateInvalid()) { <span class="error-text" role="alert">A date and time is required.</span> }
              </div>
              <div class="field">
                <label for="description">Description</label>
                <textarea id="description" name="description" [(ngModel)]="description" rows="6" maxlength="2000"></textarea>
                <span class="hint num" style="align-self: flex-end;">{{ description.length }}/2000</span>
              </div>
            </section>

            <section class="form-section">
              <h2>Publishing</h2>
              <p class="meta" style="margin-bottom: var(--space-4);">
                Saving keeps the event as a draft. Publishing makes it public immediately — this
                cannot be undone, and seat inventory is generated at that point.
              </p>
              @if (savedAt()) {
                <div class="banner banner-success" role="status">Changes saved.</div>
              }
              @if (saveError()) {
                <div class="banner banner-danger" role="alert">{{ saveError() }}</div>
              }
              @if (publishError()) {
                <div class="banner banner-danger" role="alert">{{ publishError() }}</div>
              }
              <div class="actions">
                <button class="btn btn-secondary" type="submit" [disabled]="saving()">
                  {{ saving() ? 'Saving…' : 'Save changes' }}
                </button>
                <button class="btn btn-primary" type="button" (click)="askPublish.set(true)" [disabled]="publishing()">
                  {{ publishing() ? 'Publishing…' : 'Publish event' }}
                </button>
                <a class="btn btn-ghost" routerLink="/admin/events">Close</a>
              </div>
            </section>
          </form>

          <aside class="preview" aria-label="Live preview">
            <p class="eyebrow" style="margin-bottom: var(--space-4);">Preview</p>
            <article class="preview-card">
              <app-event-artwork
                [eventId]="event()!.id"
                [title]="title || 'Untitled event'"
                [date]="event()!.date"
                [artworkUrl]="event()!.artworkUrl"
                [showDate]="false"
                [showTitle]="false"
              />
              <div class="preview-body">
                <h3>{{ title || 'Untitled event' }}</h3>
                <p class="meta num">{{ previewDateLabel() }}</p>
                @if (description) {
                  <p class="meta preview-desc">{{ description.slice(0, 140) }}{{ description.length > 140 ? '…' : '' }}</p>
                }
              </div>
            </article>
            <p class="meta preview-note">The artwork preview matches what customers will see once the draft is published.</p>
          </aside>
        </div>
      }
    }

    @if (askPublish()) {
      <app-confirm-dialog
        title="Publish this event?"
        message="Publishing makes the event public immediately and cannot be undone. Unsaved edits are not included — save first if needed."
        confirmLabel="Publish event"
        (confirmed)="onPublish($event)"
      />
    }
  `,
  styles: `
    .head { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--space-4); margin-bottom: var(--space-8); }
    .head h1 { margin-bottom: var(--space-1); }
    .back { text-decoration: none; }

    .locked { padding: var(--space-8); max-width: 640px; }
    .locked h2 { margin-top: var(--space-3); }
    .locked .actions { margin-top: var(--space-5); display: flex; gap: var(--space-3); flex-wrap: wrap; }

    .editor { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: var(--space-8); align-items: start; }
    .form { padding: var(--space-6); }
    .form-section + .form-section { margin-top: var(--space-8); padding-top: var(--space-6); border-top: 1px solid var(--line); }
    .form-section h2 { font-size: var(--fs-section); margin-bottom: var(--space-4); }
    .actions { display: flex; gap: var(--space-3); flex-wrap: wrap; }

    .preview { position: sticky; top: 88px; }
    .preview-card {
      background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-lg);
      overflow: hidden;
    }
    .preview-card app-event-artwork { display: block; }
    .preview-body { padding: var(--space-5); }
    .preview-body h3 { font-size: var(--fs-card-title); margin-bottom: var(--space-1); }
    .preview-desc { margin-top: var(--space-3); display: -webkit-box; -webkit-line-clamp: 4; line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
    .preview-note { margin-top: var(--space-4); }

    @media (max-width: 1023px) {
      .editor { grid-template-columns: minmax(0, 1fr); }
      .preview { position: static; order: -1; max-width: 420px; }
    }
  `,
})
export class AdminEventEditPage implements OnInit, UnsavedChanges {
  private readonly eventsApi = inject(EventsApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected goToList(): void {
    this.router.navigate(['/admin/events']);
  }

  protected readonly event = signal<EventResponse | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly saving = signal(false);
  protected readonly publishing = signal(false);
  protected readonly savedAt = signal(false);
  protected readonly saveError = signal('');
  protected readonly publishError = signal('');
  protected readonly askPublish = signal(false);
  protected readonly titleInvalid = signal(false);
  protected readonly dateInvalid = signal(false);
  protected readonly timezoneLabel = APP_CONFIG.timezoneLabel;

  protected title = '';
  protected date = '';
  protected description = '';

  private initial = { title: '', date: '', description: '' };

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('eventId');
    if (!id) {
      this.notFound.set(true);
      this.loading.set(false);
      return;
    }
    this.eventsApi.get(id).subscribe({
      next: (ev) => {
        this.event.set(ev);
        if (ev.status === 'DRAFT') {
          this.title = ev.title;
          this.date = this.toInputDate(ev.date);
          this.description = ev.description ?? '';
          this.initial = { title: this.title, date: this.date, description: this.description };
        }
        this.loading.set(false);
      },
      error: () => {
        this.notFound.set(true);
        this.loading.set(false);
      },
    });
  }

  /** Checked by unsavedChangesGuard before any in-app navigation away. */
  hasUnsavedChanges(): boolean {
    return (
      !!this.event() &&
      this.event()!.status === 'DRAFT' &&
      (this.title !== this.initial.title ||
        this.date !== this.initial.date ||
        this.description !== this.initial.description)
    );
  }

  private valid(): boolean {
    this.titleInvalid.set(!this.title.trim() || this.title.trim().length > 200);
    this.dateInvalid.set(!this.date);
    return !this.titleInvalid() && !this.dateInvalid();
  }

  protected save(): void {
    if (!this.valid() || this.saving()) return;
    const ev = this.event();
    if (!ev) return;
    this.saving.set(true);
    this.saveError.set('');
    this.savedAt.set(false);
    this.eventsApi.update(ev.id, this.body()).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.event.set(updated);
        this.initial = { title: this.title, date: this.date, description: this.description };
        this.savedAt.set(true);
      },
      error: (err) => {
        this.saving.set(false);
        this.saveError.set(this.errMsg(err, 'The changes could not be saved.'));
      },
    });
  }

  protected onPublish(confirmed: boolean): void {
    this.askPublish.set(false);
    const ev = this.event();
    if (!confirmed || !ev || this.publishing()) return;
    if (this.hasUnsavedChanges()) {
      this.publishError.set('There are unsaved changes — save them first, then publish.');
      return;
    }
    this.publishing.set(true);
    this.publishError.set('');
    this.eventsApi.publish(ev.id).subscribe({
      next: (updated) => {
        this.publishing.set(false);
        this.event.set(updated);
      },
      error: (err) => {
        this.publishing.set(false);
        this.publishError.set(
          err.status === 503
            ? 'Publishing failed because seat provisioning is unavailable. The draft was kept.'
            : this.errMsg(err, 'Publishing failed. The draft was kept — retry when ready.'),
        );
      },
    });
  }

  private body() {
    return {
      title: this.title.trim(),
      description: this.description.trim() || null,
      date: this.toApiDate(this.date),
    };
  }

  /** ISO datetime → datetime-local value (yyyy-MM-ddTHH:mm). */
  private toInputDate(iso: string): string {
    return iso.slice(0, 16);
  }

  /** datetime-local value → ISO with seconds, matching the create form. */
  private toApiDate(local: string): string {
    return local.length === 16 ? `${local}:00` : local;
  }

  protected previewDateLabel(): string {
    return this.date ? formatEventDateShort(this.toApiDate(this.date)) : formatEventDateTime(this.event()?.date ?? '');
  }

  private errMsg(err: { status?: number }, fallback: string): string {
    if (err.status === 400) return 'Check the fields — the server rejected the values.';
    if (err.status === 401 || err.status === 403) return 'Your session may have expired. Sign in again.';
    return fallback;
  }
}
