import { useShowCalories } from './CaloriePreference';
import { useMemo, useState } from 'react';
import { useBayGymStore } from '@/state/useBayGymStore';
import { activityHistory, dailyEnergy } from '@/core/engine/energy';
import {
  dailyReport,
  reportFields,
  categories,
  groups,
  type Dates,
} from '@/core/engine/dailyReport';
import type { HyproBackupEnvelope } from '@/core/storage/backupService';
import { saveJsonFile } from '@/core/storage/saveJsonFile';
import {
  measurementKeys,
  measurementLabels,
  unitFor,
} from '@/core/types/measurements';
import { Expand } from './Expand';

const format = (v: number) =>
  v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const local = (date: string) => date.split('-').reverse().join('/');

function Summary({ date }: { date: string }) {
  const workoutSessions = useBayGymStore((s) => s.workoutSessions);
  const exerciseExecutions = useBayGymStore((s) => s.exerciseExecutions);
  const setLogs = useBayGymStore((s) => s.setLogs);
  const allCardioLogs = useBayGymStore((s) => s.allCardioLogs);
  const recentCheckins = useBayGymStore((s) => s.recentCheckins);
  const profile = useBayGymStore((s) => s.userProfile);
  const meals = useBayGymStore((s) => s.allMealLogs).filter(
    (m) => m.date.slice(0, 10) === date,
  );
  const water = useBayGymStore((s) => s.allHydrationLogs).filter(
    (m) => m.date.slice(0, 10) === date,
  );
  const sleep = useBayGymStore((s) => s.recentSleepLogs).find(
    (m) => m.date.slice(0, 10) === date,
  );
  const check = recentCheckins.find((m) => m.date.slice(0, 10) === date);
  const activity = activityHistory(
    {
      workoutSessions,
      exerciseExecutions,
      setLogs,
      allCardioLogs,
      recentCheckins,
      profile,
      initialWeight: profile?.peso_inicial_kg ?? null,
    },
    date,
  );
  const showCalories = useShowCalories();
  const energy = dailyEnergy(activity, meals)[0];
  const rows: [string, string][] = [];
  activity.workouts.forEach(({ timing, summary }, i) => {
    const duration =
      timing.seconds === null
        ? 'Sem duração'
        : format(timing.seconds / 60) + ' min';
    rows.push([
      'Treino ' + (i + 1),
      duration +
        (timing.estimated ? ' estimados' : '') +
        (timing.partial ? ' (parcial)' : '') +
        ' · ' +
        summary.verifiedSets +
        ' séries verificadas',
    ]);
  });
  if (activity.cardios.length)
    rows.push([
      'Cardio',
      format(activity.cardios.reduce((s, c) => s + c.seconds, 0) / 60) + ' min',
    ]);
  if (meals.length)
    rows.push([
      'Proteína',
      format(meals.reduce((s, c) => s + c.proteina_g, 0)) + ' g',
    ]);
  if (showCalories && energy?.meals != null)
    rows.push(['Consumo estimado', format(energy.meals) + ' kcal']);
  if (water.length)
    rows.push([
      'Água',
      format(water.reduce((s, c) => s + c.agua_ml, 0)) + ' ml',
    ]);
  if (sleep)
    rows.push([
      'Sono',
      format(sleep.horas_sono) +
        ' h · qualidade ' +
        sleep.qualidade_sono +
        '/5',
    ]);
  if (check) {
    if (check.fadiga_1_5 != null)
      rows.push(['Cansaço', check.fadiga_1_5 + '/5']);
    if (check.creatina_tomada != null)
      rows.push(['Creatina', check.creatina_tomada ? 'Sim' : 'Não']);
    if (check.nota_excecao_tipo !== 'nenhuma')
      rows.push(['Ocorrência', check.nota_excecao_tipo.replaceAll('_', ' ')]);
    for (const key of measurementKeys)
      if (check[key] != null)
        rows.push([
          measurementLabels[key],
          format(check[key]) + ' ' + unitFor(key),
        ]);
  }
  return rows.length ? (
    <dl className="grid gap-3 sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label} className="bay-card-sm p-3">
          <dt className="text-sm">{label}</dt>
          <dd className="font-bold">{value}</dd>
        </div>
      ))}
    </dl>
  ) : (
    <p>Sem registros de rotina neste dia.</p>
  );
}

function Options({ day, today }: { day: string; today: string }) {
  const [mode, setMode] = useState<'dia' | 'intervalo' | 'lista'>('dia');
  const [start, setStart] = useState(day),
    [end, setEnd] = useState(day);
  const [candidate, setCandidate] = useState(day),
    [days, setDays] = useState([day]);
  const fields = useMemo(reportFields, []);
  const [checked, setChecked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [preview, setPreview] = useState<{ raw: string; count: string } | null>(
    null,
  );
  const toggle = (items: string[], on: boolean) =>
    setChecked((prev) =>
      on
        ? [...new Set([...prev, ...items])]
        : prev.filter((k) => !items.includes(k)),
    );
  async function prepare() {
    setMessage('');
    setBusy(true);
    try {
      const dates: Dates =
        mode === 'intervalo'
          ? { inicio: start, fim: end }
          : { dias: mode === 'dia' ? [day] : days };
      const backup = JSON.parse(
        await useBayGymStore.getState().exportBackup(),
      ) as HyproBackupEnvelope;
      const report = dailyReport(
        backup.data,
        dates,
        today,
        checked,
        backup.estimated_daily_kcal,
      );
      setPreview({
        raw: JSON.stringify(report.packet, null, 2),
        count:
          report.days +
          ' dia(s) com registros · ' +
          report.records +
          ' registro(s)',
      });
    } catch (err) {
      setMessage(
        err instanceof Error
          ? err.message
          : 'Não foi possível preparar o relatório.',
      );
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!preview) return;
    setBusy(true);
    setMessage('');
    try {
      await saveJsonFile('GymBay-relatorio-' + today + '.json', preview.raw);
      setPreview(null);
      setMessage('Relatório enviado para exportação.');
    } catch {
      setMessage('Exportação cancelada ou indisponível.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-3">
      {!preview && (
        <fieldset disabled={busy} className="min-w-0 space-y-3">
          <legend className="font-bold">Quais dias incluir?</legend>
          <div className="flex flex-wrap gap-2">
            {(['dia', 'intervalo', 'lista'] as const).map((m) => (
              <button
                type="button"
                key={m}
                aria-pressed={mode === m}
                className={
                  'bay-btn ' + (mode === m ? 'bay-btn-primary' : 'bay-btn-soft')
                }
                onClick={() => {
                  setMode(m);
                  setMessage('');
                }}
              >
                {m === 'dia'
                  ? local(day)
                  : m === 'intervalo'
                    ? 'Período'
                    : 'Dias avulsos'}
              </button>
            ))}
          </div>
          {mode === 'intervalo' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="min-w-0">
                Primeiro dia
                <input
                  type="date"
                  className="bay-input w-full min-w-0"
                  value={start}
                  max={today}
                  onChange={(e) => setStart(e.target.value)}
                />
              </label>
              <label className="min-w-0">
                Último dia
                <input
                  type="date"
                  className="bay-input w-full min-w-0"
                  value={end}
                  min={start}
                  max={today}
                  onChange={(e) => setEnd(e.target.value)}
                />
              </label>
            </div>
          )}
          {mode === 'lista' && (
            <div className="space-y-2">
              <label>
                Escolher dia
                <input
                  type="date"
                  className="bay-input w-full min-w-0"
                  value={candidate}
                  max={today}
                  onChange={(e) => setCandidate(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="bay-btn bay-btn-soft"
                disabled={
                  !candidate || candidate > today || days.includes(candidate)
                }
                onClick={() => setDays([...days, candidate].sort())}
              >
                Adicionar dia
              </button>
              <div className="flex flex-wrap gap-2">
                {days.map((d) => (
                  <button
                    type="button"
                    className="bay-btn bay-btn-soft"
                    key={d}
                    aria-label={'Remover ' + local(d)}
                    onClick={() => setDays(days.filter((v) => v !== d))}
                  >
                    {local(d)} ×
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="font-bold">Dados do relatório</p>
          <p className="text-sm">
            Escolha os campos. A data e as referências da série, do exercício e
            do treino acompanham os registros correspondentes.
          </p>
          <button
            type="button"
            className="bay-btn bay-btn-soft"
            onClick={() =>
              setChecked(checked.length ? [] : fields.map((f) => f.key))
            }
          >
            {checked.length ? 'Limpar seleção' : 'Selecionar todos os campos'}
          </button>
          {groups.map((group) => {
            const entries = fields.filter((f) => f.group === group);
            const count = entries.filter((f) => checked.includes(f.key)).length;
            return (
              <details key={group}>
                <summary className="font-semibold cursor-pointer">
                  {categories[group]} · {count}/{entries.length}
                </summary>
                <button
                  type="button"
                  className="bay-btn bay-btn-soft"
                  onClick={() =>
                    toggle(
                      entries.map((f) => f.key),
                      count !== entries.length,
                    )
                  }
                >
                  {count === entries.length
                    ? 'Remover grupo'
                    : 'Selecionar grupo'}
                </button>
                <div className="grid gap-2 sm:grid-cols-2">
                  {entries.map((f) => (
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checked.includes(f.key)}
                      key={f.key}
                      className={
                        'bay-btn whitespace-normal ' +
                        (checked.includes(f.key)
                          ? 'bay-btn-primary'
                          : 'bay-btn-soft')
                      }
                      onClick={() => toggle([f.key], !checked.includes(f.key))}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </details>
            );
          })}
          <button
            type="button"
            disabled={!checked.length || busy}
            className="bay-btn bay-btn-primary w-full"
            onClick={prepare}
          >
            Preparar relatório ({checked.length})
          </button>
        </fieldset>
      )}
      <Expand>
        {preview && (
          <section className="space-y-3">
            <h3 className="font-bold">Confira antes de compartilhar</h3>
            <p>{preview.count}</p>
            <p className="text-sm">
              Pode conter dados de saúde e textos pessoais. O arquivo é para
              análise e não permite restaurar uma conta.
            </p>
            <details>
              <summary>Ver arquivo JSON</summary>
              <pre
                tabIndex={0}
                className="max-h-64 overflow-auto whitespace-pre-wrap break-words select-text text-sm"
              >
                {preview.raw}
              </pre>
            </details>
            <button
              type="button"
              disabled={busy}
              className="bay-btn bay-btn-primary w-full"
              onClick={save}
            >
              Confirmar exportação do relatório
            </button>
            <button
              type="button"
              disabled={busy}
              className="bay-btn bay-btn-soft w-full"
              onClick={() => setPreview(null)}
            >
              Rever seleção
            </button>
          </section>
        )}
      </Expand>
      {message && <p role="status">{message}</p>}
    </div>
  );
}

export function DailyReports() {
  const today = useBayGymStore((s) => s.todayIso);
  const [day, setDay] = useState(today);
  const [open, setOpen] = useState(false);
  return (
    <details
      className="bay-card p-4 space-y-3"
      onToggle={(e) => {
        if (e.target === e.currentTarget) setOpen(e.currentTarget.open);
      }}
    >
      <summary className="font-bold cursor-pointer">Relatórios diários</summary>
      {open && (
        <>
          <label>
            Dia do relatório
            <input
              type="date"
              max={today}
              className="bay-input w-full min-w-0"
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </label>
          {!day || day > today ? (
            <p>Escolha uma data até hoje.</p>
          ) : (
            <>
              <Summary date={day} />
              <details>
                <summary className="font-bold cursor-pointer">
                  Personalizar e exportar
                </summary>
                <Options key={day} day={day} today={today} />
              </details>
            </>
          )}
        </>
      )}
    </details>
  );
}
