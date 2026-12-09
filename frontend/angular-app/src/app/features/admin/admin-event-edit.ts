import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink, CanDeactivateFn } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { EventsApi } from '../../core/api/events.api';
import { SeatsApi } from '../../core/api/seats.api';
import { EventResponse, SeatResponse } from '../../core/models';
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
      @if (ev.status !== 'DRAFT' && ev.status !== 'PUBLISHED') {
        <section class="panel locked" aria-live="polite">
          <app-status-badge kind="event" [status]="ev.status" />
          <h2>This event cannot be edited</h2>
          <div class="actions">
            <a class="btn btn-primary" [routerLink]="['/events', ev.id]" target="_blank" rel="noopener">View public page ↗</a>
            <a class="btn btn-secondary" routerLink="/admin/events">Back to all events</a>
          </div>
        </section>
      } @else if (ev.status === 'PUBLISHED') {
        <div class="editor">
          <div class="col-form">
            <form class="panel form" (ngSubmit)="savePublishedDescription()" novalidate>
              <section class="form-section">
                <h2>Event details</h2>
                <p class="meta" style="margin-bottom: var(--space-4);">
                  Published events keep their title, date and existing bookings. The description
                  below can still be corrected.
                </p>
                <div class="field">
                  <label for="title">Title</label>
                  <input id="title" name="title" type="text" [value]="ev.title" disabled readonly />
                  <span class="hint">Fixed after publish.</span>
                </div>
                <div class="field">
                  <label for="date">Date and time</label>
                  <input id="date" name="date" type="datetime-local" [value]="toInputDate(ev.date)" disabled readonly />
                  <span class="hint">Date and time are fixed after publish.</span>
                </div>
                <div class="field">
                  <label for="description">Description</label>
                  <textarea id="description" name="description" [(ngModel)]="publishedDescription" rows="6" maxlength="2000"></textarea>
                  <span class="hint num" style="align-self: flex-end;">{{ publishedDescription.length }}/2000</span>
                </div>
              </section>
              <section class="form-section">
                <h2>Saving</h2>
                @if (savedAt()) {
                  <div class="banner banner-success" role="status">Changes saved.</div>
                }
                @if (saveError()) {
                  <div class="banner banner-danger" role="alert">{{ saveError() }}</div>
                }
                <div class="actions">
                  <button class="btn btn-primary" type="submit" [disabled]="saving()">
                    {{ saving() ? 'Saving…' : 'Save description' }}
                  </button>
                  <a class="btn btn-ghost" routerLink="/admin/events">Close</a>
                </div>
              </section>
            </form>

            <section class="panel form" style="margin-top: var(--space-6);">
              <h2>Seat prices</h2>
              <p class="meta" style="margin-bottom: var(--space-4);">
                Change the price of seats that are still available. Held and sold seats keep the
                price their booking was made with.
              </p>
              @if (seatsLoading()) {
                <app-state-block kind="loading" [height]="160" />
              } @else if (seatError()) {
                <div class="banner banner-danger" role="alert">{{ seatError() }}</div>
                <button class="btn btn-secondary btn-sm" type="button" (click)="loadSeats()">Retry</button>
              } @else {
                <div class="price-rows" role="group" aria-label="Seat prices">
                  @for (row of seatRows(); track row.label) {
                    <div class="price-row">
                      <span class="num seat-label">{{ row.label }}</span>
                      <span class="meta">{{ row.statusLabel }}</span>
                      @if (row.editable) {
                        <input
                          class="price-input num"
                          [attr.aria-label]="'Price for seat ' + row.label"
                          type="number" min="0" step="0.01"
                          [ngModel]="row.priceInput"
                          (ngModelChange)="setPriceInput(row.label, $event)"
                        />
                      } @else {
                        <span class="num price-fixed">{{ row.priceInput }}</span>
                      }
                    </div>
                  }
                </div>
                @if (priceSaved()) {
                  <div class="banner banner-success" role="status">Seat prices updated.</div>
                }
                @if (priceError()) {
                  <div class="banner banner-danger" role="alert">{{ priceError() }}</div>
                }
                <div class="actions" style="margin-top: var(--space-4);">
                  <button class="btn btn-primary" type="button" (click)="savePrices()" [disabled]="savingPrices()">
                    {{ savingPrices() ? 'Saving…' : 'Save price changes' }}
                  </button>
                </div>
              }
            </section>
          </div>

          <aside class="preview" aria-label="Live preview">
            <p class="eyebrow" style="margin-bottom: var(--space-4);">Preview</p>
            <article class="preview-card">
              <app-event-artwork
                [eventId]="ev.id"
                [title]="ev.title"
                [date]="ev.date"
                [artworkUrl]="ev.artworkUrl"
                [showDate]="false"
                [showTitle]="false"
              />
              <div class="preview-body">
                <h3>{{ ev.title }}</h3>
                <p class="meta num">{{ formatEventDateTimeStr(ev.date) }}</p>
                @if (publishedDescription) {
                  <p class="meta preview-desc">{{ publishedDescription.slice(0, 140) }}{{ publishedDescription.length > 140 ? '…' : '' }}</p>
                }
              </div>
            </article>
          </aside>
        </div>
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
    .col-form { min-width: 0; }

    .price-rows { display: flex; flex-direction: column; gap: var(--space-2); max-height: 420px; overflow-y: auto; padding-right: var(--space-2); }
    .price-row {
      display: grid; grid-template-columns: 56px 1fr 120px; align-items: center; gap: var(--space-3);
      padding: var(--space-1) 0; border-bottom: 1px solid var(--line);
    }
    .price-row:last-child { border-bottom: 0; }
    .seat-label { font-weight: 600; }
    .price-input {
      font-family: var(--font-mono); font-size: var(--fs-secondary);
      border: 1px solid var(--line-strong); border-radius: var(--radius-sm);
      padding: var(--space-1) var(--space-2); color: var(--ink); background: var(--surface);
    }
    .price-input:focus { outline: none; border-color: var(--signal-edge); box-shadow: 0 0 0 3px var(--signal-dim); }
    .price-fixed { color: var(--ink-faint); }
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

  protected title = '';
  protected date = '';
  protected description = '';

  private initial = { title: '', date: '', description: '' };

  // Published-event editing: description + AVAILABLE seat prices.
  protected publishedDescription = '';
  private publishedInitial = '';
  protected readonly seatsLoading = signal(false);
  protected readonly seatError = signal('');
  protected readonly savingPrices = signal(false);
  protected readonly priceSaved = signal(false);
  protected readonly priceError = signal('');
  private readonly seatsApi = inject(SeatsApi);
  private readonly seatRowsSignal = signal<SeatResponse[]>([]);
  private readonly priceInputs = signal<Record<string, string>>({});

  /** Seat map rows with editable price inputs for AVAILABLE seats only. */
  protected readonly seatRows = computed(() => {
    const inputs = this.priceInputs();
    return this.seatRowsSignal().map((s) => ({
      label: s.label,
      statusLabel: s.status === 'AVAILABLE' ? 'Available' : s.status === 'HELD' ? 'Held' : 'Sold',
      editable: s.status === 'AVAILABLE',
      priceInput: inputs[s.label] ?? this.centsToUnits(s.priceCents),
      priceCents: s.priceCents,
      status: s.status,
    }));
  });

  protected loadSeats(): void {
    const ev = this.event();
    if (!ev) return;
    this.seatsLoading.set(true);
    this.seatError.set('');
    this.seatsApi.list(ev.id).subscribe({
      next: (seats) => {
        this.seatRowsSignal.set(seats);
        this.priceInputs.set({});
        this.seatsLoading.set(false);
      },
      error: () => {
        this.seatsLoading.set(false);
        this.seatError.set('Seat data could not be loaded.');
      },
    });
  }

  protected setPriceInput(label: string, value: string | number): void {
    this.priceInputs.update((m) => ({ ...m, [label]: String(value) }));
  }

  protected savePrices(): void {
    const ev = this.event();
    if (!ev || this.savingPrices()) return;
    const changes: { label: string; priceCents: number }[] = [];
    for (const row of this.seatRows()) {
      const raw = this.priceInputs()[row.label];
      if (raw === undefined || !row.editable) continue;
      const units = Number(raw);
      if (!Number.isFinite(units) || units < 0) {
        this.priceError.set(`Price for seat ${row.label} must be a non-negative number.`);
        return;
      }
      const cents = Math.round(units * 100);
      if (cents !== row.priceCents) changes.push({ label: row.label, priceCents: cents });
    }
    if (changes.length === 0) {
      this.priceSaved.set(false);
      this.priceError.set('');
      return;
    }
    this.savingPrices.set(true);
    this.priceError.set('');
    this.priceSaved.set(false);
    this.eventsApi.setSeatPrices(ev.id, changes).subscribe({
      next: (res) => {
        this.savingPrices.set(false);
        if (res.unknownLabels.length > 0) {
          this.priceError.set(`Some seats were not found: ${res.unknownLabels.join(', ')}.`);
        }
        this.priceSaved.set(res.unknownLabels.length === 0);
        this.loadSeats();
      },
      error: (err) => {
        this.savingPrices.set(false);
        this.priceError.set(
          err.status === 503 || err.status === 0
            ? 'The seat service is unavailable right now. Try again shortly.'
            : this.errMsg(err, 'The price changes could not be saved.'),
        );
      },
    });
  }

  protected savePublishedDescription(): void {
    const ev = this.event();
    if (!ev || this.saving()) return;
    this.saving.set(true);
    this.saveError.set('');
    this.savedAt.set(false);
    // Title and date must echo the current values (published events are fixed there).
    this.eventsApi
      .update(ev.id, {
        title: ev.title,
        description: this.publishedDescription.trim() || null,
        date: ev.date.slice(0, 19),
      })
      .subscribe({
        next: (updated) => {
          this.saving.set(false);
          this.event.set(updated);
          this.publishedInitial = this.publishedDescription;
          this.savedAt.set(true);
        },
        error: (err) => {
          this.saving.set(false);
          this.saveError.set(this.errMsg(err, 'The changes could not be saved.'));
        },
      });
  }

  private centsToUnits(cents: number): string {
    return (cents / 100).toFixed(2);
  }

  ngOnInit(): void {
    // Guard against double initialisation (manual + change-detection driven).
    if (this.event() || this.notFound()) return;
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
        } else if (ev.status === 'PUBLISHED') {
          this.publishedDescription = ev.description ?? '';
          this.publishedInitial = this.publishedDescription;
          this.loadSeats();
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
    if (!this.event()) return false;
    if (this.event()!.status === 'PUBLISHED') {
      return this.publishedDescription !== this.publishedInitial;
    }
    return (
      this.event()!.status === 'DRAFT' &&
      (this.title !== this.initial.title ||
        this.date !== this.initial.date ||
        this.description !== this.initial.description)
    );
  }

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
  protected toInputDate(iso: string): string {
    return iso.slice(0, 16);
  }

  /** datetime-local value → ISO with seconds, matching the create form. */
  private toApiDate(local: string): string {
    return local.length === 16 ? `${local}:00` : local;
  }

  protected previewDateLabel(): string {
    return this.date ? formatEventDateShort(this.toApiDate(this.date)) : formatEventDateTime(this.event()?.date ?? '');
  }

  /** Format an ISO datetime string directly (for published events). */
  protected formatEventDateTimeStr(iso: string): string {
    return formatEventDateTime(iso ?? '');
  }

  private errMsg(err: { status?: number }, fallback: string): string {
    if (err.status === 400) return 'Check the fields — the server rejected the values.';
    if (err.status === 401 || err.status === 403) return 'Your session may have expired. Sign in again.';
    return fallback;
  }
}
