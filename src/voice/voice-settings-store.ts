import type { StorageLike } from '../state/types';
import type { VoiceSettingsV1 } from './types';

export const VOICE_SETTINGS_STORAGE_KEY = 'shopping-list:voice-settings:v1';

export class VoiceSettingsStore {
  #apiKey: string | null = null;
  #listeners = new Set<() => void>();
  readonly #storage: StorageLike | null;

  constructor(storage?: StorageLike) {
    this.#storage =
      storage ??
      (typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null);
    this.#apiKey = this.#load();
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

  setApiKey(rawKey: string): boolean {
    const trimmed = rawKey.trim();
    if (!trimmed) return false;

    this.#apiKey = trimmed;
    this.#save(trimmed);
    this.#notify();
    return true;
  }

  clearApiKey(): void {
    const hadKey = this.#apiKey !== null;
    this.#apiKey = null;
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

  #save(apiKey: string): void {
    if (!this.#storage) return;
    const payload: VoiceSettingsV1 = {
      version: 1,
      geminiApiKey: apiKey,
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

  #load(): string | null {
    if (!this.#storage) return null;
    const raw = this.#storage.getItem(VOICE_SETTINGS_STORAGE_KEY);
    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw) as Partial<VoiceSettingsV1>;
      if (parsed.version !== 1 || typeof parsed.geminiApiKey !== 'string') {
        return null;
      }
      const trimmed = parsed.geminiApiKey.trim();
      return trimmed || null;
    } catch {
      return null;
    }
  }
}
