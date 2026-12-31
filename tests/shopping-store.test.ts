import { describe, expect, it } from 'bun:test';
import { cleanItemName, normalizeItemKey } from '../src/state/normalize';
import { ShoppingStore, STORAGE_KEY } from '../src/state/shopping-store';
import type { StorageLike } from '../src/state/types';

class MemoryStorage implements StorageLike {
  #map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.#map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.#map.set(key, value);
  }
}

describe('normalize', () => {
  it('trims outer spaces and collapses internal whitespace', () => {
    expect(cleanItemName('  Oat   milk \t ')).toBe('Oat milk');
  });

  it('produces case-insensitive normalized keys', () => {
    expect(normalizeItemKey('  Canned   Tomatoes ')).toBe('canned tomatoes');
    expect(normalizeItemKey('canned tomatoes')).toBe('canned tomatoes');
  });
});

describe('ShoppingStore — add & deduplication', () => {
  it('adds a new item to the Now group and persists to storage', () => {
    const storage = new MemoryStorage();
    const store = new ShoppingStore(storage);

    const res = store.addItem('  Milk  ');
    expect(res.outcome).toBe('added');
    expect(res.item?.name).toBe('Milk');
    expect(res.item?.group).toBe('now');
    expect(res.item?.order).toBe(0);

    const reloaded = new ShoppingStore(storage);
    expect(reloaded.getItems('now').map((i) => i.name)).toEqual(['Milk']);
  });

  it('rejects blank or whitespace-only names', () => {
    const store = new ShoppingStore(new MemoryStorage());
    expect(store.addItem('').outcome).toBe('invalid');
    expect(store.addItem('   \t\n ').outcome).toBe('invalid');
    expect(store.getItems()).toHaveLength(0);
  });

  it('skips adding duplicates already in Now (case-insensitive)', () => {
    const store = new ShoppingStore(new MemoryStorage());
    store.addItem('Milk');

    const res = store.addItem('  milk ');
    expect(res.outcome).toBe('skipped-now');
    expect(store.getItems('now')).toHaveLength(1);
    expect(store.getItems('now')[0]?.name).toBe('Milk');
  });

  it('promotes an item from Later to Now when added again instead of duplicating', () => {
    const store = new ShoppingStore(new MemoryStorage());
    const milk = store.addItem('Milk').item!;
    store.addItem('Bread');
    store.moveItem(milk.id, 'later', 0);

    expect(store.getItems('later').map((i) => i.name)).toEqual(['Milk']);
    expect(store.getItems('now').map((i) => i.name)).toEqual(['Bread']);

    const res = store.addItem('MILK');
    expect(res.outcome).toBe('promoted');
    expect(res.item?.id).toBe(milk.id);
    expect(res.item?.group).toBe('now');
    expect(store.getItems('later')).toHaveLength(0);
    expect(store.getItems('now').map((i) => i.name)).toEqual(['Bread', 'Milk']);
  });

  it('skips an item already in Done because it was already bought', () => {
    const store = new ShoppingStore(new MemoryStorage());
    const eggs = store.addItem('Eggs').item!;
    store.toggleItem(eggs.id);

    const res = store.addItem('eggs');
    expect(res.outcome).toBe('skipped-done');
    expect(store.getItems('done').map((i) => i.name)).toEqual(['Eggs']);
    expect(store.getItems('now')).toHaveLength(0);
  });

  it('addMany applies dedup, promotion, and skip rules across a batch', () => {
    const store = new ShoppingStore(new MemoryStorage());
    const garlic = store.addItem('Garlic').item!;
    const pasta = store.addItem('Pasta').item!;
    const oil = store.addItem('Olive oil').item!;

    store.moveItem(garlic.id, 'later', 0);
    store.toggleItem(oil.id);

    const summary = store.addMany(['pasta', 'Garlic', 'olive oil', 'Tomatoes', 'tomatoes', '  ']);
    expect(summary).toEqual({
      added: ['Tomatoes'],
      promoted: ['Garlic'],
      skippedNow: ['Pasta', 'Tomatoes'],
      skippedDone: ['Olive oil'],
      invalid: 1,
    });
    expect(store.getItems('now').map((i) => i.name)).toEqual(['Pasta', 'Garlic', 'Tomatoes']);
    expect(store.getItems('later')).toHaveLength(0);
    expect(store.getItems('done').map((i) => i.name)).toEqual(['Olive oil']);
  });

  it('adds a new item directly to Later when targetGroup is later', () => {
    const storage = new MemoryStorage();
    const store = new ShoppingStore(storage);

    const res = store.addItem('  Paper towels ', 'later');
    expect(res.outcome).toBe('added');
    expect(res.item?.name).toBe('Paper towels');
    expect(res.item?.group).toBe('later');
    expect(res.item?.order).toBe(0);

    const reloaded = new ShoppingStore(storage);
    expect(reloaded.getItems('later').map((i) => i.name)).toEqual(['Paper towels']);
    expect(reloaded.getItems('now')).toHaveLength(0);
  });

  it('skips existing Now, Later, and Done items when adding to Later without demoting Now', () => {
    const store = new ShoppingStore(new MemoryStorage());
    const milk = store.addItem('Milk').item!;
    const soap = store.addItem('Soap', 'later').item!;
    const eggs = store.addItem('Eggs').item!;
    store.toggleItem(eggs.id);

    expect(store.addItem('milk', 'later').outcome).toBe('skipped-now');
    expect(store.addItem('SOAP', 'later').outcome).toBe('skipped-later');
    expect(store.addItem('eggs', 'later').outcome).toBe('skipped-done');

    expect(store.getItems('now').map((i) => i.id)).toEqual([milk.id]);
    expect(store.getItems('later').map((i) => i.id)).toEqual([soap.id]);
    expect(store.getItems('done').map((i) => i.id)).toEqual([eggs.id]);
  });

  it('addItems adds mixed Now and Later entries in a single commit', () => {
    const store = new ShoppingStore(new MemoryStorage());
    const garlic = store.addItem('Garlic', 'later').item!;
    store.addItem('Milk');
    const foil = store.addItem('Foil', 'later').item!;
    const eggs = store.addItem('Eggs').item!;
    store.toggleItem(eggs.id);

    let notifications = 0;
    store.subscribe(() => {
      notifications += 1;
    });

    const summary = store.addItems([
      { name: 'Cheese', group: 'now' },
      { name: 'Garlic', group: 'now' },
      { name: 'Olive oil', group: 'later' },
      { name: 'milk', group: 'later' },
      { name: 'foil', group: 'later' },
      { name: 'eggs', group: 'later' },
      { name: '   ', group: 'now' },
    ]);

    expect(notifications).toBe(1);
    expect(summary).toEqual({
      added: ['Cheese', 'Olive oil'],
      promoted: ['Garlic'],
      skippedNow: ['Milk'],
      skippedLater: ['Foil'],
      skippedDone: ['Eggs'],
      invalid: 1,
    });
    expect(store.getItems('now').map((i) => i.name)).toEqual(['Milk', 'Cheese', 'Garlic']);
    expect(store.getItems('later').map((i) => i.name)).toEqual(['Foil', 'Olive oil']);
    expect(store.getItems('done').map((i) => i.name)).toEqual(['Eggs']);
    expect(store.findByName('Garlic')?.id).toBe(garlic.id);
    expect(store.findByName('Foil')?.id).toBe(foil.id);
  });
});

describe('ShoppingStore — check/uncheck & previousGroup', () => {
  it('ticks a Now item into Done and unticking restores it to Now', () => {
    const store = new ShoppingStore(new MemoryStorage());
    const item = store.addItem('Apples').item!;

    const doneItem = store.toggleItem(item.id);
    expect(doneItem?.group).toBe('done');
    expect(doneItem?.previousGroup).toBe('now');
    expect(store.getItems('now')).toHaveLength(0);
    expect(store.getItems('done').map((i) => i.name)).toEqual(['Apples']);

    const restored = store.toggleItem(item.id);
    expect(restored?.group).toBe('now');
    expect(restored?.previousGroup).toBeUndefined();
    expect(store.getItems('now').map((i) => i.name)).toEqual(['Apples']);
    expect(store.getItems('done')).toHaveLength(0);
  });

  it('ticks a Later item into Done and unticking restores it to Later', () => {
    const store = new ShoppingStore(new MemoryStorage());
    const item = store.addItem('Batteries').item!;
    store.moveItem(item.id, 'later', 0);

    const doneItem = store.toggleItem(item.id);
    expect(doneItem?.group).toBe('done');
    expect(doneItem?.previousGroup).toBe('later');

    const restored = store.toggleItem(item.id);
    expect(restored?.group).toBe('later');
    expect(store.getItems('later').map((i) => i.name)).toEqual(['Batteries']);
    expect(store.getItems('now')).toHaveLength(0);
  });

  it('falls back to Now when unticking a Done item with missing previousGroup', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        items: [{ id: 'legacy-1', name: 'Soap', group: 'done', order: 0 }],
      }),
    );

    const store = new ShoppingStore(storage);
    const restored = store.toggleItem('legacy-1');
    expect(restored?.group).toBe('now');
  });

  it('returns undefined when toggling a non-existent id', () => {
    const store = new ShoppingStore(new MemoryStorage());
    expect(store.toggleItem('missing')).toBeUndefined();
  });
});

describe('ShoppingStore — edit, delete & clearDone', () => {
  it('renames an item inline and permits casing-only edits on the same item', () => {
    const store = new ShoppingStore(new MemoryStorage());
    const item = store.addItem('oat milk').item!;

    const sameCaseEdit = store.renameItem(item.id, 'Oat Milk');
    expect(sameCaseEdit.outcome).toBe('renamed');
    expect(sameCaseEdit.item?.name).toBe('Oat Milk');

    const newNameEdit = store.renameItem(item.id, '  Almond   Milk ');
    expect(newNameEdit.outcome).toBe('renamed');
    expect(newNameEdit.item?.name).toBe('Almond Milk');
  });

  it('rejects duplicate names (case-insensitive), blank names, and missing ids on rename', () => {
    const store = new ShoppingStore(new MemoryStorage());
    const a = store.addItem('Milk').item!;
    store.addItem('Eggs');

    expect(store.renameItem(a.id, 'eggs').outcome).toBe('duplicate');
    expect(store.renameItem(a.id, '   ').outcome).toBe('invalid');
    expect(store.renameItem('unknown', 'Cheese').outcome).toBe('not-found');
    expect(store.getItems('now').map((i) => i.name)).toEqual(['Milk', 'Eggs']);
  });

  it('deletes a single item and re-indexes remaining orders', () => {
    const store = new ShoppingStore(new MemoryStorage());
    const a = store.addItem('A').item!;
    const b = store.addItem('B').item!;
    const c = store.addItem('C').item!;

    expect(store.deleteItem(b.id)).toBe(true);
    expect(store.deleteItem('nope')).toBe(false);
    expect(store.getItems('now').map((i) => [i.id, i.order])).toEqual([
      [a.id, 0],
      [c.id, 1],
    ]);
  });

  it('clears all Done items without affecting Now or Later', () => {
    const store = new ShoppingStore(new MemoryStorage());
    const a = store.addItem('Now item').item!;
    const b = store.addItem('Later item').item!;
    const c = store.addItem('Bought 1').item!;
    const d = store.addItem('Bought 2').item!;

    store.moveItem(b.id, 'later', 0);
    store.toggleItem(c.id);
    store.toggleItem(d.id);

    const removed = store.clearDone();
    expect(removed).toBe(2);
    expect(store.getItems('done')).toHaveLength(0);
    expect(store.getItems('now').map((i) => i.id)).toEqual([a.id]);
    expect(store.getItems('later').map((i) => i.id)).toEqual([b.id]);
  });
});

describe('ShoppingStore — reorder & category moves', () => {
  it('reorders items up and down within Now', () => {
    const store = new ShoppingStore(new MemoryStorage());
    const a = store.addItem('A').item!;
    const b = store.addItem('B').item!;
    const c = store.addItem('C').item!;

    expect(store.moveItem(c.id, 'now', 0)).toBe(true);
    expect(store.getItems('now').map((i) => i.name)).toEqual(['C', 'A', 'B']);

    expect(store.moveItem(c.id, 'now', 2)).toBe(true);
    expect(store.getItems('now').map((i) => i.name)).toEqual(['A', 'B', 'C']);
    expect(store.getItems('now').map((i) => i.order)).toEqual([0, 1, 2]);
  });

  it('moves items across Now <-> Later including into empty groups', () => {
    const store = new ShoppingStore(new MemoryStorage());
    const a = store.addItem('A').item!;
    const b = store.addItem('B').item!;

    expect(store.moveItem(a.id, 'later', 0)).toBe(true);
    expect(store.getItems('now').map((i) => i.name)).toEqual(['B']);
    expect(store.getItems('later').map((i) => i.name)).toEqual(['A']);

    expect(store.moveItem(b.id, 'later', 0)).toBe(true);
    expect(store.getItems('now')).toHaveLength(0);
    expect(store.getItems('later').map((i) => i.name)).toEqual(['B', 'A']);

    expect(store.moveItem(a.id, 'now', 99)).toBe(true);
    expect(store.getItems('now').map((i) => i.name)).toEqual(['A']);
    expect(store.getItems('later').map((i) => i.name)).toEqual(['B']);
  });

  it('forbids moving any active item into Done or moving a Done item out', () => {
    const store = new ShoppingStore(new MemoryStorage());
    const active = store.addItem('Active').item!;
    const done = store.addItem('Done').item!;
    store.toggleItem(done.id);

    expect(store.moveItem(active.id, 'done', 0)).toBe(false);
    expect(store.moveItem(done.id, 'now', 0)).toBe(false);
    expect(store.moveItem(done.id, 'later', 0)).toBe(false);
    expect(store.moveItem(done.id, 'done', 0)).toBe(false);

    expect(store.getItems('now').map((i) => i.id)).toEqual([active.id]);
    expect(store.getItems('done').map((i) => i.id)).toEqual([done.id]);
  });
});

describe('ShoppingStore — persistence recovery & subscribers', () => {
  it('recovers safely from corrupted JSON or wrong schema version', () => {
    const badJson = new MemoryStorage();
    badJson.setItem(STORAGE_KEY, '{not valid json');
    expect(new ShoppingStore(badJson).getItems()).toEqual([]);

    const wrongVersion = new MemoryStorage();
    wrongVersion.setItem(STORAGE_KEY, JSON.stringify({ version: 99, items: [] }));
    expect(new ShoppingStore(wrongVersion).getItems()).toEqual([]);
  });

  it('notifies subscribers on state mutations and supports unsubscribe', () => {
    const store = new ShoppingStore(new MemoryStorage());
    let calls = 0;
    const unsubscribe = store.subscribe(() => {
      calls += 1;
    });

    store.addItem('Milk');
    expect(calls).toBe(1);

    // No-op skip should not fire spurious change notifications
    store.addItem('milk');
    expect(calls).toBe(1);

    unsubscribe();
    store.addItem('Bread');
    expect(calls).toBe(1);
  });

  it('finds items case-insensitively by plain name', () => {
    const store = new ShoppingStore(new MemoryStorage());
    store.addItem('Olive oil');

    expect(store.findByName('  olive   OIL ')?.name).toBe('Olive oil');
    expect(store.findByName('Butter')).toBeUndefined();
    expect(store.findByName('   ')).toBeUndefined();
  });
});
