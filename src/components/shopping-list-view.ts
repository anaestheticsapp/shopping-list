import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import type { ShoppingStore } from '../state/shopping-store';
import type { ActiveGroup, ShoppingItem } from '../state/types';
import {
  GEMINI_MODEL,
  buildGeminiModelChain,
  extractItemsWithGemini,
} from '../voice/gemini-client';
import {
  isSpeechRecognitionSupported,
  startSpeechCapture,
  type SpeechSession,
} from '../voice/speech-capture';
import { VoiceError, type VoiceStatus } from '../voice/types';
import type { VoiceSettingsStore } from '../voice/voice-settings-store';
import {
  formatAddItemFeedback,
  formatRenameFeedback,
  formatVoiceAddFeedback,
  formatVoiceErrorFeedback,
  type ToastMessage,
} from './feedback';
import {
  computeDropTarget,
  computeKeyboardMove,
  measureDropZones,
  type DropTarget,
  type KeyboardMoveDirection,
} from './touch-reorder';
import type { ShoppingItemRow } from './shopping-item-row';
import './shopping-item-row';

interface DragHandleDetail {
  id: string;
  name: string;
  pointerId: number;
  clientY: number;
  handleEl: HTMLElement;
}

@customElement('shopping-list-view')
export class ShoppingListView extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }

    .add-form {
      display: flex;
      gap: 0.5rem;
      margin-bottom: 1.5rem;
    }

    .add-input {
      flex: 1;
      min-width: 0;
      min-height: 48px;
      padding: 0 0.875rem;
      border-radius: var(--radius-md);
      border: 1px solid var(--border-subtle);
      background: var(--bg-surface);
      color: var(--text-primary);
      font: inherit;
      font-size: 1rem;
    }

    .add-input::placeholder {
      color: var(--text-muted);
    }

    .add-input:focus {
      outline: 2px solid var(--accent);
      outline-offset: -1px;
      border-color: transparent;
    }

    .add-btn {
      min-height: 48px;
      padding: 0 1.125rem;
      border: none;
      border-radius: var(--radius-md);
      background: var(--accent);
      color: var(--accent-ink);
      font: inherit;
      font-weight: 700;
      cursor: pointer;
      flex-shrink: 0;
    }

    .add-btn:active {
      background: var(--accent-hover);
    }

    .add-btn:focus-visible {
      outline: 2px solid var(--text-primary);
      outline-offset: 2px;
    }

    .voice-btn {
      appearance: none;
      min-width: 48px;
      min-height: 48px;
      padding: 0;
      border-radius: var(--radius-md);
      border: 1px solid var(--border-subtle);
      background: var(--bg-surface);
      color: var(--text-primary);
      display: grid;
      place-items: center;
      cursor: pointer;
      flex-shrink: 0;
      transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
    }

    .voice-btn:active {
      background: var(--bg-surface-2);
    }

    .voice-btn:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    .voice-btn.listening {
      background: var(--danger-soft);
      border-color: var(--danger);
      color: var(--danger);
      animation: voice-pulse 1.4s ease-in-out infinite;
    }

    .voice-btn.processing {
      background: var(--accent-soft);
      border-color: var(--accent);
      color: var(--accent);
      cursor: progress;
    }

    .voice-btn:disabled {
      opacity: 0.78;
    }

    .voice-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      margin: -0.875rem 0 1.25rem;
      padding: 0.625rem 0.75rem;
      border-radius: var(--radius-md);
      background: var(--bg-surface-2);
      border: 1px solid var(--border-strong);
    }

    .voice-bar.listening {
      border-color: var(--danger);
    }

    .voice-bar.processing {
      border-color: var(--accent);
    }

    .voice-bar-text {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
      min-width: 0;
      flex: 1;
    }

    .voice-bar-label {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-secondary);
    }

    .voice-bar.listening .voice-bar-label {
      color: var(--danger);
    }

    .voice-bar.processing .voice-bar-label {
      color: var(--accent);
    }

    .voice-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: currentColor;
      flex-shrink: 0;
    }

    .voice-transcript {
      font-size: 0.9375rem;
      color: var(--text-primary);
      word-break: break-word;
    }

    .voice-cancel-btn {
      appearance: none;
      min-height: var(--touch-min);
      padding: 0 0.75rem;
      border-radius: var(--radius-sm);
      border: 1px solid var(--border-subtle);
      background: var(--bg-surface);
      color: var(--text-secondary);
      font: inherit;
      font-size: 0.875rem;
      font-weight: 600;
      cursor: pointer;
      flex-shrink: 0;
    }

    .voice-cancel-btn:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    @keyframes voice-pulse {
      0%,
      100% {
        box-shadow: 0 0 0 0 rgba(248, 113, 113, 0.35);
      }
      50% {
        box-shadow: 0 0 0 6px rgba(248, 113, 113, 0);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .voice-btn.listening {
        animation: none;
      }
    }

    .section {
      margin-bottom: 1.5rem;
      transition: opacity 120ms ease;
    }

    .section.done-blocked {
      opacity: 0.45;
    }

    .section-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      margin-bottom: 0.625rem;
    }

    .section-title {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 0;
      font-size: 0.875rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--text-secondary);
    }

    .section-title.now {
      color: var(--accent);
    }

    .section-title.later {
      color: var(--later-accent);
    }

    .count-pill {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 22px;
      height: 22px;
      padding: 0 0.4rem;
      border-radius: var(--radius-pill);
      background: var(--bg-surface-2);
      color: var(--text-secondary);
      font-size: 0.75rem;
      font-weight: 600;
      letter-spacing: 0;
    }

    .clear-done-btn {
      min-height: 36px;
      padding: 0 0.75rem;
      border-radius: var(--radius-sm);
      border: 1px solid var(--border-subtle);
      background: var(--danger-soft);
      color: var(--danger);
      font: inherit;
      font-size: 0.875rem;
      font-weight: 600;
      cursor: pointer;
    }

    .clear-done-btn:focus-visible {
      outline: 2px solid var(--danger);
      outline-offset: 2px;
    }

    .item-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      min-height: 52px;
    }

    .empty-state {
      margin: 0;
      padding: 0.875rem 1rem;
      border-radius: var(--radius-md);
      border: 1px dashed var(--border-subtle);
      color: var(--text-muted);
      font-size: 0.9375rem;
      transition: border-color 120ms ease, background-color 120ms ease, color 120ms ease;
    }

    .empty-state.drop-active-now {
      border-color: var(--accent);
      background: var(--accent-soft);
      color: var(--text-primary);
    }

    .empty-state.drop-active-later {
      border-color: var(--later-accent);
      background: var(--later-soft);
      color: var(--text-primary);
    }

    .drop-line {
      height: 3px;
      border-radius: var(--radius-pill);
      margin: -2px 0;
      pointer-events: none;
    }

    .drop-line.now {
      background: var(--accent);
    }

    .drop-line.later {
      background: var(--later-accent);
    }

    .drag-ghost {
      position: fixed;
      left: 1rem;
      right: 1rem;
      max-width: 568px;
      margin: 0 auto;
      z-index: 40;
      pointer-events: none;
      display: flex;
      align-items: center;
      gap: 0.625rem;
      min-height: 52px;
      padding: 0.625rem 1rem;
      border-radius: var(--radius-md);
      background: var(--bg-surface-2);
      border: 1.5px solid var(--accent);
      color: var(--text-primary);
      font-weight: 600;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.55);
      transform: translateY(-50%);
    }

    .drag-ghost.blocked {
      border-color: var(--danger);
      opacity: 0.78;
    }

    .drag-ghost-hint {
      margin-left: auto;
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--danger);
    }
  `;

  @property({ attribute: false })
  store!: ShoppingStore;

  @property({ attribute: false })
  voiceSettingsStore?: VoiceSettingsStore;

  @property({ attribute: false })
  items: ShoppingItem[] = [];

  @state()
  protected inputValue = '';

  @state()
  protected voiceStatus: VoiceStatus = 'idle';

  @state()
  protected voiceTranscript = '';

  @state()
  protected draggedId: string | null = null;

  @state()
  protected draggedName = '';

  @state()
  protected dragClientY = 0;

  @state()
  protected dropTarget: DropTarget | null = null;

  #activePointerId: number | null = null;
  #capturedHandle: HTMLElement | null = null;
  #speechSession: SpeechSession | null = null;
  #geminiAbort: AbortController | null = null;

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#cleanupDrag();
    this.#cancelVoice();
  }

  #emitToast(toast: ToastMessage | null): void {
    if (!toast) return;
    this.dispatchEvent(
      new CustomEvent('show-toast', {
        detail: toast,
        bubbles: true,
        composed: true,
      }),
    );
  }

  #onSubmit(event: Event): void {
    event.preventDefault();
    const result = this.store.addItem(this.inputValue);
    if (result.outcome !== 'invalid') {
      this.inputValue = '';
    }
    this.#emitToast(formatAddItemFeedback(result));
  }

  #cancelVoice(): void {
    this.#speechSession?.cancel();
    this.#speechSession = null;
    this.#geminiAbort?.abort();
    this.#geminiAbort = null;
    this.voiceStatus = 'idle';
    this.voiceTranscript = '';
  }

  async #onVoiceClick(): Promise<void> {
    if (this.voiceStatus === 'listening') {
      this.#speechSession?.stop();
      return;
    }
    if (this.voiceStatus === 'processing') {
      return;
    }

    if (!isSpeechRecognitionSupported()) {
      this.#emitToast(formatVoiceErrorFeedback('unsupported'));
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.#emitToast(formatVoiceErrorFeedback('offline'));
      return;
    }

    const apiKey = this.voiceSettingsStore?.getApiKey() ?? null;
    if (!apiKey) {
      this.dispatchEvent(
        new CustomEvent('open-voice-settings', {
          detail: { notice: 'Paste your Gemini API key to enable voice input.' },
          bubbles: true,
          composed: true,
        }),
      );
      return;
    }

    this.voiceStatus = 'listening';
    this.voiceTranscript = '';

    let session: SpeechSession;
    try {
      session = startSpeechCapture({
        lang: 'en-GB',
        onInterim: (text) => {
          this.voiceTranscript = text;
        },
      });
    } catch (error) {
      this.voiceStatus = 'idle';
      const code = error instanceof VoiceError ? error.code : 'unsupported';
      this.#emitToast(formatVoiceErrorFeedback(code));
      return;
    }

    this.#speechSession = session;

    try {
      const transcript = await session.promise;
      this.#speechSession = null;

      if (!transcript.trim()) {
        this.#emitToast(formatVoiceErrorFeedback('no-speech'));
        return;
      }

      this.voiceTranscript = transcript;
      this.voiceStatus = 'processing';

      const abortController = new AbortController();
      this.#geminiAbort = abortController;

      const preferredModel = this.voiceSettingsStore?.getModel() ?? GEMINI_MODEL;
      const extracted = await extractItemsWithGemini({
        apiKey,
        transcript,
        existingItems: this.items.map((item) => item.name),
        models: buildGeminiModelChain(preferredModel),
        signal: abortController.signal,
      });

      const summary = this.store.addItems(extracted);
      this.#emitToast(formatVoiceAddFeedback(summary));
    } catch (error) {
      if (error instanceof VoiceError) {
        this.#emitToast(
          formatVoiceErrorFeedback(error.code, {
            status: error.status,
            detail: error.detail,
          }),
        );
      } else {
        this.#emitToast(formatVoiceErrorFeedback('network'));
      }
    } finally {
      this.#speechSession = null;
      this.#geminiAbort = null;
      this.voiceStatus = 'idle';
      this.voiceTranscript = '';
    }
  }

  #onToggle(event: CustomEvent<{ id: string }>): void {
    this.store.toggleItem(event.detail.id);
  }

  #onRename(event: CustomEvent<{ id: string; name: string }>): void {
    const result = this.store.renameItem(event.detail.id, event.detail.name);
    if (result.outcome !== 'renamed') {
      event.preventDefault();
      this.#emitToast(formatRenameFeedback(result));
    }
  }

  #onDelete(event: CustomEvent<{ id: string }>): void {
    this.store.deleteItem(event.detail.id);
  }

  #onClearDone(): void {
    const removed = this.store.clearDone();
    if (removed > 0) {
      this.#emitToast({
        text: `Deleted ${removed} done ${removed === 1 ? 'item' : 'items'}`,
        tone: 'info',
      });
    }
  }

  #onDragHandleDown(event: CustomEvent<DragHandleDetail>): void {
    const { id, name, pointerId, clientY, handleEl } = event.detail;
    const item = this.items.find((entry) => entry.id === id);
    if (!item || item.group === 'done') return;

    this.#activePointerId = pointerId;
    this.#capturedHandle = handleEl;
    try {
      handleEl.setPointerCapture(pointerId);
    } catch {
      // Synthetic pointer events in tests may not have an active pointer id
    }

    this.draggedId = id;
    this.draggedName = name;
    this.dragClientY = clientY;
    this.#updateDropTarget(clientY);

    window.addEventListener('pointermove', this.#onPointerMove);
    window.addEventListener('pointerup', this.#onPointerUp);
    window.addEventListener('pointercancel', this.#onPointerCancel);
  }

  #onPointerMove = (event: PointerEvent): void => {
    if (this.draggedId === null) return;
    if (this.#activePointerId !== null && event.pointerId !== this.#activePointerId) return;

    this.dragClientY = event.clientY;
    this.#autoScroll(event.clientY);
    this.#updateDropTarget(event.clientY);
  };

  #onPointerUp = (event: PointerEvent): void => {
    if (this.draggedId === null) return;
    if (this.#activePointerId !== null && event.pointerId !== this.#activePointerId) return;

    const id = this.draggedId;
    this.#updateDropTarget(event.clientY);
    const target = this.dropTarget;

    this.#cleanupDrag();

    if (target) {
      this.store.moveItem(id, target.group, target.index);
    }
  };

  #onPointerCancel = (): void => {
    this.#cleanupDrag();
  };

  #autoScroll(clientY: number): void {
    const edge = 72;
    const bottomEdge = window.innerHeight - 110;
    if (clientY < edge) {
      window.scrollBy(0, -10);
    } else if (clientY > bottomEdge) {
      window.scrollBy(0, 10);
    }
  }

  #updateDropTarget(clientY: number): void {
    if (!this.draggedId || !this.shadowRoot) return;
    const { zones, doneTop } = measureDropZones(this.shadowRoot);
    this.dropTarget = computeDropTarget(clientY, this.draggedId, zones, doneTop);
  }

  #cleanupDrag(): void {
    if (this.#capturedHandle && this.#activePointerId !== null) {
      try {
        this.#capturedHandle.releasePointerCapture(this.#activePointerId);
      } catch {
        // Ignore if pointer capture was already released
      }
    }
    this.#capturedHandle = null;
    this.#activePointerId = null;
    this.draggedId = null;
    this.draggedName = '';
    this.dropTarget = null;

    window.removeEventListener('pointermove', this.#onPointerMove);
    window.removeEventListener('pointerup', this.#onPointerUp);
    window.removeEventListener('pointercancel', this.#onPointerCancel);
  }

  #onKeyboardMove(event: CustomEvent<{ id: string; direction: KeyboardMoveDirection }>): void {
    const { id, direction } = event.detail;
    const next = computeKeyboardMove(id, direction, this.items);
    if (!next) return;

    this.store.moveItem(id, next.group, next.index);
    this.updateComplete.then(() => {
      const row = this.shadowRoot?.querySelector<ShoppingItemRow>(
        `li[data-item-id="${id}"] shopping-item-row`,
      );
      row?.focusDragHandle();
    });
  }

  #renderDropLine(group: ActiveGroup) {
    return html`<li class="drop-line ${group}" aria-hidden="true"></li>`;
  }

  #renderActiveList(items: ShoppingItem[], group: ActiveGroup, emptyMessage: string) {
    const isDropGroup = this.draggedId !== null && this.dropTarget?.group === group;

    if (items.length === 0) {
      return html`
        <div class="item-list" data-drop-group=${group}>
          <p class="empty-state ${isDropGroup ? `drop-active-${group}` : ''}">
            ${isDropGroup ? `Drop here to move to ${group === 'now' ? 'Now' : 'Later'}` : emptyMessage}
          </p>
        </div>
      `;
    }

    // Track visual index among non-dragged items so the drop line lands at the exact insertion slot
    let nonDraggedSlot = 0;
    const targetIndex = isDropGroup ? this.dropTarget!.index : -1;
    const remainingCount = items.filter((item) => item.id !== this.draggedId).length;

    return html`
      <ul class="item-list" role="list" data-drop-group=${group}>
        ${repeat(
          items,
          (item) => item.id,
          (item) => {
            const isDragged = item.id === this.draggedId;
            const showBefore = isDropGroup && !isDragged && nonDraggedSlot === targetIndex;
            if (!isDragged) {
              nonDraggedSlot += 1;
            }
            return html`
              ${showBefore ? this.#renderDropLine(group) : ''}
              <li data-item-id=${item.id} data-item-group=${item.group}>
                <shopping-item-row
                  .item=${item}
                  .dragging=${isDragged}
                  @item-toggle=${this.#onToggle}
                  @item-rename=${this.#onRename}
                  @item-delete=${this.#onDelete}
                  @drag-handle-down=${this.#onDragHandleDown}
                  @item-keyboard-move=${this.#onKeyboardMove}
                ></shopping-item-row>
              </li>
            `;
          },
        )}
        ${isDropGroup && targetIndex >= remainingCount ? this.#renderDropLine(group) : ''}
      </ul>
    `;
  }

  #renderDoneList(items: ShoppingItem[]) {
    if (items.length === 0) {
      return html`
        <div class="item-list" data-drop-group="done">
          <p class="empty-state">Tick items off as you shop.</p>
        </div>
      `;
    }

    return html`
      <ul class="item-list" role="list" data-drop-group="done">
        ${repeat(
          items,
          (item) => item.id,
          (item) => html`
            <li data-item-id=${item.id} data-item-group="done">
              <shopping-item-row
                .item=${item}
                @item-toggle=${this.#onToggle}
                @item-rename=${this.#onRename}
                @item-delete=${this.#onDelete}
              ></shopping-item-row>
            </li>
          `,
        )}
      </ul>
    `;
  }

  override render() {
    const nowItems = this.items.filter((i) => i.group === 'now');
    const laterItems = this.items.filter((i) => i.group === 'later');
    const doneItems = this.items.filter((i) => i.group === 'done');
    const isDragging = this.draggedId !== null;
    const isBlocked = isDragging && this.dropTarget === null;

    const isVoiceListening = this.voiceStatus === 'listening';
    const isVoiceProcessing = this.voiceStatus === 'processing';
    const voiceAriaLabel = isVoiceListening
      ? 'Stop listening and add items'
      : isVoiceProcessing
        ? 'Understanding voice input'
        : 'Add items by voice';

    return html`
      <form class="add-form" @submit=${this.#onSubmit}>
        <input
          class="add-input"
          type="text"
          placeholder="Add an item..."
          aria-label="Add shopping item"
          enterkeyhint="done"
          autocomplete="off"
          .value=${this.inputValue}
          @input=${(e: InputEvent) => {
            this.inputValue = (e.target as HTMLInputElement).value;
          }}
        />
        <button class="add-btn" type="submit">Add</button>
        <button
          class="voice-btn ${this.voiceStatus}"
          type="button"
          aria-label=${voiceAriaLabel}
          aria-pressed=${isVoiceListening ? 'true' : 'false'}
          aria-busy=${isVoiceProcessing ? 'true' : 'false'}
          ?disabled=${isVoiceProcessing}
          @click=${this.#onVoiceClick}
        >
          ${isVoiceListening
            ? html`
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <rect x="6" y="6" width="12" height="12" rx="2.5"></rect>
                </svg>
              `
            : html`
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
                  <line x1="12" y1="19" x2="12" y2="23"></line>
                  <line x1="8" y1="23" x2="16" y2="23"></line>
                </svg>
              `}
        </button>
      </form>

      ${this.voiceStatus !== 'idle'
        ? html`
            <div class="voice-bar ${this.voiceStatus}" role="status" aria-live="polite">
              <div class="voice-bar-text">
                <span class="voice-bar-label">
                  <span class="voice-dot" aria-hidden="true"></span>
                  ${isVoiceListening ? 'Listening…' : 'Understanding…'}
                </span>
                <span class="voice-transcript">
                  ${this.voiceTranscript || 'Speak the items or meal you need'}
                </span>
              </div>
              <button
                class="voice-cancel-btn"
                type="button"
                @click=${this.#cancelVoice}
              >
                Cancel
              </button>
            </div>
          `
        : ''}

      <section class="section" aria-labelledby="heading-now" data-group="now">
        <div class="section-header">
          <h2 id="heading-now" class="section-title now">
            Now <span class="count-pill">${nowItems.length}</span>
          </h2>
        </div>
        ${this.#renderActiveList(nowItems, 'now', 'Nothing in Now yet — add an item above.')}
      </section>

      <section class="section" aria-labelledby="heading-later" data-group="later">
        <div class="section-header">
          <h2 id="heading-later" class="section-title later">
            Later <span class="count-pill">${laterItems.length}</span>
          </h2>
        </div>
        ${this.#renderActiveList(laterItems, 'later', 'No items saved for later.')}
      </section>

      <section
        class="section ${isDragging ? 'done-blocked' : ''}"
        aria-labelledby="heading-done"
        data-group="done"
      >
        <div class="section-header">
          <h2 id="heading-done" class="section-title">
            Done <span class="count-pill">${doneItems.length}</span>
          </h2>
          ${doneItems.length > 0
            ? html`
                <button class="clear-done-btn" type="button" @click=${this.#onClearDone}>
                  Delete all done
                </button>
              `
            : ''}
        </div>
        ${this.#renderDoneList(doneItems)}
      </section>

      ${isDragging
        ? html`
            <div
              class="drag-ghost ${isBlocked ? 'blocked' : ''}"
              style="top: ${this.dragClientY}px"
              aria-hidden="true"
            >
              <span>${this.draggedName}</span>
              ${isBlocked ? html`<span class="drag-ghost-hint">Can't drop in Done</span>` : ''}
            </div>
          `
        : ''}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'shopping-list-view': ShoppingListView;
  }
}
