import { cleanItemName, normalizeItemKey } from '../state/normalize';
import type { ActiveGroup } from '../state/types';
import { type ExtractedVoiceItem, VoiceError } from './types';

export const GEMINI_MODEL = 'gemini-3.8-flash';
export const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
export const DEFAULT_GEMINI_TIMEOUT_MS = 15_000;

const SYSTEM_INSTRUCTION = [
  'You extract grocery items to add to a personal shopping list from spoken English.',
  'Rules:',
  '- Extract every item the speaker wants to buy, resolving rambling self-corrections (e.g., "add milk, wait no skip milk, get butter instead" -> Butter).',
  '- When the speaker names a dish or meal (e.g., "I am making tacos, add what I need"), infer the standard core grocery ingredients for that meal, honoring any explicit exclusions.',
  '- Return plain item names only: strip quantities, measurements, and packaging (e.g., "2 cans of crushed tomatoes" -> "Crushed tomatoes"). Use clean sentence case.',
  '- Set group to "later" ONLY when the speaker explicitly indicates the item is for later / not now; otherwise set group to "now".',
  '- If an item matches an existing shopping list item provided in context, prefer the existing item wording.',
  '- If there are no grocery items to add, return {"items": []}.',
].join('\n');

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          group: { type: 'STRING', enum: ['now', 'later'] },
        },
        required: ['name', 'group'],
      },
    },
  },
  required: ['items'],
} as const;

export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export interface GeminiParseOptions {
  apiKey: string;
  transcript: string;
  existingItems: ReadonlyArray<string>;
  signal?: AbortSignal;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
}

interface GeminiPart {
  text?: unknown;
  thought?: unknown;
}

interface GeminiResponsePayload {
  candidates?: Array<{
    content?: {
      parts?: GeminiPart[];
    };
  }>;
}

export function buildGeminiRequestBody(
  transcript: string,
  existingItems: ReadonlyArray<string>,
): Record<string, unknown> {
  const cleanedExisting = existingItems
    .map((item) => cleanItemName(item))
    .filter((item) => item.length > 0);

  const userLines: string[] = [];
  if (cleanedExisting.length > 0) {
    userLines.push(`Existing items on list: ${cleanedExisting.join(', ')}`);
  }
  userLines.push(`Spoken request: ${transcript.trim()}`);

  return {
    systemInstruction: {
      parts: [{ text: SYSTEM_INSTRUCTION }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: userLines.join('\n') }],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
    },
  };
}

function normalizeExtractedItems(rawItems: unknown): ExtractedVoiceItem[] {
  if (!Array.isArray(rawItems)) {
    throw new VoiceError('parse-error', 'Gemini response did not contain an items array');
  }

  const byKey = new Map<string, ExtractedVoiceItem>();

  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') continue;
    const rawName = (entry as { name?: unknown }).name;
    if (typeof rawName !== 'string') continue;

    const name = cleanItemName(rawName);
    if (!name) continue;

    const rawGroup = (entry as { group?: unknown }).group;
    const group: ActiveGroup = rawGroup === 'later' ? 'later' : 'now';
    const key = normalizeItemKey(name);
    const existing = byKey.get(key);

    if (!existing) {
      byKey.set(key, { name, group });
    } else if (existing.group === 'later' && group === 'now') {
      // Promote duplicate within the same batch from 'later' to 'now'
      existing.group = 'now';
    }
  }

  return Array.from(byKey.values());
}

async function classifyHttpError(response: Response): Promise<VoiceError> {
  if (response.status === 401 || response.status === 403) {
    return new VoiceError('invalid-key', 'Gemini API key rejected');
  }
  if (response.status === 429) {
    return new VoiceError('rate-limited', 'Gemini API rate limit reached');
  }
  if (response.status === 400) {
    let bodyText = '';
    try {
      bodyText = await response.text();
    } catch {
      bodyText = '';
    }
    if (/api[_ ]?key/i.test(bodyText)) {
      return new VoiceError('invalid-key', 'Gemini API key rejected');
    }
    return new VoiceError('parse-error', 'Gemini API rejected the request');
  }
  return new VoiceError('network', `Gemini API request failed (${response.status})`);
}

function extractTextFromCandidate(payload: GeminiResponsePayload): string {
  const parts = payload.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) {
    throw new VoiceError('parse-error', 'Gemini response contained no content parts');
  }

  const text = parts
    .filter((part) => part && part.thought !== true && typeof part.text === 'string')
    .map((part) => part.text as string)
    .join('')
    .trim();

  if (!text) {
    throw new VoiceError('parse-error', 'Gemini response text was empty');
  }
  return text;
}

export async function extractItemsWithGemini(
  options: GeminiParseOptions,
): Promise<ExtractedVoiceItem[]> {
  const apiKey = options.apiKey.trim();
  if (!apiKey) {
    throw new VoiceError('missing-key', 'Gemini API key is missing');
  }

  const transcript = options.transcript.trim();
  if (!transcript) {
    return [];
  }

  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_GEMINI_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = (): void => {
    controller.abort();
  };

  if (options.signal) {
    if (options.signal.aborted) {
      throw new VoiceError('aborted', 'Request cancelled');
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let response: Response;
  try {
    response = await fetchFn(GEMINI_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(buildGeminiRequestBody(transcript, options.existingItems)),
      signal: controller.signal,
    });
  } catch (error) {
    if (timedOut) {
      throw new VoiceError('timeout', 'Gemini request timed out');
    }
    if (options.signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
      throw new VoiceError('aborted', 'Request cancelled');
    }
    throw new VoiceError('network', 'Network error contacting Gemini');
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }

  if (!response.ok) {
    throw await classifyHttpError(response);
  }

  let payload: GeminiResponsePayload;
  try {
    payload = (await response.json()) as GeminiResponsePayload;
  } catch {
    throw new VoiceError('parse-error', 'Gemini returned invalid JSON');
  }

  const rawJsonText = extractTextFromCandidate(payload);

  let parsed: { items?: unknown };
  try {
    parsed = JSON.parse(rawJsonText) as { items?: unknown };
  } catch {
    throw new VoiceError('parse-error', 'Gemini structured output was invalid JSON');
  }

  return normalizeExtractedItems(parsed.items);
}
