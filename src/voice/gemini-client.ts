import { cleanItemName, normalizeItemKey } from '../state/normalize';
import type { ActiveGroup } from '../state/types';
import { type ExtractedVoiceItem, VoiceError } from './types';

export interface GeminiModelOption {
  readonly id: string;
  readonly label: string;
}

export const GEMINI_MODEL = 'gemini-3.8-flash';
export const GEMINI_MODEL_OPTIONS: readonly GeminiModelOption[] = [
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Default)' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Fastest)' },
  { id: 'gemini-flash-latest', label: 'Gemini Flash (Latest alias)' },
];
export const GEMINI_FALLBACK_MODELS: readonly string[] = GEMINI_MODEL_OPTIONS.map((m) => m.id);
export const GEMINI_ENDPOINT = buildGeminiEndpoint(GEMINI_MODEL);
export const DEFAULT_GEMINI_TIMEOUT_MS = 25_000;

export function isSupportedGeminiModel(model: unknown): model is string {
  return typeof model === 'string' && GEMINI_FALLBACK_MODELS.includes(model);
}

export function buildGeminiModelChain(preferredModel?: string): string[] {
  if (!isSupportedGeminiModel(preferredModel)) {
    return [...GEMINI_FALLBACK_MODELS];
  }
  return [preferredModel, ...GEMINI_FALLBACK_MODELS.filter((m) => m !== preferredModel)];
}

export function buildGeminiEndpoint(model: string): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
}

const VALID_HEADER_KEY_RE = /^[\x21-\x7E]+$/;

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
  models?: ReadonlyArray<string>;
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
      thinkingConfig: {
        thinkingLevel: 'LOW',
      },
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

function sanitizeErrorDetail(raw: string, apiKey: string): string | undefined {
  const scrubbed = apiKey ? raw.split(apiKey).join('[redacted]') : raw;
  const compact = scrubbed.replace(/\s+/g, ' ').trim();
  if (!compact) return undefined;
  return compact.length > 140 ? `${compact.slice(0, 137)}...` : compact;
}

async function readGoogleErrorMessage(response: Response, apiKey: string): Promise<string | undefined> {
  let bodyText = '';
  try {
    bodyText = await response.text();
  } catch {
    return undefined;
  }
  if (!bodyText.trim()) return undefined;

  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: unknown } };
    if (typeof parsed.error?.message === 'string') {
      return sanitizeErrorDetail(parsed.error.message, apiKey);
    }
  } catch {
    // Fall back to plain text body
  }
  return sanitizeErrorDetail(bodyText, apiKey);
}

async function classifyHttpError(response: Response, apiKey: string): Promise<VoiceError> {
  const detail = await readGoogleErrorMessage(response, apiKey);
  const status = response.status;

  if (status === 401 || status === 403) {
    return new VoiceError('invalid-key', 'Gemini API key rejected', { status, detail });
  }
  if (status === 404) {
    return new VoiceError('model-unavailable', `Gemini model unavailable (${status})`, {
      status,
      detail,
    });
  }
  if (status === 429) {
    return new VoiceError('rate-limited', 'Gemini API rate limit reached', { status, detail });
  }
  if (status === 400) {
    if (detail && /api[_ ]?key/i.test(detail)) {
      return new VoiceError('invalid-key', 'Gemini API key rejected', { status, detail });
    }
    return new VoiceError('parse-error', 'Gemini API rejected the request', { status, detail });
  }
  if (status >= 500) {
    return new VoiceError('server-error', `Gemini server error (${status})`, { status, detail });
  }
  return new VoiceError('network', `Gemini API request failed (${status})`, { status, detail });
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

function shouldTryFallbackModel(error: VoiceError): boolean {
  return (
    error.code === 'server-error' ||
    error.code === 'rate-limited' ||
    error.code === 'model-unavailable'
  );
}

export async function extractItemsWithGemini(
  options: GeminiParseOptions,
): Promise<ExtractedVoiceItem[]> {
  const apiKey = options.apiKey.trim();
  if (!apiKey) {
    throw new VoiceError('missing-key', 'Gemini API key is missing');
  }
  if (!VALID_HEADER_KEY_RE.test(apiKey)) {
    throw new VoiceError('invalid-key', 'Gemini API key contains invalid characters');
  }

  const transcript = options.transcript.trim();
  if (!transcript) {
    return [];
  }

  const models = options.models && options.models.length > 0 ? options.models : GEMINI_FALLBACK_MODELS;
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

  const requestBody = JSON.stringify(buildGeminiRequestBody(transcript, options.existingItems));

  try {
    let lastError: VoiceError | null = null;

    for (let index = 0; index < models.length; index += 1) {
      const model = models[index]!;
      let response: Response;

      try {
        response = await fetchFn(buildGeminiEndpoint(model), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: requestBody,
          signal: controller.signal,
        });
      } catch (error) {
        if (timedOut) {
          throw new VoiceError('timeout', 'Gemini request timed out');
        }
        if (
          options.signal?.aborted ||
          (error instanceof DOMException && error.name === 'AbortError')
        ) {
          throw new VoiceError('aborted', 'Request cancelled');
        }
        throw new VoiceError('network', 'Network error contacting Gemini');
      }

      if (!response.ok) {
        const httpError = await classifyHttpError(response, apiKey);
        lastError = httpError;
        if (shouldTryFallbackModel(httpError) && index < models.length - 1) {
          continue;
        }
        throw httpError;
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

    throw lastError ?? new VoiceError('network', 'Gemini request failed');
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }
}
