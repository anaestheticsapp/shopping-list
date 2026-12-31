import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { GEMINI_MODEL, GEMINI_MODEL_OPTIONS } from '../voice/gemini-client';
import type { VoiceSettingsStore } from '../voice/voice-settings-store';

export const AI_STUDIO_KEY_URL = 'https://aistudio.google.com/apikey';

@customElement('voice-settings-dialog')
export class VoiceSettingsDialog extends LitElement {
  static override styles = css`
    dialog {
      width: min(calc(100vw - 2rem), 440px);
      margin: auto;
      padding: 0;
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-md);
      background: var(--bg-surface);
      color: var(--text-primary);
      box-shadow: 0 20px 48px rgba(0, 0, 0, 0.65);
    }

    dialog:modal {
      overscroll-behavior: contain;
    }

    dialog::backdrop {
      background: rgba(6, 8, 12, 0.72);
      backdrop-filter: blur(3px);
      overflow: hidden;
      overscroll-behavior: contain;
    }

    .panel {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      padding: 1.125rem;
    }

    .dialog-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }

    h1 {
      margin: 0;
      font-size: 1.125rem;
      font-weight: 700;
      letter-spacing: -0.01em;
    }

    .icon-btn {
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
      flex-shrink: 0;
    }

    .icon-btn:active {
      background: var(--bg-surface-2);
    }

    .icon-btn:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -2px;
    }

    .notice {
      margin: 0;
      padding: 0.625rem 0.75rem;
      border-radius: var(--radius-sm);
      background: var(--accent-soft);
      border: 1px solid var(--accent);
      color: var(--text-primary);
      font-size: 0.875rem;
      line-height: 1.4;
    }

    .help {
      margin: 0;
      color: var(--text-secondary);
      font-size: 0.875rem;
      line-height: 1.45;
    }

    .help a {
      color: var(--accent);
      text-underline-offset: 2px;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
    }

    form {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    label {
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--text-secondary);
    }

    .input-row {
      display: flex;
      align-items: center;
      gap: 0.375rem;
    }

    .key-input,
    .model-select {
      flex: 1;
      min-width: 0;
      min-height: var(--touch-min);
      padding: 0 0.75rem;
      border-radius: var(--radius-sm);
      border: 1px solid var(--border-subtle);
      background: var(--bg-surface-2);
      color: var(--text-primary);
      font: inherit;
      font-size: 0.9375rem;
      color-scheme: dark;
    }

    .model-select {
      width: 100%;
      cursor: pointer;
    }

    .key-input::placeholder {
      color: var(--text-muted);
    }

    .key-input:focus,
    .model-select:focus {
      outline: 2px solid var(--accent);
      outline-offset: -1px;
      border-color: transparent;
    }

    .toggle-btn {
      border: 1px solid var(--border-subtle);
      background: var(--bg-surface-2);
    }

    .error {
      margin: 0;
      color: var(--danger);
      font-size: 0.8125rem;
      font-weight: 500;
    }

    .actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 0.5rem;
      margin-top: 0.25rem;
    }

    .btn {
      min-height: var(--touch-min);
      padding: 0 1rem;
      border-radius: var(--radius-sm);
      font: inherit;
      font-size: 0.9375rem;
      font-weight: 700;
      cursor: pointer;
    }

    .btn:focus-visible {
      outline: 2px solid var(--text-primary);
      outline-offset: 2px;
    }

    .btn-primary {
      border: none;
      background: var(--accent);
      color: var(--accent-ink);
    }

    .btn-primary:active {
      background: var(--accent-hover);
    }

    .btn-danger {
      margin-right: auto;
      border: 1px solid var(--border-subtle);
      background: var(--danger-soft);
      color: var(--danger);
    }
  `;

  @property({ attribute: false })
  settingsStore!: VoiceSettingsStore;

  @state()
  protected draft = '';

  @state()
  protected selectedModel: string = GEMINI_MODEL;

  @state()
  protected showKey = false;

  @state()
  protected notice = '';

  @state()
  protected validationError = '';

  @state()
  protected hasSavedKey = false;

  open(notice = ''): void {
    const existing = this.settingsStore?.getApiKey() ?? '';
    this.draft = existing;
    this.selectedModel = this.settingsStore?.getModel() ?? GEMINI_MODEL;
    this.hasSavedKey = existing.length > 0;
    this.showKey = false;
    this.notice = notice;
    this.validationError = '';

    this.updateComplete.then(() => {
      const dialog = this.#getDialog();
      if (dialog && !dialog.open) {
        dialog.showModal();
      }
    });
  }

  close(): void {
    const dialog = this.#getDialog();
    if (dialog?.open) {
      dialog.close();
    }
  }

  #getDialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector<HTMLDialogElement>('dialog');
  }

  #onDialogClose(): void {
    const dialog = this.#getDialog();
    if (dialog) {
      dialog.returnValue = '';
    }
    this.showKey = false;
    this.validationError = '';
  }

  #onSubmit(event: Event): void {
    event.preventDefault();
    const saved = this.settingsStore.setApiKey(this.draft);
    if (!saved) {
      this.validationError = 'Enter a Gemini API key.';
      return;
    }

    this.settingsStore.setModel(this.selectedModel);
    this.hasSavedKey = true;
    this.validationError = '';
    this.close();
    this.dispatchEvent(
      new CustomEvent('voice-settings-changed', {
        detail: { hasKey: true, model: this.selectedModel },
        bubbles: true,
        composed: true,
      }),
    );
    this.dispatchEvent(
      new CustomEvent('show-toast', {
        detail: { text: 'Voice settings saved', tone: 'success' },
        bubbles: true,
        composed: true,
      }),
    );
  }

  #onRemoveKey(): void {
    this.settingsStore.clearApiKey();
    this.draft = '';
    this.selectedModel = GEMINI_MODEL;
    this.hasSavedKey = false;
    this.validationError = '';
    this.close();
    this.dispatchEvent(
      new CustomEvent('voice-settings-changed', {
        detail: { hasKey: false },
        bubbles: true,
        composed: true,
      }),
    );
    this.dispatchEvent(
      new CustomEvent('show-toast', {
        detail: { text: 'Gemini API key removed', tone: 'info' },
        bubbles: true,
        composed: true,
      }),
    );
  }

  override render() {
    return html`
      <dialog
        closedby="any"
        aria-labelledby="voice-settings-title"
        @close=${this.#onDialogClose}
      >
        <div class="panel">
          <div class="dialog-header">
            <h1 id="voice-settings-title">Voice Settings</h1>
            <button
              class="icon-btn"
              type="button"
              aria-label="Close voice settings"
              @click=${this.close}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>

          ${this.notice ? html`<p class="notice" role="status">${this.notice}</p>` : ''}

          <p class="help">
            Paste your free-tier Gemini API key from
            <a href=${AI_STUDIO_KEY_URL} target="_blank" rel="noopener noreferrer">Google AI Studio</a>.
            It stays strictly in this browser's local storage and is sent only to Google's Gemini API.
          </p>

          <form @submit=${this.#onSubmit}>
            <div class="field">
              <label for="gemini-api-key">Gemini API key</label>
              <div class="input-row">
                <input
                  id="gemini-api-key"
                  class="key-input"
                  type=${this.showKey ? 'text' : 'password'}
                  placeholder="AIza..."
                  autocomplete="off"
                  spellcheck="false"
                  autofocus
                  .value=${this.draft}
                  @input=${(e: InputEvent) => {
                    this.draft = (e.target as HTMLInputElement).value;
                    if (this.validationError) this.validationError = '';
                  }}
                />
                <button
                  class="icon-btn toggle-btn"
                  type="button"
                  aria-label=${this.showKey ? 'Hide API key' : 'Show API key'}
                  aria-pressed=${this.showKey ? 'true' : 'false'}
                  @click=${() => {
                    this.showKey = !this.showKey;
                  }}
                >
                  ${this.showKey
                    ? html`
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path>
                          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path>
                          <line x1="1" y1="1" x2="23" y2="23"></line>
                        </svg>
                      `
                    : html`
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                          <circle cx="12" cy="12" r="3"></circle>
                        </svg>
                      `}
                </button>
              </div>
              ${this.validationError
                ? html`<p class="error" role="alert">${this.validationError}</p>`
                : ''}
            </div>

            <div class="field">
              <label for="gemini-model">Gemini model</label>
              <select
                id="gemini-model"
                class="model-select"
                .value=${this.selectedModel}
                @change=${(e: Event) => {
                  this.selectedModel = (e.target as HTMLSelectElement).value;
                }}
              >
                ${GEMINI_MODEL_OPTIONS.map(
                  (option) => html`
                    <option value=${option.id} ?selected=${option.id === this.selectedModel}>
                      ${option.label}
                    </option>
                  `,
                )}
              </select>
            </div>

            <div class="actions">
              ${this.hasSavedKey
                ? html`
                    <button
                      class="btn btn-danger"
                      type="button"
                      @click=${this.#onRemoveKey}
                    >
                      Remove key
                    </button>
                  `
                : ''}
              <button class="btn btn-primary" type="submit">Save</button>
            </div>
          </form>
        </div>
      </dialog>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'voice-settings-dialog': VoiceSettingsDialog;
  }
}
