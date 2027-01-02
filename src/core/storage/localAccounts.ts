import { safeGetItem, safeSetItem } from '../utils/safeStorage';

export const LOCAL_ACCOUNTS_KEY = 'baygym_local_accounts_v1';

interface LocalAccount {
  id: string;
  name: string;
}

interface AccountRegistry {
  active: string | null;
  accounts: LocalAccount[];
}

const legacyAccount: LocalAccount = { id: 'default', name: 'Minha conta' };

function readRegistry(): AccountRegistry {
  try {
    const stored = safeGetItem(LOCAL_ACCOUNTS_KEY);
    if (!stored) return { active: legacyAccount.id, accounts: [legacyAccount] };
    const registry = JSON.parse(stored) as AccountRegistry;
    const accounts = registry.accounts.filter(({ id, name }) =>
      /^(default|[a-f0-9]{32})$/.test(id) && typeof name === 'string');
    return {
      accounts,
      active: accounts.some(({ id }) => id === registry.active) ? registry.active : null,
    };
  } catch {
    return { active: null, accounts: [legacyAccount] };
  }
}

// Writes started by the current app instance keep its namespace until the page reloads.
const sessionAccount = readRegistry();

export const activeAccountId = sessionAccount.active;

export function accountStorageName(base: string): string {
  return activeAccountId === 'default' ? base : `${base}_${activeAccountId ?? 'signed_out'}`;
}

export function getActiveAccountName(): string {
  const account = readRegistry().accounts.find(({ id }) => id === activeAccountId);
  return account?.id === 'default' && account.name === legacyAccount.name ? '' : account?.name ?? '';
}

export function isSignedOut(): boolean {
  return activeAccountId === null;
}

export function listLocalAccounts(): LocalAccount[] {
  return readRegistry().accounts;
}

function saveRegistry(registry: AccountRegistry): void {
  if (!safeSetItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(registry))) {
    throw new Error('Armazenamento local indisponível.');
  }
}

export function signOutLocalAccount(profileName?: string): void {
  const registry = readRegistry();
  if (registry.active !== activeAccountId) throw new Error('A conta ativa mudou.');
  const name = profileName?.trim();
  saveRegistry({
    active: null,
    accounts: registry.accounts.map((account) =>
      account.id === activeAccountId && name ? { ...account, name } : account),
  });
}

export function selectLocalAccount(id: string): void {
  const registry = readRegistry();
  if (!registry.accounts.some((account) => account.id === id)) throw new Error('Conta não encontrada.');
  saveRegistry({ ...registry, active: id });
}

export function createLocalAccount(name: string): void {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Informe o nome do perfil.');
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  saveRegistry({ active: id, accounts: [...readRegistry().accounts, { id, name: trimmed }] });
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if ((event.key === LOCAL_ACCOUNTS_KEY || event.key === null) && readRegistry().active !== activeAccountId) {
      window.location.reload();
    }
  });
}
