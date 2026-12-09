import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HttpEventType } from '@angular/common/http';
import { EventsApi } from '../../core/api/events.api';
import { EventResponse } from '../../core/models';
import { APP_CONFIG } from '../../core/config';
import { formatEventDateTime, formatEventDateShort } from '../../core/format';
import { StatusBadge } from '../../shared/status-badge';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { EventArtwork } from '../../shared/event-artwork';

const ACCEPTED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const ACCEPTED_EXT = /\.(png|jpe?g|webp)$/i;
const MAX_BYTES = 5 * 1024 * 1024;

/** Magic-byte sniffing — never trust the extension alone (mirrors the backend). */
function sniffImage(file: Blob): Promise<boolean> {
  return file
    .slice(0, 12)
    .arrayBuffer()
    .then((buf) => {
      const b = new Uint8Array(buf);
      const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
      if (b.length >= 8 && b[0] === 0x89 && ascii(1, 4) === 'PNG') return true; // PNG
      if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return true; // JPEG
      if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return true; // WebP
      return false;
    })
    .catch(() => false);
}

/**
 * Create → publish in one session. If publishing fails (or is skipped), the
 * draft is kept and can be reopened later from the admin events list via
 * /admin/events/:id/edit.
 * Right rail shows a live preview built from the selected cover image, or the
 * same generative artwork the public site will use.
 */
@Component({
  selector: 'app-admin-event-new',
  imports: [RouterLink, FormsModule, StatusBadge, ConfirmDialog, EventArtwork],
  template: `
    <header class="head">
      <div>
        <p class="eyebrow">Workspace</p>
        <h1>Create event</h1>
      </div>
      <a class="meta back" routerLink="/admin/events">← All events</a>
    </header>

    @if (result(); as r) {
      <section class="panel result" aria-live="polite">
        @if (r.status === 'PUBLISHED') {
          <div class="result-head">
            <app-status-badge kind="event" status="PUBLISHED" />
            <h2>{{ r.title }}</h2>
            <p class="meta num">{{ dateLabel(r.date) }}</p>
          </div>
          <p class="meta">Seats and prices were generated automatically at publish. You can adjust available seat prices and the description any time from the event editor.</p>
          @if (uploadingArtwork()) {
            <p class="meta" role="status" aria-live="polite" style="margin-top: var(--space-3);">Uploading cover image…</p>
          }
          @if (artworkError()) {
            <div class="banner banner-danger" role="alert" style="margin-top: var(--space-4);">
              {{ artworkError() }}
            </div>
            <div class="actions" style="margin-top: var(--space-3);">
              <button class="btn btn-secondary" type="button" (click)="retryArtwork()">Retry artwork upload</button>
            </div>
          }
          <div class="actions">
            <a class="btn btn-primary" [routerLink]="['/events', r.id]" target="_blank" rel="noopener">View public page ↗</a>
            <a class="btn btn-secondary" [routerLink]="['/admin/events', r.id, 'edit']">Edit description & prices</a>
          </div>
        } @else {
          <div class="result-head">
            <app-status-badge kind="event" status="DRAFT" />
            <h2>Draft saved — {{ r.title }}</h2>
          </div>
          <p class="meta">If you leave a draft unpublished, it stays in your events list — reopen it any time to edit or publish.</p>
          <div class="actions">
            <button class="btn btn-primary" type="button" (click)="publish()" [disabled]="publishing()">
              {{ publishing() ? 'Publishing…' : 'Publish event' }}
            </button>
            <a class="btn btn-secondary" [routerLink]="['/admin/events', r.id, 'edit']">Edit draft</a>
            <button class="btn btn-danger" type="button" (click)="askDelete.set(true)">Delete draft</button>
          </div>
          @if (publishError()) {
            <div class="banner banner-danger" role="alert" style="margin-top: var(--space-4);">
              {{ publishError() }} The draft is retained — you can retry.
            </div>
          }
          @if (uploadingArtwork()) {
            <p class="meta" role="status" aria-live="polite" style="margin-top: var(--space-3);">Uploading cover image…</p>
          }
          @if (artworkError()) {
            <div class="banner banner-danger" role="alert" style="margin-top: var(--space-4);">
              {{ artworkError() }}
            </div>
            <div class="actions" style="margin-top: var(--space-3);">
              <button class="btn btn-secondary" type="button" (click)="retryArtwork()">Retry artwork upload</button>
            </div>
          }
        }
      </section>
    } @else {
      <div class="editor">
        <form class="panel form" (ngSubmit)="saveAndPublish()" novalidate>
          <section class="form-section">
            <h2>Event details</h2>
            <div class="field">
              <label for="title">Title <span aria-hidden="true">*</span></label>
              <input id="title" name="title" type="text" [(ngModel)]="title" maxlength="200" required
                     placeholder="e.g. Late Night Jazz Quartet"
                     [attr.aria-invalid]="titleInvalid()" aria-describedby="title-hint title-err" />
              <span id="title-hint" class="hint num" style="align-self: flex-end;">{{ title.length }}/200</span>
              @if (titleInvalid()) { <span id="title-err" class="error-text" role="alert">Title is required (max 200 characters).</span> }
            </div>
            <div class="field">
              <label for="date">Date and time <span aria-hidden="true">*</span></label>
              <input id="date" name="date" type="datetime-local" [(ngModel)]="date" required
                     [min]="minLocal()" [attr.aria-invalid]="dateInvalid()" aria-describedby="date-hint" />
              <span id="date-hint" class="hint">Stored exactly as entered — no timezone conversion.</span>
              @if (dateInvalid()) {
                <span class="error-text" role="alert">
                  @if (date && isPastLocal(date)) { The event date must be in the future. }
                  @else { A date and time is required. }
                </span>
              }
            </div>
            <div class="field">
              <label for="description">Description</label>
              <textarea id="description" name="description" [(ngModel)]="description" rows="6" maxlength="2000"
                        placeholder="What should attendees know? Line breaks are preserved."></textarea>
              <span class="hint num" style="align-self: flex-end;">{{ description.length }}/2000</span>
            </div>
            <div class="field">
              <label for="cover">Cover image</label>
              <div class="cover-controls">
                <label class="btn btn-secondary file-btn">
                  {{ selectedFile() ? 'Change image' : 'Choose image' }}
                  <input id="cover" type="file"
                         accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                         (change)="onFile($event)" hidden />
                </label>
                @if (selectedFile()) {
                  <button type="button" class="btn btn-quiet" (click)="clearFile()">Remove</button>
                }
              </div>
              <span class="hint">Optional · PNG, JPEG or WebP · max 5 MB.</span>
              @if (selectedFile(); as f) {
                <span class="hint num">{{ f.name }} · {{ (f.size / 1024).toFixed(0) }} KB</span>
              }
              @if (imageError()) { <span class="error-text" role="alert">{{ imageError() }}</span> }
            </div>
          </section>

          <section class="form-section">
            <h2>Publishing</h2>
            <ul class="publish-facts">
              <li>Publishing puts the event on the public site immediately.</li>
              <li>Seat inventory is generated automatically — sections, labels and prices aren't chosen here.</li>
              <li>Drafts stay in your events list — reopen and edit them any time before publishing.</li>
            </ul>
            @if (saveError()) {
              <div class="banner banner-danger" role="alert">{{ saveError() }}</div>
            }
            <div class="actions">
              <button class="btn btn-primary" type="submit" [disabled]="saving()">
                {{ saving() ? 'Publishing…' : 'Publish event' }}
              </button>
              <a class="btn btn-ghost" routerLink="/admin/events">Cancel</a>
            </div>
          </section>
        </form>

        <aside class="preview" aria-label="Live preview">
          <p class="eyebrow" style="margin-bottom: var(--space-4);">Preview</p>
          <article class="preview-card">
            <app-event-artwork
              [eventId]="previewId()"
              [title]="title || 'Untitled event'"
              [date]="previewDate()"
              [artworkUrl]="previewObjectUrl()"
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
          <p class="meta preview-note">{{ selectedFile() ? 'This is your selected cover image.' : 'No cover image selected — the poster matches the event title theme.' }}</p>
        </aside>
      </div>
    }

    @if (askDelete()) {
      <app-confirm-dialog
        title="Delete this draft?"
        message="The draft will be permanently deleted. This cannot be undone."
        confirmLabel="Delete draft"
        [danger]="true"
        (confirmed)="onDelete($event)"
      />
    }
  `,
  styles: `
    .head { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--space-4); margin-bottom: var(--space-8); }
    .head h1 { margin-bottom: var(--space-1); }
    .back { text-decoration: none; }

    .editor { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: var(--space-8); align-items: start; }
    .form { padding: var(--space-6); }
    .form-section + .form-section { margin-top: var(--space-8); padding-top: var(--space-6); border-top: 1px solid var(--line); }
    .form-section h2 { font-size: var(--fs-section); margin-bottom: var(--space-4); }
    .section-note { margin-bottom: var(--space-5); }
    .publish-facts {
      list-style: none; margin: 0 0 var(--space-5); padding: 0;
      display: flex; flex-direction: column; gap: var(--space-2);
      font-size: var(--fs-secondary); color: var(--ink-dim);
    }
    .publish-facts li { position: relative; padding-left: var(--space-5); line-height: 1.5; }
    .publish-facts li::before {
      content: ''; position: absolute; left: 0; top: 9px;
      width: 6px; height: 6px; border-radius: 50%;
      background: var(--signal); opacity: 0.7;
    }
    .actions { display: flex; gap: var(--space-3); flex-wrap: wrap; }
    .cover-controls { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
    .file-btn { cursor: pointer; display: inline-flex; align-items: center; }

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

    .result { padding: var(--space-8); max-width: 640px; }
    .result-head { margin-bottom: var(--space-3); }
    .result-head h2 { margin-top: var(--space-2); }
    .result .actions { margin-top: var(--space-5); }

    @media (max-width: 1023px) {
      .editor { grid-template-columns: minmax(0, 1fr); }
      .preview { position: static; order: -1; max-width: 420px; }
    }
  `,
})
export class AdminEventNewPage implements OnInit, OnDestroy {
  private readonly eventsApi = inject(EventsApi);

  protected title = '';
  protected date = '';
  protected description = '';
  protected readonly result = signal<EventResponse | null>(null);
  protected readonly saving = signal(false);
  protected readonly publishing = signal(false);
  protected readonly saveError = signal('');
  protected readonly publishError = signal('');
  protected readonly askDelete = signal(false);
  protected readonly titleInvalid = signal(false);
  protected readonly dateInvalid = signal(false);

  // ---- cover image ----
  protected readonly selectedFile = signal<File | null>(null);
  protected readonly previewObjectUrl = signal<string | null>(null);
  protected readonly imageError = signal('');
  protected readonly uploadingArtwork = signal(false);
  protected readonly artworkError = signal('');
  private objectUrl: string | null = null;

  private beforeUnload = (e: BeforeUnloadEvent) => {
    const r = this.result();
    if (r && r.status === 'DRAFT') e.preventDefault();
  };

  ngOnInit(): void {
    window.addEventListener('beforeunload', this.beforeUnload);
  }

  ngOnDestroy(): void {
    window.removeEventListener('beforeunload', this.beforeUnload);
    this.revokePreview();
  }

  // ---- cover image handling ----

  protected async onFile(event: Event): Promise<void> {
    this.imageError.set('');
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;

    if (!ACCEPTED_TYPES.has(file.type) && !ACCEPTED_EXT.test(file.name)) {
      this.imageError.set('Choose a PNG, JPEG or WebP image.');
      return;
    }
    if (file.size > MAX_BYTES) {
      this.imageError.set('The image must be 5 MB or smaller.');
      return;
    }
    const magicOk = await sniffImage(file);
    if (!magicOk) {
      this.imageError.set('This file is not a valid PNG, JPEG or WebP image.');
      return;
    }
    this.revokePreview();
    this.objectUrl = URL.createObjectURL(file);
    this.previewObjectUrl.set(this.objectUrl);
    this.selectedFile.set(file);
  }

  protected clearFile(): void {
    this.revokePreview();
    this.previewObjectUrl.set(null);
    this.selectedFile.set(null);
    this.imageError.set('');
  }

  private revokePreview(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }

  /** Stable pseudo-id so the preview artwork doesn't reshuffle while typing. */
  protected readonly previewId = () => 'preview-' + (this.title.trim() || 'new');
  protected readonly previewDate = () => (this.date ? this.toApiDate(this.date) : '2027-01-01T20:00:00');
  protected readonly previewDateLabel = () =>
    this.date ? formatEventDateShort(this.previewDate()) : 'Pick a date & time';

  /** Local-timezone lower bound for the datetime-local picker (current minute). */
  protected minLocal(): string {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  protected isPastLocal(local: string): boolean {
    if (!local) return false;
    return new Date(local).getTime() < Date.now();
  }

  private valid(): boolean {
    this.titleInvalid.set(!this.title.trim() || this.title.trim().length > 200);
    this.dateInvalid.set(!this.date || this.isPastLocal(this.date));
    return !this.titleInvalid() && !this.dateInvalid();
  }

  private body() {
    return {
      title: this.title.trim(),
      description: this.description.trim() || null,
      date: this.toApiDate(this.date),
    };
  }

  private toApiDate(local: string): string {
    return local.length === 16 ? `${local}:00` : local;
  }

  protected saveAndPublish(): void {
    if (!this.valid() || this.saving()) return;
    this.saving.set(true);
    this.saveError.set('');
    this.eventsApi.create(this.body()).subscribe({
      next: (ev) => {
        this.result.set(ev);
        this.saving.set(false);
        if (this.selectedFile()) {
          // Artwork first, then publish — the cover belongs to the created event.
          this.uploadArtworkFor(ev.id);
        } else if (ev.status === 'DRAFT') {
          this.publish();
        }
      },
      error: (err) => {
        this.saving.set(false);
        this.saveError.set(this.errMsg(err, 'The event could not be created.'));
      },
    });
  }

  /**
   * Upload the selected cover for an already-created event. Called from the
   * submit chain and from the retry button — it never creates a new event.
   */
  protected retryArtwork(): void {
    const r = this.result();
    if (!r) return;
    this.artworkError.set('');
    this.uploadArtworkFor(r.id);
  }

  private uploadArtworkFor(id: string): void {
    const file = this.selectedFile();
    if (!file) return;
    this.uploadingArtwork.set(true);
    this.eventsApi.uploadArtwork(id, file).subscribe({
      next: (e) => {
        if (e.type === HttpEventType.Response) {
          this.uploadingArtwork.set(false);
          this.clearFile();
          const r = this.result();
          if (r && r.status === 'DRAFT') this.publish();
        }
      },
      error: () => {
        this.uploadingArtwork.set(false);
        this.artworkError.set(
          'The event was created, but the artwork upload failed. You can retry — the event will not be duplicated.',
        );
      },
    });
  }

  protected publish(): void {
    const r = this.result();
    if (!r || this.publishing()) return;
    this.publishing.set(true);
    this.publishError.set('');
    this.eventsApi.publish(r.id).subscribe({
      next: (ev) => {
        this.publishing.set(false);
        this.result.set(ev);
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

  protected onDelete(confirmed: boolean): void {
    this.askDelete.set(false);
    const r = this.result();
    if (!confirmed || !r) return;
    this.eventsApi.remove(r.id).subscribe({
      next: () => this.result.set(null),
      error: () => this.publishError.set('The draft could not be deleted.'),
    });
  }

  private errMsg(err: { status?: number }, fallback: string): string {
    if (err.status === 400) return 'Check the fields — the server rejected the values.';
    if (err.status === 401 || err.status === 403) return 'Your session may have expired. Sign in again.';
    return fallback;
  }

  protected dateLabel = formatEventDateTime;
}
