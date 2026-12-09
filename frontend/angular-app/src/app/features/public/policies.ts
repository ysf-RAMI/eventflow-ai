import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AgentApi } from '../../core/api/agent.api';
import { renderMarkdown } from '../../core/markdown';
import { StateBlock } from '../../shared/state-block';

interface PolicyDoc {
  name: string;
  title: string;
  markdown: string;
}

/**
 * Public booking policies — the exact documents the AI assistant cites.
 * Section headings carry slug ids matching the backend's citation URLs
 * (`/policies/<doc>#<section>`), so [1] markers link to readable text.
 */
@Component({
  selector: 'app-policies',
  imports: [RouterLink, StateBlock],
  template: `
    <div class="page">
      <header class="head">
        <p class="eyebrow">Policies</p>
        <h1>Booking policies</h1>
        <p class="lede">
          The rules this site runs by — the same documents the AI assistant quotes when it cites a source.
        </p>
      </header>

      @if (loading()) {
        <app-state-block kind="loading" [height]="200" />
      } @else if (error()) {
        <app-state-block
          kind="error"
          title="Policies could not be loaded"
          message="The policy service is unavailable right now. Try again shortly."
          actionLabel="Retry"
          (action)="load()"
        />
      } @else {
        @for (doc of docs(); track doc.name) {
          <section class="policy" [id]="doc.name" aria-labelledby="title-{{ doc.name }}">
            <h2 [id]="'title-' + doc.name">{{ doc.title }}</h2>
            <div class="body" [innerHTML]="renderDoc(doc)"></div>
          </section>
        }
        <p class="meta end">
          Questions? The <a routerLink="/assistant">AI assistant</a> answers from these documents and cites the section.
        </p>
      }
    </div>
  `,
  styles: `
    .page { max-width: 760px; margin-inline: auto; padding: var(--space-8) var(--space-6); }
    .head h1 { margin: var(--space-1) 0 var(--space-3); }
    .lede { color: var(--ink-dim); max-width: 58ch; margin-bottom: var(--space-8); }

    .policy {
      background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-lg);
      padding: var(--space-6); margin-bottom: var(--space-6);
      scroll-margin-top: calc(var(--header-height) + var(--space-4));
    }
    .policy h2 { font-size: var(--fs-section); margin-bottom: var(--space-4); }
    .body ::ng-deep h3 { font-size: var(--fs-body); margin: var(--space-5) 0 var(--space-2); scroll-margin-top: calc(var(--header-height) + var(--space-4)); }
    .body ::ng-deep h4 { font-size: var(--fs-body); margin: var(--space-5) 0 var(--space-2); scroll-margin-top: calc(var(--header-height) + var(--space-4)); }
    .body ::ng-deep h5 { font-size: var(--fs-secondary); color: var(--ink-dim); margin: var(--space-4) 0 var(--space-2); }
    .body ::ng-deep p { margin: 0 0 var(--space-3); line-height: 1.65; color: var(--ink); }
    .body ::ng-deep ul { margin: 0 0 var(--space-3); padding-left: var(--space-5); }
    .body ::ng-deep li { margin-bottom: var(--space-1); line-height: 1.6; }
    .body ::ng-deep code { font-family: var(--font-mono); font-size: 0.9em; background: var(--surface-3); padding: 1px 5px; border-radius: 4px; }

    .end { margin-top: var(--space-6); }
    .end a { color: var(--signal-text); }
    @media (prefers-reduced-motion: reduce) { .policy { scroll-behavior: auto; } }
  `,
})
export class PoliciesPage implements OnInit {
  private readonly agentApi = inject(AgentApi);
  private readonly route = inject(ActivatedRoute);

  protected readonly docs = signal<PolicyDoc[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  private readonly fragment = signal('');

  ngOnInit(): void {
    this.fragment.set(this.route.snapshot.fragment ?? '');
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.agentApi.policies().subscribe({
      next: (list: { name: string; title: string; url: string }[]) => {
        if (list.length === 0) {
          this.docs.set([]);
          this.loading.set(false);
          return;
        }
        // Load all documents; render the fragment target first so the anchor exists.
        let pending = list.length;
        const loaded: PolicyDoc[] = [];
        for (const item of list) {
          this.agentApi.policy(item.name).subscribe({
            next: (markdown: string) => {
              loaded.push({ name: item.name, title: item.title, markdown });
              if (--pending === 0) {
                loaded.sort((a, b) => a.name.localeCompare(b.name));
                this.docs.set(loaded);
                this.loading.set(false);
                this.scrollToFragment();
              }
            },
            error: () => {
              if (--pending === 0) {
                this.error.set(true);
                this.loading.set(false);
              }
            },
          });
        }
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  protected renderedDoc: Record<string, string> = {};

  protected renderDoc(doc: PolicyDoc): string {
    if (!this.renderedDoc[doc.name]) {
      this.renderedDoc[doc.name] = renderMarkdown(doc.markdown);
    }
    return this.renderedDoc[doc.name];
  }

  /**
   * Section-heading ids can't ride on [innerHTML] — Angular's sanitizer strips
   * id attributes — so they are assigned on the rendered DOM. Slug rule matches
   * the backend's citation URLs (AgentChatService.policyUrl); headings inside
   * the body render one level deep (# → h3, ## → h4, ### → h5).
   */
  private annotateHeadings(): void {
    document.querySelectorAll<HTMLElement>('.policy .body h2, .policy .body h3, .policy .body h4, .policy .body h5').forEach((el) => {
      if (el.id) return;
      const slug = (el.textContent ?? '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^a-z0-9-]/g, '');
      if (slug) el.id = slug;
    });
  }

  private scrollToFragment(attempt = 0): void {
    if (!this.fragment()) return;
    setTimeout(() => {
      this.annotateHeadings();
      const el = document.getElementById(this.fragment());
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (attempt < 10) {
        // Sections render per document; retry until the anchor exists and has layout.
        this.scrollToFragment(attempt + 1);
      }
    }, 150);
  }
}
