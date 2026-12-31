import type { AddItemResult, AddItemsResult, AddManyResult, RenameItemResult } from '../state/types';
import type { VoiceErrorCode, VoiceErrorMeta } from '../voice/types';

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
    case 'skipped-later':
      return {
        text: `"${result.item?.name}" is already in Later`,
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

export function formatBatchFeedback(
  summary: AddManyResult & { skippedLater?: string[] },
): ToastMessage {
  const parts: string[] = [];
  if (summary.added.length > 0) {
    parts.push(`Added ${summary.added.length}`);
  }
  if (summary.promoted.length > 0) {
    parts.push(`moved ${summary.promoted.length} to Now`);
  }
  const skipped =
    summary.skippedNow.length +
    (summary.skippedLater?.length ?? 0) +
    summary.skippedDone.length;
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

export function formatVoiceAddFeedback(summary: AddItemsResult): ToastMessage {
  const totalSkipped =
    summary.skippedNow.length + summary.skippedLater.length + summary.skippedDone.length;

  if (summary.added.length === 0 && summary.promoted.length === 0 && totalSkipped === 0) {
    return { text: 'No grocery items found in what you said', tone: 'info' };
  }

  if (
    summary.added.length > 0 &&
    summary.added.length <= 3 &&
    summary.promoted.length === 0 &&
    totalSkipped === 0
  ) {
    return {
      text: `Added ${summary.added.join(', ')}`,
      tone: 'success',
    };
  }

  return formatBatchFeedback(summary);
}

export function formatVoiceErrorFeedback(
  code: VoiceErrorCode,
  meta?: VoiceErrorMeta,
): ToastMessage | null {
  switch (code) {
    case 'aborted':
      return null;
    case 'unsupported':
      return { text: "Voice input isn't supported in this browser", tone: 'error' };
    case 'offline':
      return { text: 'Voice input needs an internet connection', tone: 'warning' };
    case 'missing-key':
      return { text: 'Add your Gemini API key in Settings', tone: 'warning' };
    case 'mic-denied':
      return { text: 'Microphone blocked — allow mic access in Chrome', tone: 'error' };
    case 'no-speech':
      return { text: "Didn't catch anything — try again", tone: 'info' };
    case 'speech-error':
      return { text: 'Speech recognition failed — try again', tone: 'error' };
    case 'invalid-key':
      return { text: 'Gemini API key rejected — check Settings', tone: 'error' };
    case 'model-unavailable':
      return {
        text: meta?.detail
          ? `Gemini model error (${meta.status ?? 404}): ${meta.detail}`
          : `Gemini model unavailable (${meta?.status ?? 404})`,
        tone: 'error',
      };
    case 'server-error':
      return {
        text: `Gemini server error (${meta?.status ?? 503}) — try again`,
        tone: 'error',
      };
    case 'rate-limited':
      return { text: 'Gemini rate limit reached — try again in a moment', tone: 'warning' };
    case 'timeout':
      return { text: 'Gemini timed out — try again', tone: 'error' };
    case 'network':
      return {
        text: meta?.status
          ? `Gemini request failed (${meta.status})`
          : "Couldn't reach Gemini — check your connection",
        tone: 'error',
      };
    case 'parse-error':
      return {
        text: meta?.detail
          ? `Gemini error${meta.status ? ` (${meta.status})` : ''}: ${meta.detail}`
          : "Couldn't understand the response — try again",
        tone: 'error',
      };
  }
}
