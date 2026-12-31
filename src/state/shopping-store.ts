import { cleanItemName, normalizeItemKey } from './normalize';
import type {
  ActiveGroup,
  AddItemInput,
  AddItemResult,
  AddItemsResult,
  AddManyResult,
  ItemGroup,
  PersistedStateV1,
  RenameItemResult,
  ShoppingItem,
  StorageLike,
} from './types';

export const STORAGE_KEY = 'shopping-list:v1';

const GROUP_RANK: Record<ItemGroup, number> = {
  now: 0,
  later: 1,
  done: 2,
};

function isValidGroup(value: unknown): value is ItemGroup {
  return value === 'now' || value === 'later' || value === 'done';
}

function isActiveGroup(value: unknown): value is ActiveGroup {
  return value === 'now' || value === 'later';
}

export class ShoppingStore {
  #items: ShoppingItem[] = [];
  #listeners = new Set<() => void>();
  readonly #storage: StorageLike | null;

  constructor(storage?: StorageLike) {
    this.#storage = storage ?? (typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null);
    this.#items = this.#load();
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getItems(group?: ItemGroup): ShoppingItem[] {
    const filtered = group ? this.#items.filter((item) => item.group === group) : [...this.#items];
    return filtered
      .sort((a, b) => GROUP_RANK[a.group] - GROUP_RANK[b.group] || a.order - b.order)
      .map((item) => ({ ...item }));
  }

  findByName(rawName: string): ShoppingItem | undefined {
    const key = normalizeItemKey(rawName);
    if (!key) return undefined;
    const found = this.#items.find((item) => normalizeItemKey(item.name) === key);
    return found ? { ...found } : undefined;
  }

  addItem(rawName: string, targetGroup: ActiveGroup = 'now'): AddItemResult {
    const result = this.#addItemInternal(rawName, targetGroup);
    if (result.outcome === 'added' || result.outcome === 'promoted') {
      this.#commit();
    }
    return result;
  }

  addMany(rawNames: string[]): AddManyResult {
    const { added, promoted, skippedNow, skippedDone, invalid } = this.addItems(
      rawNames.map((name) => ({ name, group: 'now' as const })),
    );
    return { added, promoted, skippedNow, skippedDone, invalid };
  }

  addItems(entries: ReadonlyArray<AddItemInput>): AddItemsResult {
    const summary: AddItemsResult = {
      added: [],
      promoted: [],
      skippedNow: [],
      skippedLater: [],
      skippedDone: [],
      invalid: 0,
    };

    let mutated = false;
    for (const entry of entries) {
      const targetGroup: ActiveGroup = entry.group === 'later' ? 'later' : 'now';
      const result = this.#addItemInternal(entry.name, targetGroup);
      switch (result.outcome) {
        case 'added':
          summary.added.push(result.item!.name);
          mutated = true;
          break;
        case 'promoted':
          summary.promoted.push(result.item!.name);
          mutated = true;
          break;
        case 'skipped-now':
          summary.skippedNow.push(result.item!.name);
          break;
        case 'skipped-later':
          summary.skippedLater.push(result.item!.name);
          break;
        case 'skipped-done':
          summary.skippedDone.push(result.item!.name);
          break;
        case 'invalid':
          summary.invalid += 1;
          break;
      }
    }

    if (mutated) {
      this.#commit();
    }

    return summary;
  }

  toggleItem(id: string): ShoppingItem | undefined {
    const item = this.#items.find((entry) => entry.id === id);
    if (!item) return undefined;

    if (item.group === 'done') {
      const target: ActiveGroup = item.previousGroup ?? 'now';
      const nextOrder = this.#items.filter((entry) => entry.group === target).length;
      item.group = target;
      item.previousGroup = undefined;
      item.order = nextOrder;
      this.#reindexGroup('done');
      this.#reindexGroup(target);
    } else {
      const prev: ActiveGroup = item.group;
      const nextOrder = this.#items.filter((entry) => entry.group === 'done').length;
      item.previousGroup = prev;
      item.group = 'done';
      item.order = nextOrder;
      this.#reindexGroup(prev);
      this.#reindexGroup('done');
    }

    this.#commit();
    return { ...item };
  }

  renameItem(id: string, rawName: string): RenameItemResult {
    const item = this.#items.find((entry) => entry.id === id);
    if (!item) return { outcome: 'not-found' };

    const cleaned = cleanItemName(rawName);
    if (!cleaned) return { outcome: 'invalid' };

    const key = cleaned.toLowerCase();
    const conflict = this.#items.find(
      (entry) => entry.id !== id && normalizeItemKey(entry.name) === key,
    );
    if (conflict) return { outcome: 'duplicate' };

    item.name = cleaned;
    this.#commit();
    return { outcome: 'renamed', item: { ...item } };
  }

  deleteItem(id: string): boolean {
    const idx = this.#items.findIndex((entry) => entry.id === id);
    if (idx === -1) return false;

    const [removed] = this.#items.splice(idx, 1);
    if (removed) {
      this.#reindexGroup(removed.group);
    }
    this.#commit();
    return true;
  }

  clearDone(): number {
    const before = this.#items.length;
    this.#items = this.#items.filter((entry) => entry.group !== 'done');
    const removed = before - this.#items.length;
    if (removed > 0) {
      this.#commit();
    }
    return removed;
  }

  moveItem(id: string, targetGroup: ItemGroup, targetIndex: number): boolean {
    if (!isActiveGroup(targetGroup)) return false;

    const item = this.#items.find((entry) => entry.id === id);
    if (!item || !isActiveGroup(item.group)) return false;

    const sourceGroup = item.group;
    const targetList = this.#items
      .filter((entry) => entry.group === targetGroup && entry.id !== id)
      .sort((a, b) => a.order - b.order);

    const clampedIndex = Math.max(0, Math.min(targetIndex, targetList.length));
    item.group = targetGroup;
    targetList.splice(clampedIndex, 0, item);
    targetList.forEach((entry, index) => {
      entry.order = index;
    });

    if (sourceGroup !== targetGroup) {
      this.#reindexGroup(sourceGroup);
    }

    this.#commit();
    return true;
  }

  #addItemInternal(rawName: string, targetGroup: ActiveGroup): AddItemResult {
    const cleaned = cleanItemName(rawName);
    if (!cleaned) return { outcome: 'invalid' };

    const key = cleaned.toLowerCase();
    const existing = this.#items.find((entry) => normalizeItemKey(entry.name) === key);

    if (existing) {
      if (existing.group === 'now') {
        return { outcome: 'skipped-now', item: { ...existing } };
      }
      if (existing.group === 'done') {
        return { outcome: 'skipped-done', item: { ...existing } };
      }
      if (targetGroup === 'later') {
        return { outcome: 'skipped-later', item: { ...existing } };
      }
      // Existing in 'later' and requested for 'now' -> promote to 'now'
      existing.group = 'now';
      existing.order = this.#items.filter((entry) => entry.group === 'now' && entry.id !== existing.id).length;
      this.#reindexGroup('later');
      this.#reindexGroup('now');
      return { outcome: 'promoted', item: { ...existing } };
    }

    const newItem: ShoppingItem = {
      id: crypto.randomUUID(),
      name: cleaned,
      group: targetGroup,
      order: this.#items.filter((entry) => entry.group === targetGroup).length,
    };
    this.#items.push(newItem);
    return { outcome: 'added', item: { ...newItem } };
  }

  #reindexGroup(group: ItemGroup): void {
    this.#items
      .filter((entry) => entry.group === group)
      .sort((a, b) => a.order - b.order)
      .forEach((entry, index) => {
        entry.order = index;
      });
  }

  #commit(): void {
    this.#save();
    for (const listener of this.#listeners) {
      listener();
    }
  }

  #save(): void {
    if (!this.#storage) return;
    const payload: PersistedStateV1 = {
      version: 1,
      items: this.#items,
    };
    try {
      this.#storage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota / privacy mode write errors
    }
  }

  #load(): ShoppingItem[] {
    if (!this.#storage) return [];
    const raw = this.#storage.getItem(STORAGE_KEY);
    if (!raw) return [];

    try {
      const parsed = JSON.parse(raw) as Partial<PersistedStateV1>;
      if (parsed.version !== 1 || !Array.isArray(parsed.items)) {
        return [];
      }

      const seenKeys = new Set<string>();
      const valid: ShoppingItem[] = [];

      for (const entry of parsed.items) {
        if (!entry || typeof entry !== 'object') continue;
        if (typeof entry.id !== 'string' || !entry.id) continue;
        if (typeof entry.name !== 'string') continue;

        const cleaned = cleanItemName(entry.name);
        if (!cleaned) continue;

        const key = cleaned.toLowerCase();
        if (seenKeys.has(key)) continue;

        if (!isValidGroup(entry.group)) continue;

        const previousGroup = isActiveGroup(entry.previousGroup) ? entry.previousGroup : undefined;
        const order = typeof entry.order === 'number' && Number.isFinite(entry.order) ? entry.order : valid.length;

        seenKeys.add(key);
        valid.push({
          id: entry.id,
          name: cleaned,
          group: entry.group,
          previousGroup: entry.group === 'done' ? previousGroup : undefined,
          order,
        });
      }

      (['now', 'later', 'done'] as const).forEach((group) => {
        valid
          .filter((item) => item.group === group)
          .sort((a, b) => a.order - b.order)
          .forEach((item, index) => {
            item.order = index;
          });
      });

      return valid;
    } catch {
      return [];
    }
  }
}
