import { beforeEach, expect, it, vi } from 'vitest';

const vault = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn(), clear: vi.fn() }));
const preferences = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), remove: vi.fn() }));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' },
  registerPlugin: () => vault,
}));
vi.mock('@capacitor/preferences', () => ({ Preferences: preferences }));
import { secureKeyStore } from '@/core/storage/secureKeyStore';

beforeEach(() => {
  vi.resetAllMocks();
  vault.read.mockResolvedValue({});
  preferences.get.mockResolvedValue({ value: 'example' });
});

it('migrates an Android preference only after a successful protected write', async () => {
  vault.write.mockRejectedValueOnce(new Error('Unavailable'));
  await expect(secureKeyStore.getGeminiApiKey()).rejects.toThrow('Unavailable');
  expect(preferences.remove).not.toHaveBeenCalled();
  expect(await secureKeyStore.getGeminiApiKey()).toBe('example');
  expect(vault.write).toHaveBeenCalledWith({ account: 'default', value: 'example' });
  expect(preferences.remove).toHaveBeenCalledTimes(1);
});

it('keeps Android credentials out of new plain preferences and clears both stores', async () => {
  await secureKeyStore.setGeminiApiKey(' test ');
  expect(vault.write).toHaveBeenCalledWith({ account: 'default', value: 'test' });
  expect(preferences.set).not.toHaveBeenCalled();
  vault.read.mockResolvedValue({ value: 'test' });
  expect(await secureKeyStore.getGeminiApiKey()).toBe('test');
  expect(preferences.get).not.toHaveBeenCalled();
  await secureKeyStore.clearGeminiApiKey();
  expect(vault.clear).toHaveBeenCalled();
  expect(preferences.remove).toHaveBeenCalled();
});
