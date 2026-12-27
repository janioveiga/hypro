import { IDBFactory } from 'fake-indexeddb';
import { expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', async (importOriginal) => ({
  ...await importOriginal<typeof import('@capacitor/core')>(),
  registerPlugin: vi.fn(() => ({})),
}));

async function openApp() {
  vi.resetModules();
  const accounts = await import('@/core/storage/localAccounts');
  const { createHyproRepository, secureKeyStore } = await import('@/core/storage');
  return { accounts, repo: createHyproRepository(), secureKeyStore };
}

it('keeps the original local data and Gemini key when switching between accounts', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  localStorage.clear();
  try {
    const legacy = await openApp();
    const water = {
      id: 'water', date: '2027-01-04', logged_at: '2027-01-04T10:00:00Z',
      agua_ml: 300, modo_registro: 'copos' as const,
    };
    await legacy.repo.saveHydrationLog(water);
    await legacy.secureKeyStore.setGeminiApiKey('legacy-key');
    localStorage.setItem(legacy.accounts.accountStorageName('baygym_avatar_id'), 'hero');
    legacy.accounts.signOutLocalAccount('Alex');

    const picker = await openApp();
    expect(picker.accounts.isSignedOut()).toBe(true);
    expect(picker.accounts.listLocalAccounts()).toEqual([{ id: 'default', name: 'Alex' }]);
    picker.accounts.createLocalAccount('Lina');

    const lina = await openApp();
    expect(lina.accounts.getActiveAccountName()).toBe('Lina');
    expect(await lina.repo.getHydrationLogs()).toEqual([]);
    expect(await lina.secureKeyStore.getGeminiApiKey()).toBeNull();
    expect(localStorage.getItem(lina.accounts.accountStorageName('baygym_avatar_id'))).toBeNull();

    await lina.secureKeyStore.setGeminiApiKey('lina-key');
    lina.accounts.signOutLocalAccount();
    lina.accounts.selectLocalAccount('default');
    const alex = await openApp();
    expect(await alex.repo.getHydrationLogs()).toEqual([water]);
    expect(await alex.secureKeyStore.getGeminiApiKey()).toBe('legacy-key');
    expect(localStorage.getItem(alex.accounts.accountStorageName('baygym_avatar_id'))).toBe('hero');
  } finally {
    localStorage.clear();
    vi.unstubAllGlobals();
  }
});
