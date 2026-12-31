import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { ShoppingStore } from '../state/shopping-store';
import type { Recipe, ShoppingItem } from '../state/types';
import { filterRecipes } from './recipe-helpers';
import './recipe-detail';

@customElement('cooking-view')
export class CookingView extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }

    .search-input {
      width: 100%;
      min-height: 48px;
      padding: 0 0.875rem;
      margin-bottom: 1rem;
      border-radius: var(--radius-md);
      border: 1px solid var(--border-subtle);
      background: var(--bg-surface);
      color: var(--text-primary);
      font: inherit;
      font-size: 1rem;
    }

    .search-input::placeholder {
      color: var(--text-muted);
    }

    .search-input:focus {
      outline: 2px solid var(--accent);
      outline-offset: -1px;
      border-color: transparent;
    }

    .recipe-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 0.625rem;
    }

    .recipe-card {
      width: 100%;
      text-align: left;
      appearance: none;
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
      background: var(--bg-surface);
      color: var(--text-primary);
      padding: 0.875rem 1rem;
      min-height: 64px;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
    }

    .recipe-card:active {
      background: var(--bg-surface-2);
    }

    .recipe-card:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    .recipe-card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }

    .recipe-name {
      font-size: 1.0625rem;
      font-weight: 700;
    }

    .item-count {
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--accent);
      background: var(--accent-soft);
      padding: 0.15rem 0.5rem;
      border-radius: var(--radius-pill);
      flex-shrink: 0;
    }

    .preview-items {
      font-size: 0.875rem;
      color: var(--text-secondary);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .empty-state {
      margin: 0;
      padding: 1.25rem 1rem;
      border-radius: var(--radius-md);
      border: 1px dashed var(--border-subtle);
      color: var(--text-muted);
      text-align: center;
    }
  `;

  @property({ attribute: false })
  recipes: readonly Recipe[] = [];

  @property({ attribute: false })
  store!: ShoppingStore;

  @property({ attribute: false })
  items: ShoppingItem[] = [];

  @state()
  protected query = '';

  @state()
  protected selectedSlug: string | null = null;

  #onOpenRecipe(slug: string): void {
    this.selectedSlug = slug;
    window.scrollTo({ top: 0 });
  }

  #onCloseRecipe(): void {
    this.selectedSlug = null;
  }

  override render() {
    if (this.selectedSlug) {
      const recipe = this.recipes.find((entry) => entry.slug === this.selectedSlug);
      if (recipe) {
        return html`
          <recipe-detail
            .recipe=${recipe}
            .store=${this.store}
            .items=${this.items}
            @recipe-close=${this.#onCloseRecipe}
          ></recipe-detail>
        `;
      }
    }

    const filtered = filterRecipes(this.recipes, this.query);

    return html`
      <input
        class="search-input"
        type="search"
        placeholder="Search recipes or ingredients..."
        aria-label="Search recipes"
        .value=${this.query}
        @input=${(e: InputEvent) => {
          this.query = (e.target as HTMLInputElement).value;
        }}
      />

      ${filtered.length === 0
        ? html`
            <p class="empty-state">
              ${this.recipes.length === 0
                ? 'No recipes yet — add markdown files to recipes/ in your repo.'
                : 'No matching recipes found.'}
            </p>
          `
        : html`
            <ul class="recipe-list" role="list">
              ${filtered.map(
                (recipe) => html`
                  <li>
                    <button
                      class="recipe-card"
                      type="button"
                      @click=${() => this.#onOpenRecipe(recipe.slug)}
                    >
                      <div class="recipe-card-top">
                        <span class="recipe-name">${recipe.title}</span>
                        <span class="item-count">
                          ${recipe.shopping.length} ${recipe.shopping.length === 1 ? 'item' : 'items'}
                        </span>
                      </div>
                      <span class="preview-items">${recipe.shopping.join(' · ')}</span>
                    </button>
                  </li>
                `,
              )}
            </ul>
          `}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'cooking-view': CookingView;
  }
}
