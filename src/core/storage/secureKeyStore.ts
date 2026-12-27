import { Capacitor, registerPlugin } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

/**
 * Isolated storage key for the user's BYOK Gemini API key.
 * Completely separate from `HyproRepository` SQLite/IndexedDB tables and NEVER exported in backups.
 */
export const WEB_GEMINI_KEY_STORAGE_KEY = 'hypro_secure_gemini_key';

const vault = registerPlugin<{
  read(): Promise<{ value?: string }>;
  write(options: { value: string }): Promise<void>;
  clear(): Promise<void>;
}>('BayGymVault');

let inMemoryFallbackKey: string | null = null;

function hasLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export interface SecureKeyStore {
  getGeminiApiKey(): Promise<string | null>;
  setGeminiApiKey(apiKey: string): Promise<void>;
  clearGeminiApiKey(): Promise<void>;
  hasGeminiApiKey(): Promise<boolean>;
}

export const secureKeyStore: SecureKeyStore = {
  async getGeminiApiKey(): Promise<string | null> {
    if (Capacitor.getPlatform() === 'android') {
      const current = await vault.read();
      if (current.value) return current.value;
      const legacy = await Preferences.get({ key: WEB_GEMINI_KEY_STORAGE_KEY });
      if (!legacy.value?.trim()) return null;
      await this.setGeminiApiKey(legacy.value);
      return legacy.value.trim();
    }

    if (Capacitor.isNativePlatform()) {
      const { value } = await Preferences.get({ key: WEB_GEMINI_KEY_STORAGE_KEY });
      return value && value.trim().length > 0 ? value.trim() : null;
    }

    if (hasLocalStorage()) {
      const value = window.localStorage.getItem(WEB_GEMINI_KEY_STORAGE_KEY);
      return value && value.trim().length > 0 ? value.trim() : null;
    }

    return inMemoryFallbackKey;
  },

  async setGeminiApiKey(apiKey: string): Promise<void> {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      await this.clearGeminiApiKey();
      return;
    }

    if (Capacitor.isNativePlatform()) {
      if (Capacitor.getPlatform() === 'android') {
        await vault.write({ value: trimmed });
        await Preferences.remove({ key: WEB_GEMINI_KEY_STORAGE_KEY });
        return;
      }
      await Preferences.set({ key: WEB_GEMINI_KEY_STORAGE_KEY, value: trimmed });
      return;
    }

    if (hasLocalStorage()) {
      window.localStorage.setItem(WEB_GEMINI_KEY_STORAGE_KEY, trimmed);
      return;
    }

    inMemoryFallbackKey = trimmed;
  },

  async clearGeminiApiKey(): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      await Preferences.remove({ key: WEB_GEMINI_KEY_STORAGE_KEY });
      if (Capacitor.getPlatform() === 'android') await vault.clear();
      return;
    }

    if (hasLocalStorage()) {
      window.localStorage.removeItem(WEB_GEMINI_KEY_STORAGE_KEY);
    }
    inMemoryFallbackKey = null;
  },

  async hasGeminiApiKey(): Promise<boolean> {
    const key = await this.getGeminiApiKey().catch(() => null);
    return Boolean(key && key.length > 0);
  },
};
