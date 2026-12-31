import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { RECIPES } from '../recipes/recipes-data.generated';
import { ShoppingStore } from '../state/shopping-store';
import type { ShoppingItem } from '../state/types';
import { VoiceSettingsStore } from '../voice/voice-settings-store';
import type { ToastMessage } from './feedback';
import type { VoiceSettingsDialog } from './voice-settings-dialog';
import './shopping-list-view';
import './cooking-view';
import './voice-settings-dialog';

type AppTab = 'shopping' | 'cooking';

@customElement('app-shell')
export class AppShell extends LitElement {
  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      min-height: 100dvh;
      max-width: 600px;
      margin: 0 auto;
    }

    header {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      align-items: center;
      gap: 0.625rem;
      padding: 0.875rem 1rem;
      background: rgba(13, 16, 21, 0.92);
      backdrop-filter: blur(10px);
      border-bottom: 1px solid var(--border-subtle);
    }

    .brand-icon {
      width: 28px;
      height: 28px;
      border-radius: 8px;
      background: var(--accent-soft);
      color: var(--accent);
      display: grid;
      place-items: center;
      flex-shrink: 0;
    }

    h1 {
      margin: 0;
      font-size: 1.25rem;
      font-weight: 700;
      letter-spacing: -0.02em;
    }

    .settings-btn {
      margin-left: auto;
      appearance: none;
      border: none;
      background: transparent;
      color: var(--text-secondary);
      min-width: var(--touch-min);
      min-height: var(--touch-min);
      padding: 0;
      border-radius: var(--radius-sm);
      display: grid;
      place-items: center;
      cursor: pointer;
      position: relative;
    }

    .settings-btn:active {
      background: var(--bg-surface-2);
    }

    .settings-btn:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -2px;
    }

    .settings-dot {
      position: absolute;
      top: 9px;
      right: 9px;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--accent);
    }

    main {
      flex: 1;
      padding: 1rem 1rem calc(var(--nav-height) + env(safe-area-inset-bottom, 0px) + 1.5rem);
    }

    .toast {
      position: fixed;
      left: 50%;
      bottom: calc(var(--nav-height) + env(safe-area-inset-bottom, 0px) + 0.75rem);
      transform: translateX(-50%);
      z-index: 20;
      max-width: calc(100vw - 2rem);
      padding: 0.625rem 1rem;
      border-radius: var(--radius-pill);
      background: var(--bg-surface-2);
      border: 1px solid var(--border-strong);
      color: var(--text-primary);
      font-size: 0.875rem;
      font-weight: 500;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
    }

    .toast.success {
      border-color: var(--accent);
    }

    .toast.warning {
      border-color: var(--later-accent);
    }

    .toast.error {
      border-color: var(--danger);
    }

    nav {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 15;
      background: var(--bg-nav);
      border-top: 1px solid var(--border-subtle);
      padding-bottom: env(safe-area-inset-bottom, 0px);
    }

    .nav-inner {
      max-width: 600px;
      margin: 0 auto;
      height: var(--nav-height);
      display: grid;
      grid-template-columns: 1fr 1fr;
    }

    .nav-btn {
      appearance: none;
      border: none;
      background: transparent;
      color: var(--text-secondary);
      font: inherit;
      font-size: 0.8125rem;
      font-weight: 600;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.25rem;
      cursor: pointer;
    }

    .nav-btn[aria-current='page'] {
      color: var(--accent);
    }

    .nav-btn:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -4px;
    }

    .update-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      margin: 0.75rem 1rem 0;
      padding: 0.625rem 0.875rem;
      border-radius: var(--radius-md);
      background: var(--accent-soft);
      border: 1px solid var(--accent);
      color: var(--text-primary);
      font-size: 0.875rem;
      font-weight: 500;
    }

    .update-btn {
      min-height: 36px;
      padding: 0 0.875rem;
      border: none;
      border-radius: var(--radius-sm);
      background: var(--accent);
      color: var(--accent-ink);
      font: inherit;
      font-size: 0.875rem;
      font-weight: 700;
      cursor: pointer;
      flex-shrink: 0;
    }
  `;

  @property({ attribute: false })
  store: ShoppingStore = new ShoppingStore();

  @property({ attribute: false })
  voiceSettingsStore: VoiceSettingsStore = new VoiceSettingsStore();

  @state()
  protected items: ShoppingItem[] = [];

  @state()
  protected hasVoiceKey = false;

  @state()
  protected activeTab: AppTab = 'shopping';

  @state()
  protected toast: ToastMessage | null = null;

  @state()
  protected updateReady = false;

  #unsubscribe: (() => void) | null = null;
  #unsubscribeVoice: (() => void) | null = null;
  #toastTimer: ReturnType<typeof setTimeout> | null = null;
  #applySwUpdate: (() => void) | null = null;

  #onSwUpdate = (event: Event): void => {
    const detail = (event as CustomEvent<{ applyUpdate: () => void }>).detail;
    this.#applySwUpdate = detail?.applyUpdate ?? null;
    this.updateReady = true;
  };

  override connectedCallback(): void {
    super.connectedCallback();
    this.items = this.store.getItems();
    this.#unsubscribe = this.store.subscribe(() => {
      this.items = this.store.getItems();
    });
    this.hasVoiceKey = this.voiceSettingsStore.hasApiKey();
    this.#unsubscribeVoice = this.voiceSettingsStore.subscribe(() => {
      this.hasVoiceKey = this.voiceSettingsStore.hasApiKey();
    });
    window.addEventListener('sw-update-available', this.#onSwUpdate);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unsubscribe?.();
    this.#unsubscribe = null;
    this.#unsubscribeVoice?.();
    this.#unsubscribeVoice = null;
    window.removeEventListener('sw-update-available', this.#onSwUpdate);
    if (this.#toastTimer) {
      clearTimeout(this.#toastTimer);
      this.#toastTimer = null;
    }
  }

  #openVoiceSettings(notice = ''): void {
    const dialog = this.renderRoot.querySelector<VoiceSettingsDialog>('voice-settings-dialog');
    dialog?.open(notice);
  }

  #onOpenVoiceSettings(event: CustomEvent<{ notice?: string }>): void {
    this.#openVoiceSettings(event.detail?.notice ?? '');
  }

  #onShowToast(event: CustomEvent<ToastMessage>): void {
    this.toast = event.detail;
    if (this.#toastTimer) {
      clearTimeout(this.#toastTimer);
    }
    const duration = event.detail.tone === 'error' || event.detail.tone === 'warning' ? 5000 : 2800;
    this.#toastTimer = setTimeout(() => {
      this.toast = null;
    }, duration);
  }

  override render() {
    const nowCount = this.items.filter((item) => item.group === 'now').length;

    return html`
      <header>
        <div class="brand-icon" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path>
            <line x1="3" y1="6" x2="21" y2="6"></line>
            <path d="M16 10a4 4 0 0 1-8 0"></path>
          </svg>
        </div>
        <h1>${this.activeTab === 'shopping' ? 'Shopping List' : 'Cooking'}</h1>
        <button
          class="settings-btn"
          type="button"
          aria-label="Voice settings"
          @click=${() => this.#openVoiceSettings()}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
          </svg>
          ${this.hasVoiceKey ? html`<span class="settings-dot" aria-hidden="true"></span>` : ''}
        </button>
      </header>

      ${this.updateReady
        ? html`
            <div class="update-banner" role="status" aria-live="polite">
              <span>New recipes &amp; update available</span>
              <button
                class="update-btn"
                type="button"
                @click=${() => {
                  this.#applySwUpdate?.();
                }}
              >
                Reload
              </button>
            </div>
          `
        : ''}

      <main
        @show-toast=${this.#onShowToast}
        @open-voice-settings=${this.#onOpenVoiceSettings}
      >
        ${this.activeTab === 'shopping'
          ? html`<shopping-list-view
              .store=${this.store}
              .voiceSettingsStore=${this.voiceSettingsStore}
              .items=${this.items}
            ></shopping-list-view>`
          : html`<cooking-view .recipes=${RECIPES} .store=${this.store} .items=${this.items}></cooking-view>`}
      </main>

      <voice-settings-dialog
        .settingsStore=${this.voiceSettingsStore}
        @show-toast=${this.#onShowToast}
      ></voice-settings-dialog>

      ${this.toast
        ? html`
            <div class="toast ${this.toast.tone}" role="status" aria-live="polite">
              ${this.toast.text}
            </div>
          `
        : ''}

      <nav aria-label="Main navigation">
        <div class="nav-inner">
          <button
            class="nav-btn"
            type="button"
            aria-current=${this.activeTab === 'shopping' ? 'page' : 'false'}
            @click=${() => {
              this.activeTab = 'shopping';
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="9" cy="21" r="1"></circle>
              <circle cx="20" cy="21" r="1"></circle>
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
            </svg>
            <span>Shopping${nowCount > 0 ? ` (${nowCount})` : ''}</span>
          </button>

          <button
            class="nav-btn"
            type="button"
            aria-current=${this.activeTab === 'cooking' ? 'page' : 'false'}
            @click=${() => {
              this.activeTab = 'cooking';
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
            </svg>
            <span>Cooking</span>
          </button>
        </div>
      </nav>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'app-shell': AppShell;
  }
}
