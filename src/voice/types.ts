import type { ActiveGroup } from '../state/types';

export type VoiceStatus = 'idle' | 'listening' | 'processing';

export interface VoiceSettingsV1 {
  version: 1;
  geminiApiKey: string;
  geminiModel?: string;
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
  | 'speech-error'
  | 'invalid-key'
  | 'model-unavailable'
  | 'server-error'
  | 'rate-limited'
  | 'network'
  | 'timeout'
  | 'aborted'
  | 'parse-error';

export interface VoiceErrorMeta {
  status?: number;
  detail?: string;
}

export class VoiceError extends Error {
  readonly code: VoiceErrorCode;
  readonly status?: number;
  readonly detail?: string;

  constructor(code: VoiceErrorCode, message?: string, meta?: VoiceErrorMeta) {
    super(message ?? code);
    this.name = 'VoiceError';
    this.code = code;
    this.status = meta?.status;
    this.detail = meta?.detail;
  }
}
