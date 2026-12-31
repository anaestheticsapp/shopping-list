import { describe, expect, it } from 'bun:test';
import {
  computeDropTarget,
  computeKeyboardMove,
  type DropZoneSnapshot,
} from '../src/components/touch-reorder';
import type { ShoppingItem } from '../src/state/types';

const sampleZones: DropZoneSnapshot[] = [
  {
    group: 'now',
    top: 100,
    bottom: 280,
    items: [
      { id: 'a', top: 100, bottom: 150 },
      { id: 'b', top: 160, bottom: 210 },
      { id: 'c', top: 220, bottom: 270 },
    ],
  },
  {
    group: 'later',
    top: 320,
    bottom: 440,
    items: [
      { id: 'd', top: 320, bottom: 370 },
      { id: 'e', top: 380, bottom: 430 },
    ],
  },
];

describe('computeDropTarget', () => {
  it('computes insertion index when dragging up or down within Now', () => {
    // Drag 'c' above midpoint of 'a' (125) -> index 0 in Now
    expect(computeDropTarget(110, 'c', sampleZones, 480)).toEqual({ group: 'now', index: 0 });
    // Drag 'a' below midpoint of 'c' (245) -> index 2 among remaining ['b', 'c']
    expect(computeDropTarget(260, 'a', sampleZones, 480)).toEqual({ group: 'now', index: 2 });
    // Drag 'a' between 'b' (mid 185) and 'c' (mid 245) -> index 1
    expect(computeDropTarget(215, 'a', sampleZones, 480)).toEqual({ group: 'now', index: 1 });
  });

  it('computes drop target when dragging from Now into Later', () => {
    // Above midpoint of 'd' (345) -> Later index 0
    expect(computeDropTarget(330, 'a', sampleZones, 480)).toEqual({ group: 'later', index: 0 });
    // Below midpoint of 'e' (405) -> Later index 2
    expect(computeDropTarget(425, 'a', sampleZones, 480)).toEqual({ group: 'later', index: 2 });
  });

  it('allows dropping into an empty Later or empty Now zone', () => {
    const emptyLaterZones: DropZoneSnapshot[] = [
      sampleZones[0]!,
      { group: 'later', top: 320, bottom: 380, items: [] },
    ];
    expect(computeDropTarget(350, 'a', emptyLaterZones, 420)).toEqual({ group: 'later', index: 0 });

    const emptyNowZones: DropZoneSnapshot[] = [
      { group: 'now', top: 100, bottom: 160, items: [] },
      sampleZones[1]!,
    ];
    expect(computeDropTarget(130, 'd', emptyNowZones, 480)).toEqual({ group: 'now', index: 0 });
  });

  it('returns null when pointer enters the Done zone so drops into Done are impossible', () => {
    expect(computeDropTarget(480, 'a', sampleZones, 480)).toBeNull();
    expect(computeDropTarget(550, 'd', sampleZones, 480)).toBeNull();
  });

  it('clamps pointer above the top zone to Now index 0', () => {
    expect(computeDropTarget(20, 'c', sampleZones, 480)).toEqual({ group: 'now', index: 0 });
  });
});

describe('computeKeyboardMove', () => {
  const items: ShoppingItem[] = [
    { id: 'a', name: 'A', group: 'now', order: 0 },
    { id: 'b', name: 'B', group: 'now', order: 1 },
    { id: 'c', name: 'C', group: 'later', order: 0 },
    { id: 'x', name: 'X', group: 'done', previousGroup: 'now', order: 0 },
  ];

  it('moves up/down within a group and crosses between Now and Later at edges', () => {
    // 'b' up -> Now index 0
    expect(computeKeyboardMove('b', 'up', items)).toEqual({ group: 'now', index: 0 });
    // 'a' up -> already at top of Now -> null
    expect(computeKeyboardMove('a', 'up', items)).toBeNull();
    // 'b' down -> crosses from bottom of Now to top of Later (index 0)
    expect(computeKeyboardMove('b', 'down', items)).toEqual({ group: 'later', index: 0 });
    // 'c' up -> crosses from top of Later to bottom of Now (index 2)
    expect(computeKeyboardMove('c', 'up', items)).toEqual({ group: 'now', index: 2 });
    // 'c' down -> already at bottom of Later -> null (NEVER crosses into Done!)
    expect(computeKeyboardMove('c', 'down', items)).toBeNull();
  });

  it('toggles directly between Now and Later and ignores Done items', () => {
    expect(computeKeyboardMove('a', 'toggle-group', items)).toEqual({ group: 'later', index: 1 });
    expect(computeKeyboardMove('c', 'toggle-group', items)).toEqual({ group: 'now', index: 2 });
    expect(computeKeyboardMove('x', 'up', items)).toBeNull();
    expect(computeKeyboardMove('x', 'toggle-group', items)).toBeNull();
  });
});
