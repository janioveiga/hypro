import { useState, useSyncExternalStore } from 'react';
import { keys } from '@/core/storage/profileSettings';

function subscribe(update: () => void) {
  const events = ['storage', 'gymbay:restore-settings', 'gymbay:calories'];
  for (const name of events) window.addEventListener(name, update);
  return () => { for (const name of events) window.removeEventListener(name, update); };
}
function read() {
  try { return localStorage.getItem(keys.showCalories) !== 'false'; }
  catch { return true; }
}
export function useShowCalories() {
  return useSyncExternalStore(subscribe, read);
}
export function CaloriePreference() {
  const on = useShowCalories();
  const [failed, setFailed] = useState(false);
  function toggle() {
    try {
      localStorage.setItem(keys.showCalories, JSON.stringify(!on));
      window.dispatchEvent(new Event('gymbay:calories'));
      setFailed(false);
    } catch { setFailed(true); }
  }
  return <div className="calorie-pref">
    <button type="button" role="switch" aria-checked={on} onClick={toggle} aria-describedby="calorie-help">
      Contador de calorias <span aria-hidden="true" />
    </button>
    <p id="calorie-help">Exibe o saldo em Hoje e o histórico em Métricas. Ocultar mantém seus registros.</p>
    {failed && <p role="alert">Não foi possível salvar esta preferência.</p>}
  </div>;
}
