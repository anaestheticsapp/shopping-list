import type { AddItemResult, AddManyResult, RenameItemResult } from '../state/types';

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export interface ToastMessage {
  text: string;
  tone: ToastTone;
}

export function formatAddItemFeedback(result: AddItemResult): ToastMessage | null {
  switch (result.outcome) {
    case 'added':
    case 'invalid':
      return null;
    case 'promoted':
      return {
        text: `Moved "${result.item?.name}" from Later to Now`,
        tone: 'success',
      };
    case 'skipped-now':
      return {
        text: `"${result.item?.name}" is already in Now`,
        tone: 'info',
      };
    case 'skipped-done':
      return {
        text: `"${result.item?.name}" is already in Done`,
        tone: 'warning',
      };
  }
}

export function formatRenameFeedback(result: RenameItemResult): ToastMessage | null {
  switch (result.outcome) {
    case 'duplicate':
      return { text: 'An item with that name already exists', tone: 'warning' };
    case 'invalid':
      return { text: 'Item name cannot be empty', tone: 'error' };
    default:
      return null;
  }
}

export function formatBatchFeedback(summary: AddManyResult): ToastMessage {
  const parts: string[] = [];
  if (summary.added.length > 0) {
    parts.push(`Added ${summary.added.length}`);
  }
  if (summary.promoted.length > 0) {
    parts.push(`moved ${summary.promoted.length} to Now`);
  }
  const skipped = summary.skippedNow.length + summary.skippedDone.length;
  if (skipped > 0) {
    parts.push(`skipped ${skipped}`);
  }

  if (parts.length === 0) {
    return { text: 'Nothing to add', tone: 'info' };
  }

  const tone: ToastTone =
    summary.added.length > 0 || summary.promoted.length > 0 ? 'success' : 'info';
  const sentence = parts.join(', ');
  return {
    text: sentence.charAt(0).toUpperCase() + sentence.slice(1),
    tone,
  };
}
