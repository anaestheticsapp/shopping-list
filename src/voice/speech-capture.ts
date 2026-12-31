import { VoiceError, type VoiceErrorCode } from './types';

export interface SpeechRecognitionAlternativeLike {
  readonly transcript: string;
}

export interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly 0?: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionEventLike {
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}

export interface SpeechRecognitionErrorEventLike {
  readonly error: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export interface SpeechGlobalLike {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

export interface SpeechCaptureOptions {
  lang?: string;
  onInterim?: (transcript: string) => void;
  recognitionCtor?: SpeechRecognitionConstructor | null;
}

export interface SpeechSession {
  readonly promise: Promise<string>;
  stop(): void;
  cancel(): void;
}

export function getSpeechRecognitionConstructor(
  scope: SpeechGlobalLike = globalThis as unknown as SpeechGlobalLike,
): SpeechRecognitionConstructor | null {
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(
  scope: SpeechGlobalLike = globalThis as unknown as SpeechGlobalLike,
): boolean {
  return getSpeechRecognitionConstructor(scope) !== null;
}

function mapRecognitionError(error: string): VoiceErrorCode {
  switch (error) {
    case 'not-allowed':
    case 'service-not-allowed':
    case 'audio-capture':
      return 'mic-denied';
    case 'no-speech':
      return 'no-speech';
    case 'aborted':
      return 'aborted';
    default:
      return 'speech-error';
  }
}

export function startSpeechCapture(options: SpeechCaptureOptions = {}): SpeechSession {
  const Ctor =
    options.recognitionCtor !== undefined
      ? options.recognitionCtor
      : getSpeechRecognitionConstructor();

  if (!Ctor) {
    throw new VoiceError('unsupported', 'Web Speech API is not supported in this browser');
  }

  const recognition = new Ctor();
  recognition.lang = options.lang ?? 'en-GB';
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;

  let settled = false;
  let finalText = '';
  let latestText = '';
  let resolvePromise!: (value: string) => void;
  let rejectPromise!: (reason: unknown) => void;

  const cleanup = (): void => {
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
  };

  const settleResolve = (value: string): void => {
    if (settled) return;
    settled = true;
    cleanup();
    resolvePromise(value);
  };

  const settleReject = (err: VoiceError): void => {
    if (settled) return;
    settled = true;
    cleanup();
    rejectPromise(err);
  };

  const promise = new Promise<string>((resolve, reject) => {
    resolvePromise = resolve;
    rejectPromise = reject;
  });

  recognition.onresult = (event) => {
    if (settled) return;
    const finalParts: string[] = [];
    const allParts: string[] = [];

    for (let i = 0; i < event.results.length; i += 1) {
      const result = event.results[i];
      if (!result) continue;
      const segment = result[0]?.transcript?.trim() ?? '';
      if (!segment) continue;
      allParts.push(segment);
      if (result.isFinal) {
        finalParts.push(segment);
      }
    }

    if (finalParts.length > 0) {
      finalText = finalParts.join(' ').replace(/\s+/g, ' ').trim();
    }
    latestText = allParts.join(' ').replace(/\s+/g, ' ').trim();

    if (latestText) {
      options.onInterim?.(latestText);
    }
  };

  recognition.onerror = (event) => {
    settleReject(new VoiceError(mapRecognitionError(event.error), event.error));
  };

  recognition.onend = () => {
    const transcript = (finalText || latestText).trim();
    if (transcript) {
      settleResolve(transcript);
    } else {
      settleReject(new VoiceError('no-speech', 'No speech detected'));
    }
  };

  try {
    recognition.start();
  } catch {
    settleReject(new VoiceError('mic-denied', 'Could not start speech recognition'));
  }

  return {
    promise,
    stop(): void {
      if (settled) return;
      try {
        recognition.stop();
      } catch {
        // Ignore if recognition already stopped
      }
    },
    cancel(): void {
      if (settled) return;
      settleReject(new VoiceError('aborted', 'Speech capture cancelled'));
      try {
        recognition.abort();
      } catch {
        // Ignore if recognition already aborted
      }
    },
  };
}
