import { LitElement, css, html, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import type { ShoppingStore } from '../state/shopping-store';
import type { ItemGroup, Recipe, ShoppingItem } from '../state/types';
import { formatBatchFeedback } from './feedback';
import { getRecipeItemStatus } from './recipe-helpers';

const STATUS_LABELS: Record<ItemGroup, string> = {
  now: 'In Now',
  later: 'In Later',
  done: 'Done',
};

@customElement('recipe-detail')
export class RecipeDetail extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }

    .back-btn {
      appearance: none;
      border: 1px solid var(--border-subtle);
      background: var(--bg-surface);
      color: var(--text-primary);
      min-height: var(--touch-min);
      padding: 0 0.875rem;
      border-radius: var(--radius-sm);
      font: inherit;
      font-size: 0.9375rem;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      cursor: pointer;
      margin-bottom: 1rem;
    }

    .back-btn:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    .recipe-title {
      margin: 0 0 1rem;
      font-size: 1.5rem;
      font-weight: 700;
      letter-spacing: -0.02em;
    }

    .shopping-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
      padding: 1rem;
      margin-bottom: 1.5rem;
    }

    .card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      margin-bottom: 0.75rem;
    }

    .card-title {
      margin: 0;
      font-size: 0.875rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--accent);
    }

    .count-pill {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 22px;
      height: 22px;
      padding: 0 0.45rem;
      border-radius: var(--radius-pill);
      background: var(--bg-surface-2);
      color: var(--text-secondary);
      font-size: 0.75rem;
      font-weight: 600;
    }

    .shopping-list {
      list-style: none;
      margin: 0 0 1rem;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .shopping-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      min-height: var(--touch-min);
      padding: 0.25rem 0.5rem;
      border-radius: var(--radius-sm);
      cursor: pointer;
    }

    .shopping-row:active {
      background: var(--bg-surface-2);
    }

    .row-left {
      display: flex;
      align-items: center;
      gap: 0.625rem;
      min-width: 0;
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

    .status-badge {
      flex-shrink: 0;
      padding: 0.15rem 0.5rem;
      border-radius: var(--radius-pill);
      font-size: 0.75rem;
      font-weight: 600;
    }

    .status-badge.now {
      background: var(--accent-soft);
      color: var(--accent);
    }

    .status-badge.later {
      background: var(--later-soft);
      color: var(--later-accent);
    }

    .status-badge.done {
      background: var(--bg-surface-2);
      color: var(--text-muted);
    }

    .actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.5rem;
    }

    .btn {
      min-height: 46px;
      padding: 0 0.875rem;
      border-radius: var(--radius-md);
      font: inherit;
      font-size: 0.9375rem;
      font-weight: 700;
      cursor: pointer;
    }

    .btn-primary {
      border: none;
      background: var(--accent);
      color: var(--accent-ink);
    }

    .btn-primary:active {
      background: var(--accent-hover);
    }

    .btn-secondary {
      border: 1px solid var(--border-strong);
      background: var(--bg-surface-2);
      color: var(--text-primary);
    }

    .btn:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }

    .btn:focus-visible {
      outline: 2px solid var(--text-primary);
      outline-offset: 2px;
    }

    .recipe-body {
      color: var(--text-primary);
      line-height: 1.65;
    }

    .recipe-body h2 {
      margin: 1.5rem 0 0.5rem;
      font-size: 1.125rem;
      font-weight: 700;
      color: var(--text-primary);
      border-bottom: 1px solid var(--border-subtle);
      padding-bottom: 0.375rem;
    }

    .recipe-body h3 {
      margin: 1.25rem 0 0.375rem;
      font-size: 1rem;
      font-weight: 700;
    }

    .recipe-body p {
      margin: 0 0 0.875rem;
      color: var(--text-secondary);
    }

    .recipe-body ul,
    .recipe-body ol {
      margin: 0 0 1rem;
      padding-left: 1.25rem;
      color: var(--text-secondary);
    }

    .recipe-body li {
      margin-bottom: 0.4rem;
    }

    .recipe-body strong {
      color: var(--text-primary);
    }

    .recipe-body a {
      color: var(--accent);
    }

    .recipe-body blockquote {
      margin: 0 0 1rem;
      padding: 0.5rem 0.875rem;
      border-left: 3px solid var(--accent);
      background: var(--bg-surface);
      border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
    }
  `;

  @property({ attribute: false })
  recipe!: Recipe;

  @property({ attribute: false })
  store!: ShoppingStore;

  @property({ attribute: false })
  items: ShoppingItem[] = [];

  @state()
  protected selected = new Set<string>();

  override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('recipe')) {
      this.selected = new Set();
    }
  }

  #toggleSelection(itemName: string): void {
    const next = new Set(this.selected);
    if (next.has(itemName)) {
      next.delete(itemName);
    } else {
      next.add(itemName);
    }
    this.selected = next;
  }

  #addItems(names: string[]): void {
    const summary = this.store.addMany(names);
    this.selected = new Set();
    this.dispatchEvent(
      new CustomEvent('show-toast', {
        detail: formatBatchFeedback(summary),
        bubbles: true,
        composed: true,
      }),
    );
  }

  #onAddAll(): void {
    this.#addItems(this.recipe.shopping);
  }

  #onAddSelected(): void {
    const chosen = this.recipe.shopping.filter((name) => this.selected.has(name));
    if (chosen.length === 0) return;
    this.#addItems(chosen);
  }

  #onBack(): void {
    this.dispatchEvent(
      new CustomEvent('recipe-close', {
        bubbles: true,
        composed: true,
      }),
    );
  }

  override render() {
    const selectedCount = this.selected.size;

    return html`
      <button class="back-btn" type="button" @click=${this.#onBack}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="15 18 9 12 15 6"></polyline>
        </svg>
        Recipes
      </button>

      <h2 class="recipe-title">${this.recipe.title}</h2>

      <section class="shopping-card" aria-label="Shopping items for ${this.recipe.title}">
        <div class="card-header">
          <h3 class="card-title">Shopping items</h3>
          <span class="count-pill">${this.recipe.shopping.length}</span>
        </div>

        <ul class="shopping-list" role="list">
          ${this.recipe.shopping.map((name) => {
            const status = getRecipeItemStatus(name, this.items);
            const checked = this.selected.has(name);
            return html`
              <li>
                <label class="shopping-row">
                  <span class="row-left">
                    <input
                      class="check-input"
                      type="checkbox"
                      .checked=${checked}
                      @change=${() => this.#toggleSelection(name)}
                    />
                    <span>${name}</span>
                  </span>
                  ${status
                    ? html`<span class="status-badge ${status}">${STATUS_LABELS[status]}</span>`
                    : ''}
                </label>
              </li>
            `;
          })}
        </ul>

        <div class="actions">
          <button
            class="btn btn-primary"
            type="button"
            ?disabled=${this.recipe.shopping.length === 0}
            @click=${this.#onAddAll}
          >
            Add all
          </button>
          <button
            class="btn btn-secondary"
            type="button"
            ?disabled=${selectedCount === 0}
            @click=${this.#onAddSelected}
          >
            Add selected${selectedCount > 0 ? ` (${selectedCount})` : ''}
          </button>
        </div>
      </section>

      <article class="recipe-body">${unsafeHTML(this.recipe.bodyHtml)}</article>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'recipe-detail': RecipeDetail;
  }
}
