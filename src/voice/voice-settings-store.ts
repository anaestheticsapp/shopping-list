import type { StorageLike } from '../state/types';
import { GEMINI_MODEL, isSupportedGeminiModel } from './gemini-client';
import type { VoiceSettingsV1 } from './types';

export const VOICE_SETTINGS_STORAGE_KEY = 'shopping-list:voice-settings:v1';

interface LoadedSettings {
  apiKey: string | null;
  model: string;
}

export class VoiceSettingsStore {
  #apiKey: string | null = null;
  #model: string = GEMINI_MODEL;
  #listeners = new Set<() => void>();
  readonly #storage: StorageLike | null;

  constructor(storage?: StorageLike) {
    this.#storage =
      storage ??
      (typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null);
    const loaded = this.#load();
    this.#apiKey = loaded.apiKey;
    this.#model = loaded.model;
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getApiKey(): string | null {
    return this.#apiKey;
  }

  hasApiKey(): boolean {
    return this.#apiKey !== null;
  }

  getModel(): string {
    return this.#model;
  }

  setApiKey(rawKey: string): boolean {
    const trimmed = rawKey.trim();
    if (!trimmed) return false;

    this.#apiKey = trimmed;
    this.#save();
    this.#notify();
    return true;
  }

  setModel(model: string): boolean {
    if (!isSupportedGeminiModel(model)) return false;

    this.#model = model;
    this.#save();
    this.#notify();
    return true;
  }

  clearApiKey(): void {
    const hadKey = this.#apiKey !== null;
    this.#apiKey = null;
    this.#model = GEMINI_MODEL;
    this.#remove();
    if (hadKey) {
      this.#notify();
    }
  }

  #notify(): void {
    for (const listener of this.#listeners) {
      listener();
    }
  }

  #save(): void {
    if (!this.#storage) return;
    const payload: VoiceSettingsV1 = {
      version: 1,
      geminiApiKey: this.#apiKey ?? '',
      ...(this.#model !== GEMINI_MODEL ? { geminiModel: this.#model } : {}),
    };
    try {
      this.#storage.setItem(VOICE_SETTINGS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota / privacy mode write errors
    }
  }

  #remove(): void {
    if (!this.#storage) return;
    try {
      if (typeof this.#storage.removeItem === 'function') {
        this.#storage.removeItem(VOICE_SETTINGS_STORAGE_KEY);
      } else {
        this.#storage.setItem(VOICE_SETTINGS_STORAGE_KEY, '');
      }
    } catch {
      // Ignore storage errors
    }
  }

  #load(): LoadedSettings {
    if (!this.#storage) {
      return { apiKey: null, model: GEMINI_MODEL };
    }
    const raw = this.#storage.getItem(VOICE_SETTINGS_STORAGE_KEY);
    if (!raw) {
      return { apiKey: null, model: GEMINI_MODEL };
    }

    try {
      const parsed = JSON.parse(raw) as Partial<VoiceSettingsV1>;
      if (parsed.version !== 1 || typeof parsed.geminiApiKey !== 'string') {
        return { apiKey: null, model: GEMINI_MODEL };
      }
      const trimmed = parsed.geminiApiKey.trim();
      const model = isSupportedGeminiModel(parsed.geminiModel) ? parsed.geminiModel : GEMINI_MODEL;
      return {
        apiKey: trimmed || null,
        model,
      };
    } catch {
      return { apiKey: null, model: GEMINI_MODEL };
    }
  }
}
