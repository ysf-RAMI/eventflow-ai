import { Component, ElementRef, OnDestroy, OnInit, input, output, viewChild } from '@angular/core';

/**
 * Lightweight confirmation dialog built on the native <dialog> element.
 * Focus is trapped by the platform; Escape cancels; focus returns to the trigger.
 */
@Component({
  selector: 'app-confirm-dialog',
  template: `
    <dialog #dlg class="confirm" (cancel)="onCancel($event)" aria-labelledby="confirm-title" aria-describedby="confirm-body">
      <h2 id="confirm-title" class="dialog-title">{{ title() }}</h2>
      <p id="confirm-body" class="dialog-body">{{ message() }}</p>
      <div class="dialog-actions">
        <button type="button" class="btn btn-secondary" (click)="close(false)">Cancel</button>
        <button type="button" class="btn" [class.btn-danger]="danger()" [class.btn-primary]="!danger()" (click)="close(true)">
          {{ confirmLabel() }}
        </button>
      </div>
    </dialog>
  `,
  styles: `
    .confirm {
      border: 1px solid var(--line-strong);
      border-radius: var(--radius-lg);
      padding: var(--space-6);
      max-width: 440px;
      width: calc(100% - 32px);
      background: var(--surface);
      color: var(--ink);
      box-shadow: var(--shadow-overlay);
    }
    .confirm::backdrop { background: rgba(10, 9, 12, 0.6); backdrop-filter: blur(4px); }
    .dialog-title { font-size: var(--fs-section); margin-bottom: var(--space-2); }
    .dialog-body { color: var(--ink-dim); margin-bottom: var(--space-6); }
    .dialog-actions { display: flex; justify-content: flex-end; gap: var(--space-3); }
  `,
})
export class ConfirmDialog implements OnInit, OnDestroy {
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly confirmLabel = input('Confirm');
  readonly danger = input(false);
  readonly confirmed = output<boolean>();

  private readonly dlg = viewChild<ElementRef<HTMLDialogElement>>('dlg');

  ngOnInit(): void {
    const el = this.dlg()?.nativeElement;
    el?.showModal();
  }

  ngOnDestroy(): void {
    const el = this.dlg()?.nativeElement;
    if (el?.open) el.close();
  }

  protected onCancel(event: Event): void {
    event.preventDefault();
    this.close(false);
  }

  protected close(result: boolean): void {
    this.confirmed.emit(result);
  }
}
