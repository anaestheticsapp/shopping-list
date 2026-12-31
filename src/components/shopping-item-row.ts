import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { ShoppingItem } from '../state/types';

@customElement('shopping-item-row')
export class ShoppingItemRow extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }

    .row {
      display: flex;
      align-items: center;
      gap: 0.25rem;
      min-height: 52px;
      padding: 0.25rem 0.375rem;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
      transition: border-color 120ms ease, background-color 120ms ease;
    }

    .row.done {
      background: var(--bg-surface-done);
      border-color: transparent;
    }

    .row.dragging {
      opacity: 0.32;
      border-style: dashed;
      border-color: var(--accent);
    }

    .drag-handle {
      appearance: none;
      border: none;
      background: transparent;
      color: var(--text-muted);
      min-width: var(--touch-min);
      min-height: var(--touch-min);
      padding: 0;
      display: grid;
      place-items: center;
      border-radius: var(--radius-sm);
      touch-action: none;
      user-select: none;
      flex-shrink: 0;
    }

    .drag-handle:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -2px;
      color: var(--text-primary);
    }

    .check-label {
      display: flex;
      align-items: center;
      gap: 0.625rem;
      flex: 1;
      min-width: 0;
      min-height: var(--touch-min);
      padding: 0.25rem 0.25rem;
      cursor: pointer;
    }

    .check-input {
      appearance: none;
      width: 22px;
      height: 22px;
      margin: 0;
      flex-shrink: 0;
      border-radius: 6px;
      border: 2px solid var(--border-strong);
      background: transparent;
      display: grid;
      place-items: center;
      transition: background-color 120ms ease, border-color 120ms ease;
    }

    .check-input:checked {
      background: var(--accent);
      border-color: var(--accent);
    }

    .check-input:checked::after {
      content: '';
      width: 5px;
      height: 10px;
      border: solid var(--accent-ink);
      border-width: 0 2.5px 2.5px 0;
      transform: rotate(45deg) translate(-1px, -1px);
    }

    .check-input:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    .item-name {
      font-size: 1rem;
      color: var(--text-primary);
      word-break: break-word;
    }

    .row.done .item-name {
      color: var(--text-muted);
      text-decoration: line-through;
    }

    .actions {
      display: flex;
      align-items: center;
      flex-shrink: 0;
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
    }

    .icon-btn:active {
      background: var(--bg-surface-2);
    }

    .icon-btn.danger {
      color: var(--danger);
    }

    .icon-btn.confirm {
      color: var(--accent);
    }

    .icon-btn:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -2px;
    }

    .edit-form {
      display: flex;
      align-items: center;
      gap: 0.25rem;
      flex: 1;
      min-width: 0;
      padding-left: 0.375rem;
    }

    .edit-input {
      flex: 1;
      min-width: 0;
      min-height: var(--touch-min);
      padding: 0 0.625rem;
      border-radius: var(--radius-sm);
      border: 1px solid var(--accent);
      background: var(--bg-surface-2);
      color: var(--text-primary);
      font: inherit;
      font-size: 1rem;
    }

    .edit-input:focus {
      outline: none;
    }
  `;

  @property({ attribute: false })
  item!: ShoppingItem;

  @property({ type: Boolean })
  dragging = false;

  @state()
  protected editing = false;

  @state()
  protected draft = '';

  #startEdit(): void {
    this.draft = this.item.name;
    this.editing = true;
    this.updateComplete.then(() => {
      const input = this.renderRoot.querySelector<HTMLInputElement>('.edit-input');
      input?.focus();
      input?.select();
    });
  }

  #cancelEdit(): void {
    this.editing = false;
    this.draft = '';
  }

  #submitEdit(event: Event): void {
    event.preventDefault();
    const nextName = this.draft.trim();
    if (!nextName) {
      this.#cancelEdit();
      return;
    }

    const accepted = this.dispatchEvent(
      new CustomEvent('item-rename', {
        detail: { id: this.item.id, name: nextName },
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );

    if (accepted) {
      this.editing = false;
    }
  }

  #onEditKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.#cancelEdit();
    }
  }

  #onToggle(): void {
    this.dispatchEvent(
      new CustomEvent('item-toggle', {
        detail: { id: this.item.id },
        bubbles: true,
        composed: true,
      }),
    );
  }

  #onDelete(): void {
    this.dispatchEvent(
      new CustomEvent('item-delete', {
        detail: { id: this.item.id },
        bubbles: true,
        composed: true,
      }),
    );
  }

  #onHandlePointerDown(event: PointerEvent): void {
    if (this.item.group === 'done') return;
    event.preventDefault();
    const handleEl = event.currentTarget as HTMLElement;
    this.dispatchEvent(
      new CustomEvent('drag-handle-down', {
        detail: {
          id: this.item.id,
          name: this.item.name,
          pointerId: event.pointerId,
          clientY: event.clientY,
          handleEl,
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  #onHandleKeyDown(event: KeyboardEvent): void {
    if (this.item.group === 'done') return;
    let direction: 'up' | 'down' | 'toggle-group' | null = null;
    if (event.key === 'ArrowUp') direction = 'up';
    else if (event.key === 'ArrowDown') direction = 'down';
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') direction = 'toggle-group';

    if (!direction) return;
    event.preventDefault();
    this.dispatchEvent(
      new CustomEvent('item-keyboard-move', {
        detail: { id: this.item.id, direction },
        bubbles: true,
        composed: true,
      }),
    );
  }

  focusDragHandle(): void {
    const handle = this.renderRoot.querySelector<HTMLButtonElement>('[data-drag-handle]');
    handle?.focus();
  }

  override render() {
    const isDone = this.item.group === 'done';

    if (this.editing) {
      return html`
        <div class="row ${isDone ? 'done' : ''}">
          <form class="edit-form" @submit=${this.#submitEdit}>
            <input
              class="edit-input"
              type="text"
              aria-label="Edit item name"
              .value=${this.draft}
              @input=${(e: InputEvent) => {
                this.draft = (e.target as HTMLInputElement).value;
              }}
              @keydown=${this.#onEditKeyDown}
            />
            <button class="icon-btn confirm" type="submit" aria-label="Save name">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
            </button>
            <button class="icon-btn" type="button" aria-label="Cancel edit" @click=${this.#cancelEdit}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </form>
        </div>
      `;
    }

    return html`
      <div class="row ${isDone ? 'done' : ''} ${this.dragging ? 'dragging' : ''}">
        ${!isDone
          ? html`
              <button
                class="drag-handle"
                type="button"
                data-drag-handle
                aria-label="Reorder ${this.item.name}"
                @pointerdown=${this.#onHandlePointerDown}
                @keydown=${this.#onHandleKeyDown}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <circle cx="9" cy="6" r="1.75"></circle>
                  <circle cx="15" cy="6" r="1.75"></circle>
                  <circle cx="9" cy="12" r="1.75"></circle>
                  <circle cx="15" cy="12" r="1.75"></circle>
                  <circle cx="9" cy="18" r="1.75"></circle>
                  <circle cx="15" cy="18" r="1.75"></circle>
                </svg>
              </button>
            `
          : ''}

        <label class="check-label">
          <input
            class="check-input"
            type="checkbox"
            .checked=${isDone}
            @change=${this.#onToggle}
          />
          <span class="item-name">${this.item.name}</span>
        </label>

        <div class="actions">
          <button
            class="icon-btn"
            type="button"
            aria-label="Edit ${this.item.name}"
            @click=${this.#startEdit}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 20h9"></path>
              <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z"></path>
            </svg>
          </button>
          <button
            class="icon-btn danger"
            type="button"
            aria-label="Delete ${this.item.name}"
            @click=${this.#onDelete}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
              <path d="M10 11v6"></path>
              <path d="M14 11v6"></path>
              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>
            </svg>
          </button>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'shopping-item-row': ShoppingItemRow;
  }
}
