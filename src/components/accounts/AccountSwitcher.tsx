import { useState, type FormEvent } from 'react';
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

  function openAccount(select: () => void) {
    try {
      select();
      window.location.reload();
    } catch {
      setError('Não foi possível abrir a conta neste dispositivo.');
    }
  }

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim()) openAccount(() => createLocalAccount(name));
  }

  return (
    <main className="min-h-dvh max-w-[540px] mx-auto px-4 py-8 space-y-5">
      <h1 className="text-2xl font-bold">Escolher conta local</h1>
      <ul className="space-y-2">
        {listLocalAccounts().map((account) => (
          <li key={account.id}>
            <button
              className="bay-btn bay-btn-soft"
              type="button"
              onClick={() => openAccount(() => selectLocalAccount(account.id))}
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
