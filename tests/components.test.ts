import { describe, expect, it } from 'bun:test';
import {
  formatAddItemFeedback,
  formatBatchFeedback,
  formatRenameFeedback,
} from '../src/components/feedback';
import type { ShoppingItem } from '../src/state/types';

const sampleItem: ShoppingItem = {
  id: '1',
  name: 'Milk',
  group: 'now',
  order: 0,
};

describe('UI feedback formatting', () => {
  it('returns null for normal add or blank input', () => {
    expect(formatAddItemFeedback({ outcome: 'added', item: sampleItem })).toBeNull();
    expect(formatAddItemFeedback({ outcome: 'invalid' })).toBeNull();
  });

  it('formats promotion and duplicate-skip feedback clearly', () => {
    expect(formatAddItemFeedback({ outcome: 'promoted', item: sampleItem })).toEqual({
      text: 'Moved "Milk" from Later to Now',
      tone: 'success',
    });
    expect(formatAddItemFeedback({ outcome: 'skipped-now', item: sampleItem })).toEqual({
      text: '"Milk" is already in Now',
      tone: 'info',
    });
    expect(formatAddItemFeedback({ outcome: 'skipped-done', item: sampleItem })).toEqual({
      text: '"Milk" is already in Done',
      tone: 'warning',
    });
  });

  it('formats rename validation errors', () => {
    expect(formatRenameFeedback({ outcome: 'renamed', item: sampleItem })).toBeNull();
    expect(formatRenameFeedback({ outcome: 'duplicate' })?.tone).toBe('warning');
    expect(formatRenameFeedback({ outcome: 'invalid' })?.tone).toBe('error');
  });

  it('summarizes batch recipe additions cleanly', () => {
    expect(
      formatBatchFeedback({
        added: ['Pasta', 'Tomatoes'],
        promoted: ['Garlic'],
        skippedNow: ['Salt'],
        skippedDone: ['Olive oil'],
        invalid: 0,
      }),
    ).toEqual({
      text: 'Added 2, moved 1 to Now, skipped 2',
      tone: 'success',
    });

    expect(
      formatBatchFeedback({
        added: [],
        promoted: [],
        skippedNow: ['Milk'],
        skippedDone: [],
        invalid: 0,
      }),
    ).toEqual({
      text: 'Skipped 1',
      tone: 'info',
    });
  });
});
