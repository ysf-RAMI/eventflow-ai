import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AgentApi, AgentError } from '../../core/api/agent.api';
import { renderMarkdown } from '../../core/markdown';
import { AuthService } from '../../core/auth/auth.service';
import { ChatResponse } from '../../core/models';

interface Message {
  role: 'user' | 'assistant';
  text: string;
  sources?: ChatResponse['sources'];
  error?: boolean;
}

const MAX_LEN = 2000;

const SUGGESTIONS = [
  'What events are coming up?',
  'Find me a jazz event.',
  'Are seats still available for an upcoming event?',
  'How does booking cancellation work?',
];

/**
 * Stateless assistant — one POST per message, no fake streaming or history.
 * Citations render only when the response actually carries them.
 */
@Component({
  selector: 'app-assistant',
  imports: [FormsModule, RouterLink],
  template: `
    <div class="page">
      <header class="topbar">
        <div class="ai-id">
          <span class="mark" aria-hidden="true">✦</span>
          <div class="ai-text">
            <strong>EventFlow AI</strong>
            <span class="meta">Answers from the live catalogue and booking policy</span>
          </div>
        </div>
        @if (messages().length > 0) {
          <button class="btn btn-ghost btn-sm" type="button" (click)="reset()">New chat</button>
        }
      </header>

      <div class="thread" #msgScroll>
        @if (messages().length === 0) {
          <div class="welcome">
            <p class="eyebrow">Ask anything</p>
            <h1>What are you in the mood for?</h1>
            <p class="lede">Ask about what's on, which seats are still free, or how reserving works. Answers cite the source they came from.</p>

            <div class="prompt-grid" role="list">
              @for (s of suggestions; track s) {
                <button type="button" class="prompt-card" role="listitem" (click)="useSuggestion(s)" [disabled]="pending() || !canChat()">
                  <span class="prompt-q">{{ s }}</span>
                  <span class="prompt-go" aria-hidden="true">Ask →</span>
                </button>
              }
            </div>

            <p class="disclaimer">Each message is answered on its own — this assistant doesn't keep conversation history.</p>
          </div>
        }

        @for (m of messages(); track $index) {
          <div class="msg" [class.user]="m.role === 'user'" [class.assistant]="m.role === 'assistant'">
            @if (m.role === 'assistant') {
              <span class="avatar" aria-hidden="true">✦</span>
            }
            <div class="msg-body">
              @if (m.role === 'assistant' && m.error) {
                <div class="msg-error" role="alert">
                  <p>{{ m.text }}</p>
                  <button class="btn btn-ghost btn-sm" type="button" (click)="retry()">Try again</button>
                </div>
              } @else if (m.role === 'assistant') {
                <div class="bubble assistant-bubble" [innerHTML]="formatReply(m)"></div>
                @if (m.sources && m.sources.length > 0) {
                  <div class="sources" [attr.aria-label]="'Sources: ' + sourceSummary(m)">
                    <p class="sources-label">Sources</p>
                    <ol>
                      @for (s of m.sources; track s.number) {
                        <li>
                          <span class="src-num num">{{ s.number }}</span>
                          @if (s.url) {
                            <a class="src-link" [routerLink]="policyLink(s.url)[0]" [fragment]="policyLink(s.url)[1]">
                              <span class="src-name">{{ sourceTitle(s.source) }}</span>
                              <span class="src-section">{{ s.section }}</span>
                            </a>
                          } @else {
                            <span class="src-name">{{ sourceTitle(s.source) }}</span>
                            <span class="src-section">{{ s.section }}</span>
                          }
                        </li>
                      }
                    </ol>
                  </div>
                }
              } @else {
                <p class="bubble user-bubble">{{ m.text }}</p>
              }
            </div>
          </div>
        }

        @if (pending()) {
          <div class="msg assistant" aria-live="polite">
            <span class="avatar" aria-hidden="true">✦</span>
            <div class="msg-body">
              <div class="bubble assistant-bubble pending">
                <span class="dot"></span><span class="dot"></span><span class="dot"></span>
                <span class="sr-only">Assistant is thinking</span>
              </div>
            </div>
          </div>
        }
      </div>

      @if (rateLimited(); as secs) {
        <p class="banner banner-warning" role="alert">Too many messages — try again in {{ secs }}s.</p>
      }
      @if (serviceDown()) {
        <div class="banner banner-danger" role="alert">
          The assistant service is unavailable right now.
          <a routerLink="/events">Browse events instead</a>.
        </div>
      }

      <div class="composer-wrap">
        @if (signedOut()) {
          <div class="signin-banner">
            <span>Sign in to ask the assistant.</span>
            <button class="btn btn-primary btn-sm" type="button" (click)="signIn()">Sign in</button>
          </div>
        } @else {
          <form class="composer" (ngSubmit)="send()">
            <label class="sr-only" for="msg">Message the assistant</label>
            <textarea
              id="msg"
              name="msg"
              rows="1"
              maxlength="{{ maxLen }}"
              [(ngModel)]="draft"
              (input)="autoGrow($event)"
              (keydown.enter)="onEnter($event)"
              [disabled]="pending() || !canChat()"
              placeholder="Ask about events, seats or policies…"
            ></textarea>
            <button
              class="send"
              type="submit"
              [disabled]="pending() || !draft.trim() || !canChat()"
              [attr.aria-label]="pending() ? 'Sending' : 'Send message'"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>
            </button>
          </form>
          <div class="composer-meta">
            <span class="meta num">{{ draft.length }}/{{ maxLen }}</span>
            <span class="meta hint">Enter to send · Shift+Enter for a new line</span>
          </div>
        }
      </div>
    </div>
  `,
  styles: `
    .page {
      display: flex; flex-direction: column;
      height: calc(100dvh - var(--header-height));
      max-width: 860px;
      margin-inline: auto;
      padding: 0 var(--space-6);
    }

    .topbar {
      display: flex; align-items: center; justify-content: space-between; gap: var(--space-4);
      padding: var(--space-4) 0;
      border-bottom: 1px solid var(--line);
      flex-shrink: 0;
    }
    .ai-id { display: flex; align-items: center; gap: var(--space-3); }
    .mark {
      width: 34px; height: 34px; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
      border-radius: var(--radius-md);
      background: var(--signal-dim); color: var(--signal-text);
      border: 1px solid rgba(168,196,0,.4);
      font-size: 15px;
    }
    .ai-text { display: flex; flex-direction: column; line-height: 1.25; }
    .ai-text strong { font-size: var(--fs-secondary); font-weight: 600; letter-spacing: -0.005em; }
    .ai-text .meta { font-size: 11.5px; }

    .thread {
      flex: 1; overflow-y: auto;
      display: flex; flex-direction: column; gap: var(--space-6);
      padding-block: var(--space-6);
      scroll-behavior: smooth;
      scrollbar-width: thin;
    }

    /* welcome */
    .welcome { margin-block: auto; max-width: 640px; padding-block: var(--space-6); }
    .welcome h1 {
      font-size: clamp(30px, 4.4vw, 44px);
      line-height: 1.06; letter-spacing: -0.03em;
      margin: 0 0 var(--space-3);
    }
    .welcome .lede { color: var(--ink-dim); font-size: 16.5px; line-height: 1.55; max-width: 52ch; margin-bottom: var(--space-8); }
    .prompt-grid { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-3); }
    .prompt-card {
      font: inherit; text-align: left; cursor: pointer;
      display: flex; flex-direction: column; gap: var(--space-3);
      padding: var(--space-4);
      background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-lg);
      color: var(--ink); min-height: 92px;
      transition: border-color var(--motion-fast) var(--ease-out),
                  background var(--motion-fast) var(--ease-out),
                  transform var(--motion-fast) var(--ease-out);
    }
    .prompt-card:hover:not(:disabled) { border-color: var(--signal-text); background: var(--surface-2); transform: translateY(-2px); }
    .prompt-card:disabled { opacity: 0.45; cursor: default; }
    .prompt-q { font-size: var(--fs-secondary); line-height: 1.4; font-weight: 500; }
    .prompt-go {
      margin-top: auto; font-family: var(--font-mono); font-size: 10.5px;
      letter-spacing: 0.08em; text-transform: uppercase; color: var(--ink-faint);
      transition: color var(--motion-fast) var(--ease-out);
    }
    .prompt-card:hover .prompt-go { color: var(--signal-text); }
    .disclaimer { margin: var(--space-6) 0 0; font-size: var(--fs-small); color: var(--ink-faint); }

    /* messages */
    .msg { display: flex; gap: var(--space-3); max-width: 100%; }
    .msg.user { justify-content: flex-end; }
    .msg.assistant { justify-content: flex-start; }
    .avatar {
      width: 26px; height: 26px; flex-shrink: 0; margin-top: 2px;
      display: flex; align-items: center; justify-content: center;
      border-radius: var(--radius-sm); font-size: 11px;
      background: var(--signal-dim); color: var(--signal-text);
      border: 1px solid rgba(168,196,0,.4);
    }
    .msg-body { display: flex; flex-direction: column; gap: var(--space-2); min-width: 0; max-width: 82%; }
    .msg.user .msg-body { align-items: flex-end; max-width: 76%; }

    .bubble { padding: var(--space-3) var(--space-4); border-radius: var(--radius-lg); line-height: 1.6; margin: 0; }
    .user-bubble {
      background: var(--signal); color: var(--signal-ink);
      border-bottom-right-radius: var(--radius-sm);
      font-weight: 500;
    }
    .assistant-bubble {
      background: var(--surface); border: 1px solid var(--line);
      border-bottom-left-radius: var(--radius-sm);
      font-size: var(--fs-body);
      color: var(--ink);
    }
    .assistant-bubble ::ng-deep strong { font-weight: 600; }
    .assistant-bubble ::ng-deep code {
      font-family: var(--font-mono); font-size: 0.9em;
      background: var(--surface-3); padding: 1px 5px; border-radius: 4px;
    }
    .assistant-bubble ::ng-deep .cite {
      font-family: var(--font-mono); font-size: 10px; color: var(--signal-text);
      vertical-align: super; margin-left: 1px;
    }
    .assistant-bubble ::ng-deep a { color: var(--signal-text); }

    /* Block elements produced by core/markdown.ts */
    .assistant-bubble ::ng-deep p { margin: 0 0 var(--space-2); }
    .assistant-bubble ::ng-deep > :last-child { margin-bottom: 0; }
    .assistant-bubble ::ng-deep h3,
    .assistant-bubble ::ng-deep h4,
    .assistant-bubble ::ng-deep h5 {
      margin: var(--space-3) 0 var(--space-1);
      font-family: var(--font-display);
      font-weight: 550; line-height: 1.3;
    }
    .assistant-bubble ::ng-deep h3 { font-size: var(--fs-section); }
    .assistant-bubble ::ng-deep h4 { font-size: var(--fs-body); }
    .assistant-bubble ::ng-deep h5 { font-size: var(--fs-secondary); color: var(--ink-dim); }
    .assistant-bubble ::ng-deep ul,
    .assistant-bubble ::ng-deep ol { margin: 0 0 var(--space-2); padding-left: var(--space-5); }
    .assistant-bubble ::ng-deep li { margin-bottom: var(--space-1); }
    .assistant-bubble ::ng-deep pre {
      background: var(--surface-3); border: 1px solid var(--line);
      border-radius: var(--radius-md); padding: var(--space-3);
      overflow-x: auto; margin: 0 0 var(--space-2);
    }
    .assistant-bubble ::ng-deep pre code { background: transparent; padding: 0; }
    .assistant-bubble ::ng-deep .table-wrap { overflow-x: auto; margin: 0 0 var(--space-2); }
    .assistant-bubble ::ng-deep table {
      border-collapse: collapse; width: 100%; font-size: var(--fs-secondary);
    }
    .assistant-bubble ::ng-deep th,
    .assistant-bubble ::ng-deep td {
      text-align: left; padding: var(--space-2) var(--space-3);
      border-bottom: 1px solid var(--line); vertical-align: top;
    }
    .assistant-bubble ::ng-deep th {
      font-weight: 600; color: var(--ink-dim);
      font-family: var(--font-mono); font-size: 10.5px; text-transform: uppercase;
      letter-spacing: 0.05em; border-bottom-color: var(--line-strong);
    }
    .assistant-bubble ::ng-deep tbody tr:last-child td { border-bottom: 0; }


    .pending .dot {
      display: inline-block; width: 6px; height: 6px; border-radius: 50%;
      background: var(--ink-faint); margin-right: 5px;
      animation: blink 1.2s infinite;
    }
    .pending .dot:nth-child(2) { animation-delay: 0.2s; }
    .pending .dot:nth-child(3) { animation-delay: 0.4s; margin-right: 0; }
    @keyframes blink { 0%, 80%, 100% { opacity: 0.25; } 40% { opacity: 1; } }

    .msg-error {
      background: var(--danger-dim); border: 1px solid rgba(187,58,58,.3);
      border-radius: var(--radius-lg); padding: var(--space-3) var(--space-4);
      color: var(--ink); font-size: var(--fs-secondary);
      display: flex; flex-direction: column; gap: var(--space-2); align-items: flex-start;
    }
    .msg-error p { margin: 0; }

    .sources {
      border: 1px solid var(--line); border-radius: var(--radius-md);
      background: var(--surface-2);
      padding: var(--space-2) var(--space-3);
    }
    .sources-label {
      font-family: var(--font-mono); font-size: 9.5px; font-weight: 600;
      letter-spacing: 0.14em; text-transform: uppercase; color: var(--ink-faint);
      margin: 0 0 4px;
    }
    .sources ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
    .sources li { display: flex; align-items: baseline; gap: var(--space-2); font-size: var(--fs-small); }
    .src-num {
      flex-shrink: 0; width: 16px; height: 16px; border-radius: 4px;
      display: inline-flex; align-items: center; justify-content: center;
      background: var(--signal-dim); color: var(--signal-text);
      font-size: 9.5px; font-weight: 700;
    }
    .src-name { color: var(--ink); font-weight: 550; }
    .src-section { color: var(--ink-dim); }
    .src-section::before { content: '·'; margin-right: 4px; color: var(--ink-faint); }
    .sources a.src-link { display: flex; align-items: baseline; gap: var(--space-2); text-decoration: none; }
    .sources a.src-link:hover .src-name { text-decoration: underline; color: var(--signal-text); }

    .banner { margin: 0 0 var(--space-2); font-size: var(--fs-small); }

    .composer-wrap { flex-shrink: 0; padding-bottom: var(--space-3); }
    .signin-banner {
      display: flex; align-items: center; justify-content: space-between; gap: var(--space-3);
      padding: var(--space-3) var(--space-4); margin-bottom: var(--space-2);
      background: var(--surface); border: 1px solid var(--line-strong); border-radius: var(--radius-md);
      font-size: var(--fs-secondary); color: var(--ink-dim);
    }
    .composer {
      display: flex; align-items: flex-end; gap: var(--space-2);
      padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
      background: var(--surface); border: 1px solid var(--line-strong); border-radius: var(--radius-lg);
      transition: border-color var(--motion-fast) var(--ease-out), box-shadow var(--motion-fast) var(--ease-out);
    }
    .composer:focus-within { border-color: var(--signal-edge); box-shadow: 0 0 0 3px var(--signal-dim); }
    .composer textarea {
      flex: 1; font: inherit; font-size: var(--fs-body); line-height: 1.5;
      border: 0; outline: none; resize: none; background: transparent;
      color: var(--ink); padding: var(--space-2) 0; max-height: 160px;
    }
    .composer textarea::placeholder { color: var(--ink-faint); }
    .send {
      width: 40px; height: 40px; flex-shrink: 0;
      border: 0; border-radius: var(--radius-md); cursor: pointer;
      background: var(--signal); color: var(--signal-ink);
      display: flex; align-items: center; justify-content: center;
      transition: background var(--motion-fast) var(--ease-out), transform var(--motion-fast) var(--ease-out);
    }
    .send:hover:not(:disabled) { background: var(--signal-hover); transform: translateY(-1px); }
    .send:disabled { opacity: 0.35; cursor: default; }

    .composer-meta {
      display: flex; justify-content: space-between; align-items: center;
      padding: var(--space-2) var(--space-1) 0;
      font-size: 11px; color: var(--ink-faint);
    }
    .hint { display: none; }
    @media (min-width: 768px) { .hint { display: inline; } }

    @media (max-width: 767px) {
      .page { padding: 0 var(--space-4); height: auto; min-height: calc(100dvh - 56px); }
      .thread { overflow: visible; padding-bottom: var(--space-4); }
      .prompt-grid { grid-template-columns: minmax(0, 1fr); }
      .msg-body, .msg.user .msg-body { max-width: 92%; }
      .composer-wrap { position: sticky; bottom: 0; background: var(--canvas); padding-top: var(--space-2); padding-bottom: calc(var(--space-2) + 64px); }
    }

    @media (prefers-reduced-motion: reduce) {
      .thread { scroll-behavior: auto; }
      .pending .dot { animation: none; opacity: 0.6; }
      .send:hover:not(:disabled), .prompt-card:hover:not(:disabled) { transform: none; }
    }
  `,
})
export class AssistantPage implements OnInit {
  private readonly agentApi = inject(AgentApi);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly messagesEl = viewChild<ElementRef<HTMLDivElement>>('msgScroll');

  protected readonly messages = signal<Message[]>([]);
  protected readonly pending = signal(false);
  protected readonly rateLimited = signal<number | null>(null);
  protected readonly serviceDown = signal(false);
  protected draft = '';
  protected readonly maxLen = MAX_LEN;
  protected readonly suggestions = SUGGESTIONS;

  protected readonly canChat = computed(() => this.auth.initialized() && this.auth.authenticated());
  protected readonly signedOut = computed(() => this.auth.initialized() && !this.auth.authenticated());

  private lastFailedText = '';

  ngOnInit(): void {
    void this.auth.init();
    const q = this.route.snapshot.queryParamMap.get('q')?.trim();
    if (q) {
      this.draft = q.slice(0, MAX_LEN);
      // A suggestion link is an explicit "ask" — send once the session is ready.
      const timer = setInterval(() => {
        if (this.auth.authenticated() && this.draft === q.slice(0, MAX_LEN)) {
          clearInterval(timer);
          this.send();
        }
      }, 400);
      setTimeout(() => clearInterval(timer), 12000);
    }
  }

  protected useSuggestion(text: string): void {
    this.draft = text;
    this.send();
  }

  protected reset(): void {
    this.messages.set([]);
    this.draft = '';
    this.serviceDown.set(false);
    this.rateLimited.set(null);
    this.resetTextarea();
  }

  protected signIn(): void {
    this.auth.login('/assistant');
  }

  protected onEnter(event: Event): void {
    if ((event as KeyboardEvent).shiftKey) return; // allow newline
    event.preventDefault();
    this.send();
  }

  protected autoGrow(event: Event): void {
    const el = event.target as HTMLTextAreaElement;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }

  protected send(): void {
    const text = this.draft.trim();
    if (!text || this.pending() || text.length > MAX_LEN || !this.canChat()) return;
    this.draft = '';
    this.resetTextarea();
    this.messages.update((m) => [...m, { role: 'user', text }]);
    this.pending.set(true);
    this.rateLimited.set(null);
    this.serviceDown.set(false);
    this.scrollDown();
    this.call(text);
  }

  protected retry(): void {
    const text = this.lastFailedText;
    if (!text || this.pending()) return;
    this.messages.update((m) => m.slice(0, -1)); // drop the error bubble
    this.messages.update((m) => [...m, { role: 'user', text }]);
    this.pending.set(true);
    this.rateLimited.set(null);
    this.call(text);
  }

  private call(text: string): void {
    this.agentApi.chat(text).subscribe({
      next: (res) => {
        this.messages.update((m) => [...m, { role: 'assistant', text: res.reply, sources: res.sources }]);
        this.pending.set(false);
        this.scrollDown();
      },
      error: (err: AgentError) => {
        this.pending.set(false);
        this.lastFailedText = text;
        if (err.status === 429 && err.retryAfterSeconds) {
          this.rateLimited.set(err.retryAfterSeconds);
          setTimeout(() => this.rateLimited.set(null), err.retryAfterSeconds * 1000);
        }
        if (err.status === 503 || err.status === 0) this.serviceDown.set(true);
        this.messages.update((m) => [...m, { role: 'assistant', text: err.message, error: true }]);
        this.scrollDown();
      },
    });
  }

  /**
   * Safe Markdown rendering (see core/markdown.ts): escaped first, allowlist second.
   * In-text [n] citations become links to the policy page when the response carries a URL.
   */
  protected formatReply(m: Message): string {
    let text = m.text;
    if (m.sources?.length) {
      for (const s of m.sources) {
        if (s.url) {
          text = text.replace(
            new RegExp(`\\[${s.number}\\]`, 'g'),
            `[${s.number}](${s.url})`,
          );
        }
      }
    }
    return renderMarkdown(text);
  }

  /** "cancellations-and-refunds.md" → "Cancellations and refunds". */
  protected sourceTitle(source: string): string {
    return source
      .replace(/\.md$/, '')
      .split('-')
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
      .join(' ');
  }

  /** "/policies/doc#section" → ['/policies/doc', 'section'] for routerLink. */
  protected policyLink(url: string): [string, string] {
    const [path, fragment = ''] = url.split('#');
    return [path, fragment];
  }

  protected sourceSummary(m: Message): string {
    return (m.sources ?? []).map((s) => this.sourceTitle(s.source)).join(', ');
  }

  private resetTextarea(): void {
    const el = document.getElementById('msg') as HTMLTextAreaElement | null;
    if (el) { el.style.height = 'auto'; }
  }

  private scrollDown(): void {
    setTimeout(() => {
      const el = this.messagesEl()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }
}
