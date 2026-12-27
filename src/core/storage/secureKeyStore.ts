import { accountStorageName, activeAccountId } from './localAccounts';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

/**
 * Isolated storage key for the user's BYOK Gemini API key.
 * Completely separate from `HyproRepository` SQLite/IndexedDB tables and NEVER exported in backups.
 */
export const WEB_GEMINI_KEY_STORAGE_KEY = 'hypro_secure_gemini_key';

const storageKey = accountStorageName(WEB_GEMINI_KEY_STORAGE_KEY);
const vaultOptions = { account: activeAccountId ?? 'signed_out' };

const vault = registerPlugin<{
  read(options: typeof vaultOptions): Promise<{ value?: string }>;
  write(options: typeof vaultOptions & { value: string }): Promise<void>;
  clear(options: typeof vaultOptions): Promise<void>;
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
      const current = await vault.read(vaultOptions);
      if (current.value) return current.value;
      const legacy = await Preferences.get({ key: storageKey });
      if (!legacy.value?.trim()) return null;
      await this.setGeminiApiKey(legacy.value);
      return legacy.value.trim();
    }

    if (Capacitor.isNativePlatform()) {
      const { value } = await Preferences.get({ key: storageKey });
      return value && value.trim().length > 0 ? value.trim() : null;
    }

    if (hasLocalStorage()) {
      const value = window.localStorage.getItem(storageKey);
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
        await vault.write({ ...vaultOptions, value: trimmed });
        await Preferences.remove({ key: storageKey });
        return;
      }
      await Preferences.set({ key: storageKey, value: trimmed });
      return;
    }

    if (hasLocalStorage()) {
      window.localStorage.setItem(storageKey, trimmed);
      return;
    }

    inMemoryFallbackKey = trimmed;
  },

  async clearGeminiApiKey(): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      await Preferences.remove({ key: storageKey });
      if (Capacitor.getPlatform() === 'android') await vault.clear(vaultOptions);
      return;
    }

    if (hasLocalStorage()) {
      window.localStorage.removeItem(storageKey);
    }
    inMemoryFallbackKey = null;
  },

  async hasGeminiApiKey(): Promise<boolean> {
    const key = await this.getGeminiApiKey().catch(() => null);
    return Boolean(key && key.length > 0);
  },
};
