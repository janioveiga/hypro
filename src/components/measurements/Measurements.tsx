import { useMemo, useState, type FormEvent } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { ArrowLeft, Check, Ruler } from 'lucide-react';
import { useBayGymStore } from '@/state/useBayGymStore';
import {
  measurementKeys,
  type MeasurementPatch,
} from '@/core/types/measurements';
import { computeAdaptiveCalibration } from '@/core/engine/adaptiveCalibration';
import { MeasurementFields, parseMeasurement } from './MeasurementFields';
import { Progress } from './Progress';
import { BodyPhotoCarousel } from './BodyPhotoCarousel';
import { BodyWeightChart } from './BodyWeightChart';
import { AdaptiveCalibrationPanel } from './AdaptiveCalibrationPanel';

export type BodySubTab = 'peso' | 'medidas' | 'avancado';

const TAB_ITEMS: readonly { id: BodySubTab; label: string }[] = [
  { id: 'peso', label: 'Peso' },
  { id: 'medidas', label: 'Medidas' },
  { id: 'avancado', label: 'Avançado' },
];

export default function Measurements({
  back,
  initialTab = 'medidas',
}: {
  back: () => void;
  initialTab?: BodySubTab;
}) {
  const {
    today,
    logs,
    progressPhotos,
    activePlan,
    userProfile,
    workoutSessions,
    exerciseExecutions,
    setLogs,
    allMealLogs,
    recentSleepLogs,
    painAdvisories,
    save,
    addProgressPhoto,
    deleteProgressPhoto,
    applyReactiveDeload,
  } = useBayGymStore(
    useShallow((s) => ({
      today: s.todayIso,
      logs: s.recentCheckins,
      progressPhotos: s.progressPhotos,
      activePlan: s.activePlan,
      userProfile: s.userProfile,
      workoutSessions: s.workoutSessions,
      exerciseExecutions: s.exerciseExecutions,
      setLogs: s.setLogs,
      allMealLogs: s.allMealLogs,
      recentSleepLogs: s.recentSleepLogs,
      painAdvisories: s.painAdvisories,
      save: s.saveMeasurements,
      addProgressPhoto: s.addProgressPhoto,
      deleteProgressPhoto: s.deleteProgressPhoto,
      applyReactiveDeload: s.applyReactiveDeload,
    }))
  );

  const [tab, setTab] = useState<BodySubTab>(initialTab);
  const [date, setDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const row = logs.find((r) => r.date.slice(0, 10) === date);

  const hasPainWarning = useMemo(
    () =>
      Object.values(painAdvisories).some(
        (adv) => adv.zone === 'amarelo' || adv.zone === 'vermelho'
      ),
    [painAdvisories]
  );

  const calibration = useMemo(
    () =>
      computeAdaptiveCalibration({
        todayIso: today,
        activePlan,
        creatineStartDate:
          userProfile?.data_inicio_creatina ??
          activePlan?.estado_controle?.data_inicio_creatina ??
          null,
        workoutSessions,
        exerciseExecutions,
        setLogs,
        mealLogs: allMealLogs,
        sleepLogs: recentSleepLogs,
        dailyCheckins: logs,
        hasPainWarning,
      }),
    [
      today,
      activePlan,
      userProfile?.data_inicio_creatina,
      workoutSessions,
      exerciseExecutions,
      setLogs,
      allMealLogs,
      recentSleepLogs,
      logs,
      hasPainWarning,
    ]
  );

  // Derive optional target body weight from active plan weekly goals or profile meta_objetivo
  const goalKg = useMemo(() => {
    const weeks = activePlan?.mesociclo_ativo?.metas_semanais_dinamicas ?? [];
    for (let i = weeks.length - 1; i >= 0; i--) {
      const target = weeks[i]?.peso_corporal_meta_kg;
      if (typeof target === 'number' && Number.isFinite(target) && target > 0) {
        return target;
      }
    }
    const meta = userProfile?.meta_objetivo ?? activePlan?.perfil_resumo?.meta_objetivo;
    if (
      meta &&
      typeof meta.valor_alvo === 'number' &&
      meta.valor_alvo > 20 &&
      meta.unidade &&
      /kg/i.test(meta.unidade)
    ) {
      return meta.valor_alvo;
    }
    return null;
  }, [activePlan, userProfile?.meta_objetivo]);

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
        const value = parseMeasurement(key, text);
        if (row?.[key] === value) continue;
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
    <section className="body-panel space-y-4" aria-label="Corpo e medidas corporais">
      <header className="flex items-center justify-between gap-2">
        <button type="button" className="body-link" onClick={back}>
          <ArrowLeft size={18} />
          Métricas
        </button>
        <h2 className="font-display">Corpo</h2>
      </header>

      {/* Local Progress Photo Carousel (Reference Screenshot 1) */}
      <BodyPhotoCarousel
        todayIso={today}
        photos={progressPhotos}
        checkins={logs}
        initialWeight={userProfile?.peso_inicial_kg ?? null}
        onAddPhoto={addProgressPhoto}
        onDeletePhoto={deleteProgressPhoto}
      />

      {/* Segmented Tabs: Peso | Medidas | Avançado */}
      <div
        role="tablist"
        aria-label="Seções de corpo"
        className="grid grid-cols-3 gap-1.5 rounded-2xl p-1.5 bg-[var(--surface)] border border-[var(--line-soft)]"
      >
        {TAB_ITEMS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`min-h-11 rounded-xl text-xs font-bold transition-colors ${
                active
                  ? 'bg-[var(--brand)] text-white shadow-sm'
                  : 'text-[var(--muted-ink)] hover:text-[var(--ink)]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'peso' && (
        <BodyWeightChart
          trend={calibration.weight}
          goalKg={goalKg}
          onRegisterWeight={() => setTab('medidas')}
        />
      )}

      {tab === 'medidas' && (
        <div className="space-y-4">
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
              <MeasurementFields key={date} row={row} />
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
        </div>
      )}

      {tab === 'avancado' && (
        <AdaptiveCalibrationPanel
          report={calibration}
          hasActivePlan={Boolean(activePlan)}
          onApplyReactiveDeload={applyReactiveDeload}
        />
      )}
    </section>
  );
}
