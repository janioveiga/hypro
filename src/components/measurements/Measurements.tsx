import { Progress } from './Progress';
import { useState, type FormEvent } from 'react';
import { ArrowLeft, Check, Ruler } from 'lucide-react';
import { useBayGymStore } from '@/state/useBayGymStore';
import {
  measurementKeys,
  measurementLabels,
  unitFor,
  type MeasurementPatch,
} from '@/core/types/measurements';
import './measurements.css';

export default function Measurements({ back }: { back: () => void }) {
  const today = useBayGymStore((s) => s.todayIso);
  const logs = useBayGymStore((s) => s.recentCheckins);
  const save = useBayGymStore((s) => s.saveMeasurements);
  const [date, setDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const row = logs.find((r) => r.date.slice(0, 10) === date);
  function clearMessage() {
    setSaved(false);
    setError('');
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    clearMessage();
    try {
      const patch: MeasurementPatch = {};
      for (const key of measurementKeys) {
        const text = String(data.get(key) ?? '').trim();
        if (!text) continue;
        const value = Number(text.replace(',', '.'));
        if (
          !/^\d+(?:[.,]\d+)?$/.test(text) ||
          !Number.isFinite(value) ||
          value <= 0
        )
          throw Error(
            'Confira o valor de ' + measurementLabels[key].toLowerCase() + '.',
          );
        if (row?.[key] === value) continue;
        if (key === 'peso_jejum_kg' && (value < 30 || value > 250))
          throw Error('Informe um peso de 30 a 250 kg.');
        if (key === 'cintura_cm' && (value < 45 || value > 180))
          throw Error('Informe uma cintura de 45 a 180 cm.');
        patch[key] = value;
      }
      if (!Object.keys(patch).length)
        throw Error('Preencha ou altere pelo menos uma medida.');
      setBusy(true);
      await save(date, patch);
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="body-panel" aria-label="Medidas corporais">
      <header>
        <button type="button" className="body-link" onClick={back}>
          <ArrowLeft size={18} />
          Métricas
        </button>
        <h2 className="font-display">Medidas corporais</h2>
      </header>
      <form className="bay-card" onSubmit={submit} onChange={clearMessage}>
        <fieldset disabled={busy}>
          <label>
            Data da medição
            <input
              required
              type="date"
              className="bay-input"
              value={date}
              max={today}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <p>
            Preencha só o que mediu. Campos em branco preservam os valores
            salvos.
          </p>
          <div className="body-fields" key={date}>
            {measurementKeys.map((key) => (
              <label key={key}>
                <span>{measurementLabels[key]}</span>
                <span className="body-value">
                  <input
                    className="bay-input"
                    name={key}
                    inputMode="decimal"
                    type="text"
                    autoComplete="off"
                    defaultValue={
                      row?.[key]?.toLocaleString('pt-BR', {
                        useGrouping: false,
                        maximumFractionDigits: 10,
                      }) ?? ''
                    }
                  />
                  <small>{unitFor(key)}</small>
                </span>
              </label>
            ))}
          </div>
          {error && <p role="alert">{error}</p>}
          <button className="bay-btn bay-btn-primary" type="submit">
            {saved ? <Check size={18} /> : <Ruler size={18} />}
            <span role="status">
              {busy ? 'Salvando…' : saved ? 'Medidas salvas' : 'Salvar medidas'}
            </span>
          </button>
        </fieldset>
      </form>
      <Progress />
    </section>
  );
}
