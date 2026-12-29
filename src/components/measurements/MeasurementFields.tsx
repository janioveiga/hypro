import {
  measurementKeys,
  measurementLabels,
  unitFor,
  type Measurement,
  type MeasurementPatch,
} from '@/core/types/measurements';
import './measurements.css';

export function parseMeasurement(key: Measurement, text: string) {
  const value = Number(text.replace(',', '.'));
  if (!/^\d+(?:[.,]\d+)?$/.test(text) || !Number.isFinite(value) || value <= 0)
    throw Error(
      'Confira o valor de ' + measurementLabels[key].toLowerCase() + '.',
    );
  if (key === 'peso_jejum_kg' && (value < 30 || value > 250))
    throw Error('Informe um peso de 30 a 250 kg.');
  if (key === 'cintura_cm' && (value < 45 || value > 180))
    throw Error('Informe uma cintura de 45 a 180 cm.');
  return value;
}

export type MeasurementDraft = Partial<Record<Measurement, string>>;
export function MeasurementFields({
  row,
  draft,
  onChange,
}: {
  row?: MeasurementPatch;
  draft?: MeasurementDraft;
  onChange?: (key: Measurement, value: string) => void;
}) {
  return (
    <div className="body-fields">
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
              onChange={
                onChange ? (e) => onChange(key, e.target.value) : undefined
              }
              value={onChange ? (draft?.[key] ?? '') : undefined}
              defaultValue={
                onChange
                  ? undefined
                  : (row?.[key]?.toLocaleString('pt-BR', {
                      useGrouping: false,
                      maximumFractionDigits: 10,
                    }) ?? '')
              }
            />
            <small>{unitFor(key)}</small>
          </span>
        </label>
      ))}
    </div>
  );
}
