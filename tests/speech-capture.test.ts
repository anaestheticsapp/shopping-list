import { describe, expect, it } from 'bun:test';
import {
  isSpeechRecognitionSupported,
  startSpeechCapture,
  type SpeechRecognitionErrorEventLike,
  type SpeechRecognitionEventLike,
  type SpeechRecognitionLike,
} from '../src/voice/speech-capture';
import { VoiceError } from '../src/voice/types';

class FakeSpeechRecognition implements SpeechRecognitionLike {
  static lastInstance: FakeSpeechRecognition | null = null;

  lang = '';
  interimResults = false;
  continuous = true;
  maxAlternatives = 0;

  onresult: ((event: SpeechRecognitionEventLike) => void) | null = null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null = null;
  onend: (() => void) | null = null;

  started = false;
  stopped = false;
  aborted = false;

  constructor() {
    FakeSpeechRecognition.lastInstance = this;
  }

  start(): void {
    this.started = true;
  }

  stop(): void {
    this.stopped = true;
    this.onend?.();
  }

  abort(): void {
    this.aborted = true;
    this.onend?.();
  }

  emitResult(results: Array<{ isFinal: boolean; transcript: string }>): void {
    this.onresult?.({
      results: results.map((r) => ({
        isFinal: r.isFinal,
        0: { transcript: r.transcript },
      })),
    });
  }

  emitError(error: string): void {
    this.onerror?.({ error });
  }

  emitEnd(): void {
    this.onend?.();
  }
}

describe('speech-capture', () => {
  it('detects support via SpeechRecognition or webkitSpeechRecognition', () => {
    expect(isSpeechRecognitionSupported({ SpeechRecognition: FakeSpeechRecognition })).toBe(true);
    expect(isSpeechRecognitionSupported({ webkitSpeechRecognition: FakeSpeechRecognition })).toBe(true);
    expect(isSpeechRecognitionSupported({})).toBe(false);
  });

  it('throws unsupported when no SpeechRecognition constructor is available', () => {
    expect(() =>
      startSpeechCapture({
        recognitionCtor: null,
      }),
    ).toThrow(VoiceError);

    try {
      startSpeechCapture({ recognitionCtor: null });
    } catch (err) {
      expect((err as VoiceError).code).toBe('unsupported');
    }
  });

  it('configures en-GB single-shot dictation, streams interim text, and resolves final transcript', async () => {
    const interimUpdates: string[] = [];
    const session = startSpeechCapture({
      recognitionCtor: FakeSpeechRecognition,
      onInterim: (text) => interimUpdates.push(text),
    });

    const instance = FakeSpeechRecognition.lastInstance!;
    expect(instance.started).toBe(true);
    expect(instance.lang).toBe('en-GB');
    expect(instance.interimResults).toBe(true);
    expect(instance.continuous).toBe(false);
    expect(instance.maxAlternatives).toBe(1);

    instance.emitResult([{ isFinal: false, transcript: 'I still need meat' }]);
    instance.emitResult([{ isFinal: true, transcript: '  I still need meat, cheese, and pasta  ' }]);
    instance.emitEnd();

    const transcript = await session.promise;
    expect(transcript).toBe('I still need meat, cheese, and pasta');
    expect(interimUpdates).toEqual(['I still need meat', 'I still need meat, cheese, and pasta']);
    expect(instance.onresult).toBeNull();
    expect(instance.onerror).toBeNull();
    expect(instance.onend).toBeNull();
  });

  it('resolves latest interim text when user taps stop early', async () => {
    const session = startSpeechCapture({
      recognitionCtor: FakeSpeechRecognition,
    });
    const instance = FakeSpeechRecognition.lastInstance!;

    instance.emitResult([{ isFinal: false, transcript: 'milk and eggs' }]);
    session.stop();

    expect(instance.stopped).toBe(true);
    expect(await session.promise).toBe('milk and eggs');
  });

  it('rejects with aborted on cancel and ignores subsequent events', async () => {
    const interimUpdates: string[] = [];
    const session = startSpeechCapture({
      recognitionCtor: FakeSpeechRecognition,
      onInterim: (text) => interimUpdates.push(text),
    });
    const instance = FakeSpeechRecognition.lastInstance!;

    session.cancel();
    instance.emitResult([{ isFinal: true, transcript: 'should be ignored' }]);

    await expect(session.promise).rejects.toMatchObject({ code: 'aborted' });
    expect(instance.aborted).toBe(true);
    expect(interimUpdates).toEqual([]);
  });

  it('maps not-allowed, service-not-allowed, no-speech, and empty end accurately', async () => {
    for (const [nativeErr, expectedCode] of [
      ['not-allowed', 'mic-denied'],
      ['service-not-allowed', 'mic-denied'],
      ['no-speech', 'no-speech'],
      ['network', 'speech-error'],
      ['language-not-supported', 'speech-error'],
    ] as const) {
      const session = startSpeechCapture({ recognitionCtor: FakeSpeechRecognition });
      FakeSpeechRecognition.lastInstance!.emitError(nativeErr);
      await expect(session.promise).rejects.toMatchObject({ code: expectedCode });
    }

    const emptySession = startSpeechCapture({ recognitionCtor: FakeSpeechRecognition });
    FakeSpeechRecognition.lastInstance!.emitEnd();
    await expect(emptySession.promise).rejects.toMatchObject({ code: 'no-speech' });
  });
});
