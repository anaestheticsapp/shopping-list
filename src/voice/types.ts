import type { ActiveGroup } from '../state/types';

export type VoiceStatus = 'idle' | 'listening' | 'processing';

export interface VoiceSettingsV1 {
  version: 1;
  geminiApiKey: string;
}

export interface ExtractedVoiceItem {
  name: string;
  group: ActiveGroup;
}

export type VoiceErrorCode =
  | 'unsupported'
  | 'offline'
  | 'missing-key'
  | 'mic-denied'
  | 'no-speech'
  | 'invalid-key'
  | 'rate-limited'
  | 'network'
  | 'timeout'
  | 'aborted'
  | 'parse-error';

export class VoiceError extends Error {
  readonly code: VoiceErrorCode;

  constructor(code: VoiceErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'VoiceError';
    this.code = code;
  }
}
