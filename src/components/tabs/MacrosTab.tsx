import { RecordList, useRecordMotion } from '../RecordList';
import {
  DailyDateSelector,
  formatRoutineHeadingSuffix,
  shiftIsoDays,
} from '../DailyDateSelector';
import { timing } from '@/components/movement';
import {Expand} from '@/components/Expand';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Camera,
  Check,
  CloudOff,
  Copy,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  Utensils,
  Wand2,
} from 'lucide-react';
import { compressImageToJpegBase64, type MealEstimationResult } from '@/core/ai/macroVisionService';
import { resolveDailyPlan } from '@/core/engine/planResolver';
import type { MealFoodItem, MealOrigin } from '@/core/types/logs';
import { useShallow } from 'zustand/react/shallow';
import { useBayGymStore } from '@/state/useBayGymStore';

type EntryMode = 'manual' | 'texto' | 'foto';

const ORIGIN_BADGES: Record<MealOrigin, { label: string; bg: string }> = {
  manual: { label: 'Manual', bg: 'bg-[#EEF1F8] text-[#111318]' },
  foto_ia: { label: 'Foto', bg: 'bg-[#DBEAFE] text-[#1E3A8A]' },
  texto_ia: { label: 'Descrição', bg: 'bg-[#EDE9FE] text-[#4C1D95]' },
  foto_gemini: { label: 'Foto', bg: 'bg-[#DBEAFE] text-[#1E3A8A]' },
  texto_gemini: { label: 'Descrição', bg: 'bg-[#EDE9FE] text-[#4C1D95]' },
  favorito: { label: 'Favorito', bg: 'bg-[#FEF3C7] text-[#78350F]' },
};

export const MacrosTab: React.FC = () => {
  const recordMotion = useRecordMotion();
  const {
    todayIso,
    activePlan,
    resolvedDay,
    hasAiKey,
    allMealLogs,
    mealFavorites,
    pendingAiQueue,
    addMealLog,
    deleteMealLog,
    estimateMealWithAi,
    copyYesterdayMeals,
    saveMealFavorite,
    deleteMealFavorite,
    syncPendingAiQueue,
  } = useBayGymStore(
    useShallow((s) => ({
      todayIso: s.todayIso,
      activePlan: s.activePlan,
      resolvedDay: s.resolvedDay,
      hasAiKey: s.hasAiKey,
      allMealLogs: s.allMealLogs,
      mealFavorites: s.mealFavorites,
      pendingAiQueue: s.pendingAiQueue,
      addMealLog: s.addMealLog,
      deleteMealLog: s.deleteMealLog,
      estimateMealWithAi: s.estimateMealWithAi,
      copyYesterdayMeals: s.copyYesterdayMeals,
      saveMealFavorite: s.saveMealFavorite,
      deleteMealFavorite: s.deleteMealFavorite,
      syncPendingAiQueue: s.syncPendingAiQueue,
    }))
  );

  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  useEffect(() => {
    setSelectedDate((prev) => (prev > todayIso ? todayIso : prev));
  }, [todayIso]);

  const isToday = selectedDate === todayIso;
  const headingSuffix = formatRoutineHeadingSuffix(selectedDate, todayIso);
  const prevDateIso = shiftIsoDays(selectedDate, -1);

  const dayMeals = useMemo(
    () => allMealLogs.filter((m) => m.date.slice(0, 10) === selectedDate),
    [allMealLogs, selectedDate]
  );
  const prevDayMeals = useMemo(
    () => allMealLogs.filter((m) => m.date.slice(0, 10) === prevDateIso),
    [allMealLogs, prevDateIso]
  );

  const target = useMemo(() => {
    if (activePlan && selectedDate !== todayIso) {
      return resolveDailyPlan(activePlan, selectedDate).nutrition;
    }
    return (
      resolvedDay?.nutrition ?? {
        calorias_kcal: 2400,
        proteina_g: 160,
        carboidrato_g: 280,
        gordura_g: 70,
        fibras_g: 30,
        diferenciar_dia_treino_descanso: false,
      }
    );
  }, [activePlan, selectedDate, todayIso, resolvedDay?.nutrition]);

  const totals = useMemo(() => {
    return dayMeals.reduce(
      (acc, m) => ({
        kcal: acc.kcal + m.calorias_kcal,
        prot: acc.prot + m.proteina_g,
        carb: acc.carb + m.carboidrato_g,
        gord: acc.gord + m.gordura_g,
        fib: acc.fib + m.fibras_g,
      }),
      { kcal: 0, prot: 0, carb: 0, gord: 0, fib: 0 }
    );
  }, [dayMeals]);

  const [mode, setMode] = useState<EntryMode>('manual');

  // Manual / Confirmation Form state
  const [nome, setNome] = useState('');
  const [carb, setCarb] = useState('');
  const [fib, setFib] = useState('');
  const [prot, setProt] = useState('');
  const [gord, setGord] = useState('');
  const [kcalOverride, setKcalOverride] = useState('');
  const [saveAsFavorite, setSaveAsFavorite] = useState(false);
  const [pendingOrigin, setPendingOrigin] = useState<MealOrigin>('manual');
  const [pendingConfidence, setPendingConfidence] = useState<'baixa' | 'media' | 'alta' | null>(null);
  const [pendingItems, setPendingItems] = useState<MealFoodItem[]>([]);

  // Text & Photo AI states
  const [naturalText, setNaturalText] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const computedKcal = useMemo(() => {
    const c = Math.max(0, Number(carb) || 0);
    const p = Math.max(0, Number(prot) || 0);
    const g = Math.max(0, Number(gord) || 0);
    return Math.round(4 * c + 4 * p + 9 * g);
  }, [carb, prot, gord]);

  const effectiveKcal = kcalOverride.trim() !== '' ? Math.max(0, Math.round(Number(kcalOverride) || 0)) : computedKcal;

  const populateFormFromEstimation = (est: MealEstimationResult, origin: MealOrigin) => {
    setNome(est.nome_refeicao);
    setCarb(String(est.carboidrato_g));
    setFib(String(est.fibras_g));
    setProt(String(est.proteina_g));
    setGord(String(est.gordura_g));
    setKcalOverride(String(est.calorias_kcal));
    setPendingOrigin(origin);
    setPendingConfidence(est.confianca);
    setPendingItems(est.itens);
    setMode('manual');
    setFeedback(
      `Estimativa pronta. Confira os valores antes de salvar.`
    );
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setFeedback(null);
    setAiLoading(true);
    try {
      const compressed = await compressImageToJpegBase64(file, 1024, 0.8);
      const result = await estimateMealWithAi({
        imageBase64: compressed.base64,
        mimeType: compressed.mimeType,
        textDescription: naturalText.trim() || undefined,
        targetDate: selectedDate,
      });
      if ('queuedOffline' in result) {
        setFeedback('Foto salva para estimar mais tarde.');
      } else {
        populateFormFromEstimation(result, result.origin);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao analisar foto da refeição.');
    } finally {
      setAiLoading(false);
      e.target.value = '';
    }
  };

  const handleEstimateText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!naturalText.trim()) return;
    setErrorMsg(null);
    setFeedback(null);
    setAiLoading(true);
    try {
      const result = await estimateMealWithAi({
        textDescription: naturalText.trim(),
        targetDate: selectedDate,
      });
      if ('queuedOffline' in result) {
        setFeedback('Descrição salva para estimar mais tarde.');
        setNaturalText('');
      } else {
        populateFormFromEstimation(result, result.origin);
        setNaturalText('');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao estimar macros pelo texto.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const mealName = nome.trim() || 'Refeição';
    const c = Math.max(0, Number(carb) || 0);
    const f = Math.max(0, Number(fib) || 0);
    const p = Math.max(0, Number(prot) || 0);
    const g = Math.max(0, Number(gord) || 0);

    await addMealLog({
      date: selectedDate,
      nome_refeicao: mealName,
      carboidrato_g: c,
      fibras_g: f,
      proteina_g: p,
      gordura_g: g,
      calorias_kcal: effectiveKcal,
      origem_registro: pendingOrigin,
      confianca_ia: pendingConfidence,
      itens: pendingItems,
    });

    if (saveAsFavorite) {
      await saveMealFavorite({
        nome_refeicao: mealName,
        carboidrato_g: c,
        fibras_g: f,
        proteina_g: p,
        gordura_g: g,
        calorias_kcal: effectiveKcal,
        itens: pendingItems,
      });
    }

    setNome('');
    setCarb('');
    setFib('');
    setProt('');
    setGord('');
    setKcalOverride('');
    setSaveAsFavorite(false);
    setPendingOrigin('manual');
    setPendingConfidence(null);
    setPendingItems([]);
    setFeedback(`"${mealName}" salva.`);
  };

  const handleQuickAddFavorite = async (favId: string) => {
    const fav = mealFavorites.find((f) => f.id === favId);
    if (!fav) return;
    await addMealLog({
      date: selectedDate,
      nome_refeicao: fav.nome_refeicao,
      carboidrato_g: fav.carboidrato_g,
      fibras_g: fav.fibras_g,
      proteina_g: fav.proteina_g,
      gordura_g: fav.gordura_g,
      calorias_kcal: fav.calorias_kcal,
      origem_registro: 'favorito',
      confianca_ia: null,
      itens: fav.itens,
    });
    setFeedback(`Favorito "${fav.nome_refeicao}" adicionado!`);
  };

  const handleCopyYesterday = async () => {
    const count = await copyYesterdayMeals(selectedDate);
    setFeedback(
      count > 0
        ? `${count} ${count === 1 ? 'refeição copiada' : 'refeições copiadas'} ${isToday ? 'de ontem' : 'do dia anterior'}.`
        : isToday
          ? 'Nenhuma refeição registrada ontem.'
          : 'Nenhuma refeição registrada no dia anterior.'
    );
  };

  const handleSyncQueue = async () => {
    setErrorMsg(null);
    setSyncingQueue(true);
    try {
      const res = await syncPendingAiQueue();
      setFeedback(
        `${res.processed} ${res.processed === 1 ? 'refeição estimada' : 'refeições estimadas'}.` +
        (res.failed > 0 ? ` Não foi possível estimar ${res.failed}.` : '')
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível estimar as refeições.');
    } finally {
      setSyncingQueue(false);
    }
  };

  const macroBars = [
    {
      label: 'Calorias',
      value: Math.round(totals.kcal),
      goal: Math.max(1, target.calorias_kcal),
      unit: 'calorias',
      color: '#E63946',
    },
    {
      label: 'Proteína',
      value: Math.round(totals.prot),
      goal: Math.max(1, target.proteina_g),
      unit: 'gramas',
      color: '#10B981',
    },
    {
      label: 'Carboidratos',
      value: Math.round(totals.carb),
      goal: Math.max(1, target.carboidrato_g),
      unit: 'gramas',
      color: '#3B82F6',
    },
    {
      label: 'Gorduras',
      value: Math.round(totals.gord),
      goal: Math.max(1, target.gordura_g),
      unit: 'gramas',
      color: '#F59E0B',
    },
    {
      label: 'Fibras',
      value: Math.round(totals.fib),
      goal: Math.max(1, target.fibras_g),
      unit: 'gramas',
      color: '#8B5CF6',
    },
  ];

  return (
    <div className="space-y-4 pb-6">
      <DailyDateSelector
        selectedDate={selectedDate}
        todayIso={todayIso}
        onChange={setSelectedDate}
        contextLabel="data da alimentação"
      />

      {/* Daily Macros & Fiber Dashboard */}
      <section className="bay-card p-4 space-y-3" aria-label="Resumo diário de macronutrientes">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display font-bold text-lg">Alimentação {headingSuffix}</h2>
          <div className="text-right">
            <p className="font-mono-num font-bold text-xl text-[#111318]">
              {Math.round(totals.kcal)}
              <span className="text-xs font-semibold text-[#525866]"> / {target.calorias_kcal}</span>
            </p>
            <p className="text-[11px] font-semibold text-[#525866]">calorias</p>
          </div>
        </div>

        <div className="space-y-2.5">
          {macroBars.map((bar) => {
            const pct = Math.min(100, Math.round((bar.value / bar.goal) * 100));
            return (
              <div key={bar.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>{bar.label}</span>
                  <span className="font-mono-num text-[#111318]">
                    {bar.value} / {bar.goal} {bar.unit} ({pct}%)
                  </span>
                </div>
                <div className="w-full h-3 rounded-full border-2 border-[#111318] bg-[#F5F6FA] overflow-hidden">
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: pct / 100 }}
                    transition={timing('data')}
                    className="h-full"
                    style={{ backgroundColor: bar.color, transformOrigin: "left" }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Pending Offline AI Queue Banner */}
      {pendingAiQueue.length > 0 && (
        <section
          role="status"
          className="bay-card-sm bg-[#FEF3C7] p-3.5 flex items-center justify-between gap-2.5"
        >
          <div className="flex items-start gap-2">
            <CloudOff className="w-4 h-4 text-[#92400E] shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-bold text-[#78350F]">
                {pendingAiQueue.length} {pendingAiQueue.length === 1 ? 'refeição aguardando estimativa' : 'refeições aguardando estimativa'}
              </p>
              <p className="text-[11px] text-[#92400E]">
                As estimativas precisam de internet e de uma chave de IA.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={syncingQueue}
            onClick={() => void handleSyncQueue()}
            className="bay-btn bay-btn-soft text-xs px-3 min-h-[40px] shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingQueue ? 'animate-spin' : ''}`} />
            Estimar agora
          </button>
        </section>
      )}

      {/* Feedback / Error Banners */}
      <Expand>{feedback && (
        <div className="bay-card-sm bg-[#D1FAE5] text-[#064E3B] p-3 text-xs font-bold flex items-center justify-between gap-2">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="min-h-11 min-w-11 font-bold text-inherit"
          >
            OK
          </button>
        </div>
      )}</Expand>
      {errorMsg && (
        <div role="alert" className="bay-card-sm bg-[#FFE4E6] text-[#9F1239] p-3 text-xs font-bold">
          {errorMsg}
        </div>
      )}

      {/* 3-Speed Meal Logging Card */}
      <section className="bay-card p-4 space-y-3.5" aria-label="Registrar refeição">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display font-bold text-base">Registrar refeição</h3>
          <button
            type="button"
            onClick={() => void handleCopyYesterday()}
            disabled={prevDayMeals.length === 0}
            className="bay-btn bay-btn-soft text-[11px] px-2.5 min-h-[38px]"
          >
            <Copy className="w-3.5 h-3.5" />
            {isToday
              ? `Copiar de ontem (${prevDayMeals.length})`
              : `Copiar do dia anterior (${prevDayMeals.length})`}
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="meal-options grid grid-cols-3 gap-2">
          <button
            aria-pressed={mode === 'foto'}
            type="button"
            onClick={() => setMode('foto')}
            className={`min-h-[44px] rounded-xl border-2 border-[#111318] text-xs font-bold flex items-center justify-center gap-1 ${
              mode === 'foto' ? 'bg-[#111318] text-white' : 'bg-white text-[#111318]'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            Foto
          </button>
          <button
            aria-pressed={mode === 'texto'}
            type="button"
            onClick={() => setMode('texto')}
            className={`min-h-[44px] rounded-xl border-2 border-[#111318] text-xs font-bold flex items-center justify-center gap-1 ${
              mode === 'texto' ? 'bg-[#111318] text-white' : 'bg-white text-[#111318]'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" />
            Descrição
          </button>
          <button
            aria-pressed={mode === 'manual'}
            type="button"
            onClick={() => {
              setMode('manual');
              setPendingOrigin('manual');
              setPendingConfidence(null);
            }}
            className={`min-h-[44px] rounded-xl border-2 border-[#111318] text-xs font-bold flex items-center justify-center gap-1 ${
              mode === 'manual' ? 'bg-[#111318] text-white' : 'bg-white text-[#111318]'
            }`}
          >
            <Utensils className="w-3.5 h-3.5" />
            Manual
          </button>
        </div>

        {/* Quick Favorites Chips */}
        {mealFavorites.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#525866]">
              Favoritos 1-toque
            </p>
            <div className="flex flex-wrap gap-1.5">
              {mealFavorites.map((fav) => (
                <div
                  key={fav.id}
                  className="inline-flex items-center rounded-xl border-2 border-[#111318] bg-[#FEF3C7] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => void handleQuickAddFavorite(fav.id)}
                    className="px-2.5 py-1.5 min-h-[38px] text-xs font-bold text-[#78350F] bg-transparent border-0 cursor-pointer flex items-center gap-1"
                  >
                    <Star className="w-3 h-3 fill-current" />
                    {fav.nome_refeicao} ({fav.calorias_kcal} calorias)
                  </button>
                  <button
                    type="button"
                    aria-label={`Remover favorito ${fav.nome_refeicao}`}
                    onClick={() => void deleteMealFavorite(fav.id)}
                    className="px-2 min-h-[38px] border-l border-[#111318]/20 text-[#78350F] bg-transparent cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Speed 1: Photo Vision */}
        {mode === 'foto' && (
          <div className="space-y-2.5 pt-1">
            <p className="text-xs text-[#525866]">
              Tire uma foto ou escolha uma da galeria.
              {!hasAiKey && ' Sem uma chave de IA, a foto ficará guardada para estimar mais tarde.'}
            </p>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoChange}
              className="visually-hidden"
              id="meal-photo-input"
            />
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => photoInputRef.current?.click()}
              className="bay-btn bay-btn-primary w-full text-sm"
            >
              <Camera className="w-4 h-4" />
              {aiLoading ? 'Analisando prato...' : 'Fotografar / Escolher Foto do Prato'}
            </button>
          </div>
        )}

        {/* Speed 2: Natural Text */}
        {mode === 'texto' && (
          <form onSubmit={handleEstimateText} className="space-y-2.5 pt-1">
            <label htmlFor="meal-natural-text" className="text-xs font-bold block">
              Descreva sua refeição
            </label>
            <textarea
              id="meal-natural-text"
              rows={3}
              value={naturalText}
              onChange={(e) => setNaturalText(e.target.value)}
              placeholder="Ex: 200g arroz branco, 150g peito de frango grelhado, 1 colher azeite, salada"
              className="bay-input text-sm"
            />
            <button
              type="submit"
              disabled={aiLoading || !naturalText.trim()}
              className="bay-btn bay-btn-primary w-full text-sm"
            >
              <Sparkles className="w-4 h-4" />
              {aiLoading ? 'Estimando…' : 'Estimar refeição'}
            </button>
          </form>
        )}

        {/* Speed 3: Manual + Confirmation Form */}
        {mode === 'manual' && (
          <form onSubmit={handleSaveManual} className="space-y-3 pt-1">
            <div className="space-y-1">
              <label htmlFor="meal-name" className="text-xs font-bold block">
                Nome da refeição
              </label>
              <input
                id="meal-name"
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: Almoço pós-treino"
                className="bay-input text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label htmlFor="meal-prot" className="text-xs font-bold block">
                  Proteína em gramas
                </label>
                <input
                  id="meal-prot"
                  type="number"
                  min={0}
                  step="0.5"
                  value={prot}
                  onChange={(e) => setProt(e.target.value)}
                  placeholder="0"
                  className="bay-input text-sm font-mono-num"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="meal-carb" className="text-xs font-bold block">
                  Carboidratos em gramas
                </label>
                <input
                  id="meal-carb"
                  type="number"
                  min={0}
                  step="0.5"
                  value={carb}
                  onChange={(e) => setCarb(e.target.value)}
                  placeholder="0"
                  className="bay-input text-sm font-mono-num"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="meal-gord" className="text-xs font-bold block">
                  Gorduras em gramas
                </label>
                <input
                  id="meal-gord"
                  type="number"
                  min={0}
                  step="0.5"
                  value={gord}
                  onChange={(e) => setGord(e.target.value)}
                  placeholder="0"
                  className="bay-input text-sm font-mono-num"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="meal-fib" className="text-xs font-bold block">
                  Fibras em gramas
                </label>
                <input
                  id="meal-fib"
                  type="number"
                  min={0}
                  step="0.5"
                  value={fib}
                  onChange={(e) => setFib(e.target.value)}
                  placeholder="0"
                  className="bay-input text-sm font-mono-num"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="meal-kcal" className="text-xs font-bold block">
                Estimativa de {computedKcal} calorias
              </label>
              <input
                id="meal-kcal"
                type="number"
                min={0}
                value={kcalOverride}
                onChange={(e) => setKcalOverride(e.target.value)}
                placeholder={String(computedKcal)}
                className="bay-input text-sm font-mono-num"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer min-h-[40px]">
              <input
                type="checkbox"
                checked={saveAsFavorite}
                onChange={(e) => setSaveAsFavorite(e.target.checked)}
                className="w-5 h-5 accent-[#E63946]"
              />
              Adicionar aos favoritos
            </label>

            <button type="submit" className="bay-btn bay-btn-primary w-full text-sm">
              <Check className="w-4 h-4" />
              Salvar refeição ({effectiveKcal} calorias)
            </button>
          </form>
        )}
      </section>

      {/* Logged Meals for Selected Day */}
      <section className="bay-card p-4 space-y-2.5" aria-label={`Refeições ${headingSuffix}`}>
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-base">Refeições {headingSuffix}</h3>
          <span className="text-xs font-mono-num font-bold text-[#525866]">
            {dayMeals.length} {dayMeals.length === 1 ? 'refeição' : 'refeições'}
          </span>
        </div>

        {dayMeals.length === 0 ? (
          <p className="text-xs text-[#525866] py-2">
            Nenhuma refeição registrada {headingSuffix}.
          </p>
        ) : (
          <RecordList>
            {dayMeals.map((meal) => {
              const badge = ORIGIN_BADGES[meal.origem_registro] ?? ORIGIN_BADGES.manual;
              return (
                <motion.div
                  {...recordMotion}
                  key={meal.id}
                  className="p-3 rounded-xl bg-[#F5F6FA] border-2 border-[#111318] flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="font-bold text-sm truncate">{meal.nome_refeicao}</p>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border border-[#111318] ${badge.bg}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono-num text-[#525866] mt-1">{meal.calorias_kcal} calorias</p>
                    <details className="text-[11px] text-[#525866] mt-1">
                      <summary className="cursor-pointer">Nutrientes</summary>
                      {meal.confianca_ia && (
                        <p>Confiança da estimativa: {meal.confianca_ia === 'media' ? 'média' : meal.confianca_ia}</p>
                      )}
                      <p>Proteínas: {meal.proteina_g} gramas · Carboidratos: {meal.carboidrato_g} gramas</p>
                      <p>Gorduras: {meal.gordura_g} gramas · Fibras: {meal.fibras_g} gramas</p>
                    </details>
                  </div>
                  <button
                    type="button"
                    aria-label={`Excluir refeição ${meal.nome_refeicao}`}
                    onClick={() => void deleteMealLog(meal.id)}
                    className="w-10 h-10 rounded-xl border-2 border-[#111318] bg-white text-[#E63946] flex items-center justify-center shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </motion.div>
              );
            })}
          </RecordList>
        )}
      </section>
    </div>
  );
};
