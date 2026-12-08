import { Component, ElementRef, OnDestroy, OnInit, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { HttpEventType } from '@angular/common/http';
import { EventsApi } from '../../core/api/events.api';
import { EventResponse } from '../../core/models';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { EventArtwork } from '../../shared/event-artwork';

const ACCEPTED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const ACCEPTED_EXT = /\.(png|jpe?g|webp)$/i;
const MAX_BYTES = 5 * 1024 * 1024;

type Phase = 'pick' | 'confirm' | 'uploading' | 'removing';

/**
 * Admin artwork manager: pick → validate → preview → upload with progress →
 * done, plus safe removal. All rules mirror the backend
 * (PNG/JPEG/WebP, ≤ 5 MB); the server re-validates regardless.
 */
@Component({
  selector: 'app-artwork-dialog',
  imports: [ConfirmDialog, EventArtwork],
  template: `
    <dialog #dlg class="art" (cancel)="onCancel($event)" aria-labelledby="art-title">
      <header class="art-head">
        <div>
          <p class="eyebrow">Artwork</p>
          <h2 id="art-title" class="art-title">{{ event().title }}</h2>
        </div>
        <button type="button" class="icon-btn" (click)="close()" aria-label="Close artwork manager">✕</button>
      </header>

      <div class="art-body">
        <div class="art-preview">
          <app-event-artwork
            [eventId]="event().id"
            [title]="event().title"
            [date]="event().date"
            [artworkUrl]="previewUrl() ?? event().artworkUrl"
            variant="poster"
            [showTitle]="true"
          />
          <p class="meta preview-caption">
            {{ previewUrl() ? 'Selected file preview' : hasArtwork() ? 'Current artwork' : 'Theme artwork (fallback)' }}
          </p>
        </div>

        @if (phase() === 'uploading' || phase() === 'removing') {
          <div class="progress" role="status" aria-live="polite">
            <div class="progress-track">
              <div class="progress-fill" [style.width.%]="progress()"></div>
            </div>
            <p class="meta">{{ phase() === 'removing' ? 'Removing artwork…' : 'Uploading… ' + progress() + '%' }}</p>
          </div>
        } @else {
          <div class="field">
            <label class="btn btn-secondary file-btn">
              Choose image
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                (change)="onFile($event)"
                hidden
              />
            </label>
            <p class="meta">PNG, JPEG or WebP · max 5 MB</p>
          </div>

          @if (selectedName(); as name) {
            <p class="meta selected">{{ name }} · {{ sizeLabel() }}</p>
          }

          @if (phase() === 'confirm') {
            <p class="banner banner-warn" role="alert">
              This event already has artwork. Uploading replaces it — the previous image is removed.
            </p>
            <div class="actions">
              <button type="button" class="btn btn-primary" (click)="startUpload()">Replace artwork</button>
              <button type="button" class="btn btn-quiet" (click)="reset()">Choose another</button>
            </div>
          } @else {
            <div class="actions">
              @if (selectedFile() && phase() === 'pick') {
                <button type="button" class="btn btn-primary" (click)="beginUpload()">Upload artwork</button>
              }
              @if (hasArtwork()) {
                <button type="button" class="btn btn-quiet danger" (click)="askRemove.set(true)">Remove artwork</button>
              }
            </div>
          }
        }

        @if (error(); as err) {
          <p class="banner banner-error" role="alert">{{ err }}</p>
        }
      </div>
    </dialog>

    @if (askRemove()) {
      <app-confirm-dialog
        title="Remove artwork?"
        message="The custom artwork will be deleted and the event will fall back to theme artwork."
        confirmLabel="Remove"
        [danger]="true"
        (confirmed)="onRemoveConfirm($event)"
      />
    }
  `,
  styles: `
    .art {
      border: 1px solid var(--line-strong);
      border-radius: var(--radius-lg);
      padding: 0;
      max-width: 560px;
      width: calc(100% - 32px);
      background: var(--surface);
      color: var(--ink);
      box-shadow: var(--shadow-overlay);
    }
    .art::backdrop { background: rgba(10, 9, 12, 0.6); backdrop-filter: blur(4px); }
    .art-head {
      display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-4);
      padding: var(--space-5) var(--space-6) 0;
    }
    .art-title {
      font-family: var(--font-display); font-size: var(--fs-section);
      margin-top: var(--space-1);
      display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2;
      -webkit-box-orient: vertical; overflow: hidden;
    }
    .icon-btn {
      border: 0; background: transparent; color: var(--ink-dim);
      font-size: 16px; cursor: pointer; padding: var(--space-2);
      border-radius: var(--radius-sm); line-height: 1;
    }
    .icon-btn:hover { color: var(--ink); background: var(--surface-2); }
    .art-body { padding: var(--space-5) var(--space-6) var(--space-6); display: flex; flex-direction: column; gap: var(--space-4); }
    .art-preview app-event-artwork { display: block; }
    .preview-caption { margin-top: var(--space-2); }
    .field { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
    .file-btn { cursor: pointer; display: inline-flex; align-items: center; }
    .selected { word-break: break-all; }
    .actions { display: flex; gap: var(--space-3); flex-wrap: wrap; }
    .danger { color: var(--danger, #bb3a3a); }
    .progress { display: flex; flex-direction: column; gap: var(--space-2); }
    .progress-track { height: 6px; border-radius: 999px; background: var(--surface-2); overflow: hidden; }
    .progress-fill { height: 100%; background: var(--signal); border-radius: 999px; transition: width var(--motion-fast) var(--ease-out); }
    .banner { padding: var(--space-3) var(--space-4); border-radius: var(--radius-md); font-size: var(--fs-secondary); }
    .banner-warn { background: var(--warning-dim); border: 1px solid rgba(147, 95, 0, 0.3); color: var(--ink); }
    .banner-error { background: var(--danger-dim); border: 1px solid rgba(187, 58, 58, 0.3); color: var(--ink); }
  `,
})
export class ArtworkDialog implements OnInit, OnDestroy {
  readonly event = input.required<EventResponse>();
  readonly changed = output<EventResponse>();
  readonly closed = output<void>();

  private readonly eventsApi = inject(EventsApi);
  private readonly dlg = viewChild<ElementRef<HTMLDialogElement>>('dlg');

  protected readonly phase = signal<Phase>('pick');
  protected readonly progress = signal(0);
  protected readonly error = signal<string | null>(null);
  protected readonly selectedFile = signal<File | null>(null);
  protected readonly previewUrl = signal<string | null>(null);

  protected readonly hasArtwork = computed(() => !!this.event().artworkUrl);
  protected readonly selectedName = computed(() => this.selectedFile()?.name ?? null);
  protected readonly sizeLabel = computed(() => {
    const f = this.selectedFile();
    return f ? `${(f.size / 1024).toFixed(0)} KB` : '';
  });

  private objectUrl: string | null = null;

  ngOnInit(): void {
    this.dlg()?.nativeElement?.showModal();
  }

  ngOnDestroy(): void {
    this.revokePreview();
  }

  protected onCancel(event: Event): void {
    event.preventDefault();
    this.close();
  }

  protected close(): void {
    this.revokePreview();
    this.previewUrl.set(null);
    this.dlg()?.nativeElement?.close();
    this.closed.emit();
  }

  protected onFile(event: Event): void {
    this.error.set(null);
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    this.revokePreview();
    this.selectedFile.set(null);
    this.previewUrl.set(null);
    this.phase.set('pick');
    if (!file) return;

    const typeOk = ACCEPTED_TYPES.has(file.type) || ACCEPTED_EXT.test(file.name);
    if (!typeOk) {
      this.error.set('Choose a PNG, JPEG or WebP image.');
      return;
    }
    if (file.size > MAX_BYTES) {
      this.error.set('Artwork must be 5 MB or smaller.');
      return;
    }
    this.objectUrl = URL.createObjectURL(file);
    this.previewUrl.set(this.objectUrl);
    this.selectedFile.set(file);
  }

  protected beginUpload(): void {
    if (!this.selectedFile()) return;
    this.phase.set(this.hasArtwork() ? 'confirm' : 'uploading');
    if (this.phase() === 'uploading') this.startUpload();
  }

  protected startUpload(): void {
    const file = this.selectedFile();
    if (!file) return;
    this.phase.set('uploading');
    this.progress.set(0);
    this.error.set(null);
    this.eventsApi.uploadArtwork(this.event().id, file).subscribe({
      next: (ev) => {
        if (ev.type === HttpEventType.UploadProgress && ev.total) {
          this.progress.set(Math.round((ev.loaded / ev.total) * 100));
        } else if (ev.type === HttpEventType.Response && ev.body) {
          this.finish(ev.body);
        }
      },
      error: (err) => {
        this.phase.set('pick');
        this.error.set(err?.error?.detail || 'Upload failed. Check the file and try again.');
      },
    });
  }

  protected reset(): void {
    this.phase.set('pick');
    this.revokePreview();
    this.previewUrl.set(null);
    this.selectedFile.set(null);
  }

  protected askRemove = signal(false);

  protected onRemoveConfirm(confirmed: boolean): void {
    this.askRemove.set(false);
    if (!confirmed) return;
    this.phase.set('removing');
    this.error.set(null);
    this.eventsApi.removeArtwork(this.event().id).subscribe({
      next: (updated) => this.finish(updated),
      error: () => {
        this.phase.set('pick');
        this.error.set('Could not remove artwork. Try again.');
      },
    });
  }

  private finish(updated: EventResponse): void {
    this.revokePreview();
    this.changed.emit({ ...updated, artworkUrl: this.cacheBusted(updated.artworkUrl) });
    this.close();
  }

  /** Cache-bust the artwork URL so <img> refetches immediately after upload. */
  private cacheBusted(url: string | null | undefined): string | null {
    if (!url) return null;
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}t=${Date.now()}`;
  }

  private revokePreview(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }
}
