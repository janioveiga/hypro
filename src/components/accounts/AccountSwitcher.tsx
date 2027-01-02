import { useEffect, useState, type FormEvent } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { closeActiveRepository } from '@/core/storage';
import {
  createLocalAccount,
  listLocalAccounts,
  selectLocalAccount,
  signOutLocalAccount,
} from '@/core/storage/localAccounts';
import { cancelRestEndNotification, useBayGymStore } from '@/state/useBayGymStore';

export { getActiveAccountName, isSignedOut } from '@/core/storage/localAccounts';

export function AccountSwitcher() {
  const profileName = useBayGymStore((state) => state.userProfile?.nome);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function signOut() {
    setBusy(true);
    try {
      await cancelRestEndNotification();
      await closeActiveRepository();
      signOutLocalAccount(profileName);
      window.location.reload();
    } catch {
      setBusy(false);
      setError('Não foi possível sair da conta neste dispositivo.');
    }
  }

  return (
    <section aria-label="Conta local">
      <button
        className="bay-btn bay-btn-soft"
        type="button"
        disabled={busy}
        onClick={() => void signOut()}
      >
        Sair da conta
      </button>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

export function AccountPicker() {
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    let handle: { remove: () => Promise<void> } | null = null;
    void CapApp.addListener('backButton', () => {
      void CapApp.exitApp();
    }).then((listener) => {
      if (active) handle = listener;
      else void listener.remove();
    }).catch(() => {});
    return () => {
      active = false;
      void handle?.remove();
    };
  }, []);

  async function openAccount(select: () => void) {
    try {
      await closeActiveRepository();
      select();
      window.location.reload();
    } catch {
      setError('Não foi possível abrir a conta neste dispositivo.');
    }
  }

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim()) void openAccount(() => createLocalAccount(name));
  }

  return (
    <main className="min-h-dvh max-w-[540px] mx-auto px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] space-y-5">
      <h1 className="text-2xl font-bold">Escolher conta local</h1>
      <ul className="space-y-2">
        {listLocalAccounts().map((account) => (
          <li key={account.id}>
            <button
              className="bay-btn bay-btn-soft"
              type="button"
              onClick={() => void openAccount(() => selectLocalAccount(account.id))}
            >
              {account.name}
            </button>
          </li>
        ))}
      </ul>
      <form className="bay-card p-4 space-y-3" onSubmit={start}>
        <label className="block font-bold" htmlFor="new-account-name">
          Nome do perfil
        </label>
        <input
          className="bay-input w-full"
          id="new-account-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          maxLength={80}
        />
        <button className="bay-btn bay-btn-soft" type="submit" disabled={!name.trim()}>
          Criar outra conta
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
    </main>
  );
}
