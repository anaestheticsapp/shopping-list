import { describe, expect, it } from 'bun:test';
import { STORAGE_KEY as SHOPPING_STORAGE_KEY } from '../src/state/shopping-store';
import type { StorageLike } from '../src/state/types';
import {
  VOICE_SETTINGS_STORAGE_KEY,
  VoiceSettingsStore,
} from '../src/voice/voice-settings-store';

class MemoryStorage implements StorageLike {
  #map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.#map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.#map.set(key, value);
  }
  removeItem(key: string): void {
    this.#map.delete(key);
  }
}

describe('VoiceSettingsStore', () => {
  it('returns null and hasApiKey=false when unconfigured', () => {
    const store = new VoiceSettingsStore(new MemoryStorage());
    expect(store.getApiKey()).toBeNull();
    expect(store.hasApiKey()).toBe(false);
  });

  it('trims, saves, and reloads the Gemini API key under its dedicated key', () => {
    const storage = new MemoryStorage();
    storage.setItem(SHOPPING_STORAGE_KEY, '{"version":1,"items":[]}');

    const store = new VoiceSettingsStore(storage);
    expect(store.setApiKey('  AIzaTestKey123  ')).toBe(true);
    expect(store.getApiKey()).toBe('AIzaTestKey123');
    expect(store.hasApiKey()).toBe(true);

    const raw = storage.getItem(VOICE_SETTINGS_STORAGE_KEY);
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw!)).toEqual({
      version: 1,
      geminiApiKey: 'AIzaTestKey123',
    });

    const reloaded = new VoiceSettingsStore(storage);
    expect(reloaded.getApiKey()).toBe('AIzaTestKey123');
    expect(storage.getItem(SHOPPING_STORAGE_KEY)).toBe('{"version":1,"items":[]}');
  });

  it('rejects empty or whitespace-only keys without mutating existing key', () => {
    const storage = new MemoryStorage();
    const store = new VoiceSettingsStore(storage);
    store.setApiKey('AIzaExisting');

    expect(store.setApiKey('')).toBe(false);
    expect(store.setApiKey('   \t\n ')).toBe(false);
    expect(store.getApiKey()).toBe('AIzaExisting');
  });

  it('clears the API key cleanly without affecting shopping list storage', () => {
    const storage = new MemoryStorage();
    storage.setItem(SHOPPING_STORAGE_KEY, '{"version":1,"items":[{"id":"1","name":"Milk","group":"now","order":0}]}');

    const store = new VoiceSettingsStore(storage);
    store.setApiKey('AIzaKeyToClear');
    store.clearApiKey();

    expect(store.getApiKey()).toBeNull();
    expect(store.hasApiKey()).toBe(false);
    expect(storage.getItem(VOICE_SETTINGS_STORAGE_KEY)).toBeNull();
    expect(storage.getItem(SHOPPING_STORAGE_KEY)).toContain('Milk');
  });

  it('recovers safely from corrupted JSON, wrong version, or blank stored key', () => {
    const corrupt = new MemoryStorage();
    corrupt.setItem(VOICE_SETTINGS_STORAGE_KEY, '{broken');
    expect(new VoiceSettingsStore(corrupt).getApiKey()).toBeNull();

    const wrongVersion = new MemoryStorage();
    wrongVersion.setItem(
      VOICE_SETTINGS_STORAGE_KEY,
      JSON.stringify({ version: 2, geminiApiKey: 'AIzaOld' }),
    );
    expect(new VoiceSettingsStore(wrongVersion).getApiKey()).toBeNull();

    const blankKey = new MemoryStorage();
    blankKey.setItem(
      VOICE_SETTINGS_STORAGE_KEY,
      JSON.stringify({ version: 1, geminiApiKey: '   ' }),
    );
    expect(new VoiceSettingsStore(blankKey).getApiKey()).toBeNull();
  });

  it('tolerates storage write errors and notifies subscribers on changes', () => {
    const throwingStorage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };

    const store = new VoiceSettingsStore(throwingStorage);
    let calls = 0;
    const unsubscribe = store.subscribe(() => {
      calls += 1;
    });

    expect(store.setApiKey('AIzaInMemory')).toBe(true);
    expect(store.getApiKey()).toBe('AIzaInMemory');
    expect(calls).toBe(1);

    store.clearApiKey();
    expect(store.getApiKey()).toBeNull();
    expect(calls).toBe(2);

    unsubscribe();
    store.setApiKey('AIzaAgain');
    expect(calls).toBe(2);
  });

  it('defaults model to gemini-3.8-flash and persists custom model selection', () => {
    const storage = new MemoryStorage();
    const store = new VoiceSettingsStore(storage);

    expect(store.getModel()).toBe('gemini-3.8-flash');

    store.setApiKey('AIzaModelKey');
    expect(store.setModel('gemini-3.5-flash-lite')).toBe(true);
    expect(store.getModel()).toBe('gemini-3.5-flash-lite');

    const reloaded = new VoiceSettingsStore(storage);
    expect(reloaded.getApiKey()).toBe('AIzaModelKey');
    expect(reloaded.getModel()).toBe('gemini-3.5-flash-lite');

    // Rejects unknown model strings without mutating current choice
    expect(reloaded.setModel('not-a-real-model')).toBe(false);
    expect(reloaded.getModel()).toBe('gemini-3.5-flash-lite');
  });

  it('falls back to gemini-3.8-flash when stored model is invalid', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      VOICE_SETTINGS_STORAGE_KEY,
      JSON.stringify({ version: 1, geminiApiKey: 'AIzaValid', geminiModel: 'deprecated-model' }),
    );

    const store = new VoiceSettingsStore(storage);
    expect(store.getApiKey()).toBe('AIzaValid');
    expect(store.getModel()).toBe('gemini-3.8-flash');
  });
});
