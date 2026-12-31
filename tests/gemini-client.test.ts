import { describe, expect, it } from 'bun:test';
import {
  GEMINI_ENDPOINT,
  GEMINI_MODEL,
  buildGeminiModelChain,
  extractItemsWithGemini,
} from '../src/voice/gemini-client';
import { VoiceError } from '../src/voice/types';

function makeGeminiOkResponse(payload: unknown): Response {
  return new Response(
    JSON.stringify({
      candidates: [
        {
          content: {
            parts: [{ text: typeof payload === 'string' ? payload : JSON.stringify(payload) }],
          },
        },
      ],
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    },
  );
}

describe('extractItemsWithGemini', () => {
  it('sends POST with x-goog-api-key header, structured schema, and existing items context', async () => {
    let capturedUrl = '';
    let capturedInit: RequestInit | undefined;

    const fakeFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedInit = init;
      return makeGeminiOkResponse({
        items: [
          { name: 'Meat', group: 'now' },
          { name: 'Cheese', group: 'now' },
          { name: 'Pasta', group: 'now' },
        ],
      });
    };

    const items = await extractItemsWithGemini({
      apiKey: 'AIzaSecretKey',
      transcript: 'I still need meat, cheese, and pasta',
      existingItems: ['Canned tomatoes', 'Garlic'],
      fetchImpl: fakeFetch,
    });

    expect(items).toEqual([
      { name: 'Meat', group: 'now' },
      { name: 'Cheese', group: 'now' },
      { name: 'Pasta', group: 'now' },
    ]);

    expect(GEMINI_MODEL).toBe('gemini-3.8-flash');
    expect(capturedUrl).toBe(GEMINI_ENDPOINT);
    expect(capturedUrl).not.toContain('AIzaSecretKey');
    expect(capturedUrl).not.toContain('key=');
    expect(capturedInit?.method).toBe('POST');

    const headers = capturedInit?.headers as Record<string, string>;
    expect(headers['x-goog-api-key']).toBe('AIzaSecretKey');
    expect(headers['Content-Type']).toBe('application/json');

    const body = JSON.parse(String(capturedInit?.body));
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'LOW' });
    expect(body.generationConfig.responseSchema.properties.items.type).toBe('ARRAY');
    expect(body.contents[0].parts[0].text).toContain('I still need meat, cheese, and pasta');
    expect(body.contents[0].parts[0].text).toContain('Canned tomatoes');
  });

  it('normalizes whitespace, drops invalid entries, defaults bad group to now, and deduplicates', async () => {
    const fakeFetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  { text: 'internal reasoning...', thought: true },
                  {
                    text: JSON.stringify({
                      items: [
                        { name: '  Olive   oil ', group: 'later' },
                        { name: 'olive oil', group: 'now' },
                        { name: '   ', group: 'now' },
                        { name: 'Tortillas', group: 'weird' },
                        { name: 'Salsa', group: 'later' },
                        { name: 'salsa', group: 'later' },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 },
      );

    const items = await extractItemsWithGemini({
      apiKey: 'AIzaTest',
      transcript: 'making tacos and olive oil',
      existingItems: [],
      fetchImpl: fakeFetch,
    });

    // 'now' wins if an item appears in both later and now within the same batch
    expect(items).toEqual([
      { name: 'Olive oil', group: 'now' },
      { name: 'Tortillas', group: 'now' },
      { name: 'Salsa', group: 'later' },
    ]);
  });

  it('returns empty array without calling fetch for blank transcript', async () => {
    let called = false;
    const fakeFetch = async () => {
      called = true;
      return makeGeminiOkResponse({ items: [] });
    };

    const items = await extractItemsWithGemini({
      apiKey: 'AIzaTest',
      transcript: '   ',
      existingItems: [],
      fetchImpl: fakeFetch,
    });

    expect(items).toEqual([]);
    expect(called).toBe(false);
  });

  it('throws missing-key when apiKey is empty', async () => {
    await expect(
      extractItemsWithGemini({
        apiKey: '   ',
        transcript: 'milk',
        existingItems: [],
      }),
    ).rejects.toMatchObject({ name: 'VoiceError', code: 'missing-key' });
  });

  it('throws invalid-key when apiKey contains non-ASCII or whitespace characters', async () => {
    await expect(
      extractItemsWithGemini({
        apiKey: 'AIzaTest\nKey',
        transcript: 'milk',
        existingItems: [],
      }),
    ).rejects.toMatchObject({ name: 'VoiceError', code: 'invalid-key' });

    await expect(
      extractItemsWithGemini({
        apiKey: 'AIzaTest—Key',
        transcript: 'milk',
        existingItems: [],
      }),
    ).rejects.toMatchObject({ name: 'VoiceError', code: 'invalid-key' });
  });

  it('maps 404 to model-unavailable and 503 to server-error with status details', async () => {
    const notFound = async () =>
      new Response(
        JSON.stringify({ error: { code: 404, message: 'models/gemini-3.8-flash is not found' } }),
        { status: 404 },
      );

    await expect(
      extractItemsWithGemini({
        apiKey: 'AIzaTest',
        transcript: 'milk',
        existingItems: [],
        fetchImpl: notFound,
      }),
    ).rejects.toMatchObject({
      code: 'model-unavailable',
      status: 404,
      detail: 'models/gemini-3.8-flash is not found',
    });

    const overloaded = async () =>
      new Response(
        JSON.stringify({ error: { code: 503, message: 'The model is overloaded' } }),
        { status: 503 },
      );

    await expect(
      extractItemsWithGemini({
        apiKey: 'AIzaTest',
        transcript: 'milk',
        existingItems: [],
        fetchImpl: overloaded,
      }),
    ).rejects.toMatchObject({
      code: 'server-error',
      status: 503,
      detail: 'The model is overloaded',
    });
  });

  it('automatically falls back to gemini-3.5-flash-lite when gemini-3.8-flash returns 503', async () => {
    const calledUrls: string[] = [];
    const flakyFetch = async (input: RequestInfo | URL) => {
      const url = String(input);
      calledUrls.push(url);
      if (url.includes('gemini-3.8-flash')) {
        return new Response(
          JSON.stringify({ error: { code: 503, message: 'The model is overloaded' } }),
          { status: 503 },
        );
      }
      return makeGeminiOkResponse({
        items: [{ name: 'Pasta', group: 'now' }],
      });
    };

    const items = await extractItemsWithGemini({
      apiKey: 'AIzaTest',
      transcript: 'need pasta',
      existingItems: [],
      fetchImpl: flakyFetch,
    });

    expect(items).toEqual([{ name: 'Pasta', group: 'now' }]);
    expect(calledUrls).toHaveLength(2);
    expect(calledUrls[0]).toContain('gemini-3.8-flash');
    expect(calledUrls[1]).toContain('gemini-3.5-flash-lite');
  });

  it('does not try fallback models when the API key is rejected', async () => {
    let calls = 0;
    const rejectedFetch = async () => {
      calls += 1;
      return new Response('Unauthorized', { status: 401 });
    };

    await expect(
      extractItemsWithGemini({
        apiKey: 'AIzaBadKey',
        transcript: 'milk',
        existingItems: [],
        fetchImpl: rejectedFetch,
      }),
    ).rejects.toMatchObject({ code: 'invalid-key' });

    expect(calls).toBe(1);
  });

  it('builds a deduplicated fallback chain starting with the preferred model', () => {
    expect(buildGeminiModelChain('gemini-3.8-flash')).toEqual([
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
      'gemini-flash-latest',
    ]);
    expect(buildGeminiModelChain('gemini-3.5-flash-lite')).toEqual([
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash',
      'gemini-flash-latest',
    ]);
    expect(buildGeminiModelChain('gemini-flash-latest')).toEqual([
      'gemini-flash-latest',
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
    ]);
    expect(buildGeminiModelChain('unknown')).toEqual([
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
      'gemini-flash-latest',
    ]);
  });

  it('maps 401, 403, and invalid-key 400 to invalid-key without leaking the key', async () => {
    for (const response of [
      new Response('Unauthorized', { status: 401 }),
      new Response('Forbidden', { status: 403 }),
      new Response(JSON.stringify({ error: { message: 'API_KEY_INVALID' } }), { status: 400 }),
    ]) {
      const fakeFetch = async () => response;
      try {
        await extractItemsWithGemini({
          apiKey: 'AIzaSuperSecret',
          transcript: 'milk',
          existingItems: [],
          fetchImpl: fakeFetch,
        });
        expect.unreachable('should have thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(VoiceError);
        expect((err as VoiceError).code).toBe('invalid-key');
        expect((err as VoiceError).message).not.toContain('AIzaSuperSecret');
      }
    }
  });

  it('maps 429 to rate-limited and malformed JSON to parse-error', async () => {
    const rateLimited = async () => new Response('Too many requests', { status: 429 });
    await expect(
      extractItemsWithGemini({
        apiKey: 'AIzaTest',
        transcript: 'milk',
        existingItems: [],
        fetchImpl: rateLimited,
      }),
    ).rejects.toMatchObject({ code: 'rate-limited' });

    const badJson = async () => makeGeminiOkResponse('{not json');
    await expect(
      extractItemsWithGemini({
        apiKey: 'AIzaTest',
        transcript: 'milk',
        existingItems: [],
        fetchImpl: badJson,
      }),
    ).rejects.toMatchObject({ code: 'parse-error' });
  });

  it('maps network failure, external abort, and timeout accurately', async () => {
    const failingFetch = async () => {
      throw new TypeError('Failed to fetch');
    };

    await expect(
      extractItemsWithGemini({
        apiKey: 'AIzaTest',
        transcript: 'milk',
        existingItems: [],
        fetchImpl: failingFetch,
      }),
    ).rejects.toMatchObject({ code: 'network' });

    const controller = new AbortController();
    const hangingFetch = (_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });

    const abortPromise = extractItemsWithGemini({
      apiKey: 'AIzaTest',
      transcript: 'milk',
      existingItems: [],
      signal: controller.signal,
      timeoutMs: 5_000,
      fetchImpl: hangingFetch,
    });
    controller.abort();
    await expect(abortPromise).rejects.toMatchObject({ code: 'aborted' });

    await expect(
      extractItemsWithGemini({
        apiKey: 'AIzaTest',
        transcript: 'milk',
        existingItems: [],
        timeoutMs: 25,
        fetchImpl: hangingFetch,
      }),
    ).rejects.toMatchObject({ code: 'timeout' });
  });
});
