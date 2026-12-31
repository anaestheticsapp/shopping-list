import type { ActiveGroup, ShoppingItem } from '../state/types';

export interface DropItemRect {
  id: string;
  top: number;
  bottom: number;
}

export interface DropZoneSnapshot {
  group: ActiveGroup;
  top: number;
  bottom: number;
  items: DropItemRect[];
}

export interface DropTarget {
  group: ActiveGroup;
  index: number;
}

export type KeyboardMoveDirection = 'up' | 'down' | 'toggle-group';

export function computeDropTarget(
  pointerY: number,
  draggedId: string,
  zones: DropZoneSnapshot[],
  doneTop: number | null,
): DropTarget | null {
  if (zones.length === 0) return null;
  if (doneTop !== null && pointerY >= doneTop) {
    return null;
  }

  let selected = zones[0]!;
  for (const zone of zones) {
    if (pointerY >= zone.top && pointerY <= zone.bottom) {
      selected = zone;
      break;
    }
    if (pointerY > zone.bottom) {
      selected = zone;
    }
  }

  // If pointer sits in the gap between two active zones, snap to the nearer boundary
  if (zones.length === 2) {
    const first = zones[0]!;
    const second = zones[1]!;
    if (pointerY > first.bottom && pointerY < second.top) {
      const midGap = (first.bottom + second.top) / 2;
      selected = pointerY < midGap ? first : second;
    }
  }

  const remaining = selected.items.filter((item) => item.id !== draggedId);
  let index = 0;
  for (const item of remaining) {
    const mid = (item.top + item.bottom) / 2;
    if (pointerY >= mid) {
      index += 1;
    } else {
      break;
    }
  }

  return { group: selected.group, index };
}

export function computeKeyboardMove(
  id: string,
  direction: KeyboardMoveDirection,
  items: ShoppingItem[],
): DropTarget | null {
  const target = items.find((item) => item.id === id);
  if (!target || target.group === 'done') return null;

  const nowItems = items.filter((item) => item.group === 'now');
  const laterItems = items.filter((item) => item.group === 'later');

  if (direction === 'toggle-group') {
    if (target.group === 'now') {
      return { group: 'later', index: laterItems.length };
    }
    return { group: 'now', index: nowItems.length };
  }

  const groupItems = target.group === 'now' ? nowItems : laterItems;
  const currentIndex = groupItems.findIndex((item) => item.id === id);
  if (currentIndex === -1) return null;

  if (direction === 'up') {
    if (currentIndex > 0) {
      return { group: target.group, index: currentIndex - 1 };
    }
    if (target.group === 'later') {
      return { group: 'now', index: nowItems.length };
    }
    return null;
  }

  // direction === 'down'
  if (currentIndex < groupItems.length - 1) {
    return { group: target.group, index: currentIndex + 1 };
  }
  if (target.group === 'now') {
    return { group: 'later', index: 0 };
  }
  // Never cross from Later into Done
  return null;
}

export function measureDropZones(root: ShadowRoot): {
  zones: DropZoneSnapshot[];
  doneTop: number | null;
} {
  const activeGroups: ActiveGroup[] = ['now', 'later'];
  const zones: DropZoneSnapshot[] = [];

  for (const group of activeGroups) {
    const section = root.querySelector<HTMLElement>(`section[data-group="${group}"]`);
    if (!section) continue;
    const sectionRect = section.getBoundingClientRect();
    const rowNodes = Array.from(
      section.querySelectorAll<HTMLElement>('li[data-item-id]'),
    );
    const items: DropItemRect[] = rowNodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return {
        id: node.dataset.itemId ?? '',
        top: rect.top,
        bottom: rect.bottom,
      };
    });

    zones.push({
      group,
      top: sectionRect.top,
      bottom: sectionRect.bottom,
      items,
    });
  }

  const doneSection = root.querySelector<HTMLElement>('section[data-group="done"]');
  const doneTop = doneSection ? doneSection.getBoundingClientRect().top : null;

  return { zones, doneTop };
}
