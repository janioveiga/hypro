import { RecordList, useRecordMotion } from '../RecordList';
import {
  DailyDateSelector,
  formatRoutineHeadingSuffix,
  shiftIsoDays,
  useRoutineDate,
} from '../DailyDateSelector';
import {
  MEAL_CATEGORIES,
  MEAL_CATEGORY_LABELS,
  MealPlanSection,
} from './MealPlanSection';
import { timing } from '@/components/movement';
import { Expand } from '@/components/Expand';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Camera,
  Check,
  CloudOff,
  Copy,
  ImagePlus,
  Pencil,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  Utensils,
  Wand2,
  X,
} from 'lucide-react';
import { compressImageToJpegBase64, type MealEstimationResult } from '@/core/ai/macroVisionService';
import { resolveDailyPlan } from '@/core/engine/planResolver';
import type { MealCategory, MealFavorite, MealFoodItem, MealLog, MealOrigin } from '@/core/types/logs';
import type { MealPlanSlot } from '@/core/types/protocol';
import { useShallow } from 'zustand/react/shallow';
import { useBayGymStore } from '@/state/useBayGymStore';

type EntryMode = 'manual' | 'texto' | 'foto';

const PORTION_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

const ORIGIN_BADGES: Record<MealOrigin, { label: string; bg: string }> = {
  manual: { label: 'Manual', bg: 'bg-[#EEF1F8] text-[#111318]' },
  foto_ia: { label: 'Foto', bg: 'bg-[#DBEAFE] text-[#1E3A8A]' },
  texto_ia: { label: 'Descrição', bg: 'bg-[#EDE9FE] text-[#4C1D95]' },
  foto_gemini: { label: 'Foto', bg: 'bg-[#DBEAFE] text-[#1E3A8A]' },
  texto_gemini: { label: 'Descrição', bg: 'bg-[#EDE9FE] text-[#4C1D95]' },
  favorito: { label: 'Favorito', bg: 'bg-[#FEF3C7] text-[#78350F]' },
};

function roundMacro(val: number): number {
  return Math.round(val * 10) / 10;
}

function scaleFoodItems(items: MealFoodItem[], multiplier: number): MealFoodItem[] {
  if (multiplier === 1) return items;
  return items.map((item) => ({
    ...item,
    porcao_estimada: `${multiplier}× ${item.porcao_estimada}`,
    carboidrato_g: roundMacro(item.carboidrato_g * multiplier),
    fibras_g: roundMacro(item.fibras_g * multiplier),
    proteina_g: roundMacro(item.proteina_g * multiplier),
    gordura_g: roundMacro(item.gordura_g * multiplier),
    calorias_kcal: Math.round(item.calorias_kcal * multiplier),
  }));
}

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
    updateMealLog,
    deleteMealLog,
    estimateMealWithAi,
    copyYesterdayMeals,
    saveMealFavorite,
    deleteMealFavorite,
    deletePendingAiItem,
    updateActivePlanNutrition,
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
      updateMealLog: s.updateMealLog,
      deleteMealLog: s.deleteMealLog,
      estimateMealWithAi: s.estimateMealWithAi,
      copyYesterdayMeals: s.copyYesterdayMeals,
      saveMealFavorite: s.saveMealFavorite,
      deleteMealFavorite: s.deleteMealFavorite,
      deletePendingAiItem: s.deletePendingAiItem,
      updateActivePlanNutrition: s.updateActivePlanNutrition,
      syncPendingAiQueue: s.syncPendingAiQueue,
    }))
  );

  const [selectedDate, setSelectedDate] = useRoutineDate(todayIso);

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

  const selectedResolved = useMemo(() => {
    if (activePlan && selectedDate !== todayIso) {
      return resolveDailyPlan(activePlan, selectedDate);
    }
    return resolvedDay;
  }, [activePlan, selectedDate, todayIso, resolvedDay]);

  const target = selectedResolved?.nutrition ?? {
    calorias_kcal: 2400,
    proteina_g: 160,
    carboidrato_g: 280,
    gordura_g: 70,
    fibras_g: 30,
    diferenciar_dia_treino_descanso: false,
  };
  const nutritionDayType = selectedResolved?.nutritionDayType ?? 'padrao';
  const dayMealSlots = selectedResolved?.mealPlanSlots ?? [];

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
  const [favoriteCategory, setFavoriteCategory] = useState<MealCategory>('outro');
  const [editingFavoriteId, setEditingFavoriteId] = useState<string | null>(null);
  const [pendingOrigin, setPendingOrigin] = useState<MealOrigin>('manual');
  const [pendingConfidence, setPendingConfidence] = useState<'baixa' | 'media' | 'alta' | null>(null);
  const [pendingItems, setPendingItems] = useState<MealFoodItem[]>([]);
  const [pendingObservation, setPendingObservation] = useState<string | null>(null);

  // Templates filter & portion multiplier
  const [templateFilter, setTemplateFilter] = useState<'todos' | MealCategory>('todos');
  const [portionMultiplier, setPortionMultiplier] = useState<number>(1);

  // Inline meal editing state
  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [editMealName, setEditMealName] = useState('');
  const [editMealProt, setEditMealProt] = useState('');
  const [editMealCarb, setEditMealCarb] = useState('');
  const [editMealGord, setEditMealGord] = useState('');
  const [editMealFib, setEditMealFib] = useState('');
  const [editMealKcal, setEditMealKcal] = useState('');

  // Text & Photo AI states (isolated so text never leaks into photo)
  const [naturalText, setNaturalText] = useState('');
  const [photoNote, setPhotoNote] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [busyMutation, setBusyMutation] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const computedKcal = useMemo(() => {
    const c = Math.max(0, Number(carb) || 0);
    const p = Math.max(0, Number(prot) || 0);
    const g = Math.max(0, Number(gord) || 0);
    return Math.round(4 * c + 4 * p + 9 * g);
  }, [carb, prot, gord]);

  const effectiveKcal =
    kcalOverride.trim() !== '' ? Math.max(0, Math.round(Number(kcalOverride) || 0)) : computedKcal;

  // Editing any macro clears stale kcalOverride so calories always track edited macros
  const handleMacroFieldChange = (setter: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setter(e.target.value);
    if (kcalOverride !== '') setKcalOverride('');
  };

  const resetManualForm = () => {
    setNome('');
    setCarb('');
    setFib('');
    setProt('');
    setGord('');
    setKcalOverride('');
    setSaveAsFavorite(false);
    setFavoriteCategory('outro');
    setEditingFavoriteId(null);
    setPendingOrigin('manual');
    setPendingConfidence(null);
    setPendingItems([]);
    setPendingObservation(null);
  };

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
    setPendingObservation(est.observacao_curta || null);
    setEditingFavoriteId(null);
    setMode('manual');
    setFeedback('Estimativa pronta. Confira os valores antes de salvar.');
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
        textDescription: photoNote.trim() || undefined,
        targetDate: selectedDate,
      });
      if ('queuedOffline' in result) {
        setFeedback('Foto salva na fila para estimar quando houver conexão e chave de IA.');
        setPhotoNote('');
      } else {
        populateFormFromEstimation(result, result.origin);
        setPhotoNote('');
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
    if (!naturalText.trim() || aiLoading) return;
    setErrorMsg(null);
    setFeedback(null);
    setAiLoading(true);
    try {
      const result = await estimateMealWithAi({
        textDescription: naturalText.trim(),
        targetDate: selectedDate,
      });
      if ('queuedOffline' in result) {
        setFeedback('Descrição salva na fila para estimar mais tarde.');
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
    if (busyMutation) return;
    setErrorMsg(null);
    setBusyMutation(true);
    try {
      const mealName = nome.trim() || 'Refeição';
      const c = Math.max(0, Number(carb) || 0);
      const f = Math.max(0, Number(fib) || 0);
      const p = Math.max(0, Number(prot) || 0);
      const g = Math.max(0, Number(gord) || 0);

      if (editingFavoriteId) {
        await saveMealFavorite({
          id: editingFavoriteId,
          nome_refeicao: mealName,
          categoria: favoriteCategory,
          carboidrato_g: c,
          fibras_g: f,
          proteina_g: p,
          gordura_g: g,
          calorias_kcal: effectiveKcal,
          itens: pendingItems,
          observacao: pendingObservation,
        });
        resetManualForm();
        setFeedback(`Template "${mealName}" atualizado.`);
        return;
      }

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
        observacao_curta: pendingObservation,
      });

      if (saveAsFavorite) {
        await saveMealFavorite({
          nome_refeicao: mealName,
          categoria: favoriteCategory,
          carboidrato_g: c,
          fibras_g: f,
          proteina_g: p,
          gordura_g: g,
          calorias_kcal: effectiveKcal,
          itens: pendingItems,
          observacao: pendingObservation,
        });
      }

      resetManualForm();
      setFeedback(`"${mealName}" salva.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível salvar a refeição.');
    } finally {
      setBusyMutation(false);
    }
  };

  const handleQuickAddFavorite = async (fav: MealFavorite) => {
    if (busyMutation) return;
    setErrorMsg(null);
    setBusyMutation(true);
    try {
      const m = portionMultiplier;
      const suffix = m === 1 ? '' : ` (${m}×)`;
      await addMealLog({
        date: selectedDate,
        nome_refeicao: `${fav.nome_refeicao}${suffix}`,
        carboidrato_g: roundMacro(fav.carboidrato_g * m),
        fibras_g: roundMacro(fav.fibras_g * m),
        proteina_g: roundMacro(fav.proteina_g * m),
        gordura_g: roundMacro(fav.gordura_g * m),
        calorias_kcal: Math.round(fav.calorias_kcal * m),
        origem_registro: 'favorito',
        confianca_ia: null,
        itens: scaleFoodItems(fav.itens, m),
        observacao_curta: fav.observacao ?? null,
      });
      setFeedback(`Favorito "${fav.nome_refeicao}${suffix}" adicionado!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao adicionar favorito.');
    } finally {
      setBusyMutation(false);
    }
  };

  const handleLogMealPlanSlot = async (slot: MealPlanSlot, multiplier: number) => {
    if (busyMutation) return;
    setErrorMsg(null);
    setBusyMutation(true);
    try {
      const suffix = multiplier === 1 ? '' : ` (${multiplier}×)`;
      await addMealLog({
        date: selectedDate,
        nome_refeicao: `${slot.nome}${suffix}`,
        carboidrato_g: roundMacro(slot.carboidrato_g * multiplier),
        fibras_g: roundMacro(slot.fibras_g * multiplier),
        proteina_g: roundMacro(slot.proteina_g * multiplier),
        gordura_g: roundMacro(slot.gordura_g * multiplier),
        calorias_kcal: Math.round(slot.calorias_kcal * multiplier),
        origem_registro: 'favorito',
        confianca_ia: null,
        itens: [],
        observacao_curta: slot.alimentos_sugeridos ?? null,
      });
      setFeedback(`"${slot.nome}${suffix}" registrada do plano alimentar.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao registrar refeição do plano.');
    } finally {
      setBusyMutation(false);
    }
  };

  const handleStartEditFavorite = (fav: MealFavorite) => {
    setMode('manual');
    setEditingFavoriteId(fav.id);
    setNome(fav.nome_refeicao);
    setFavoriteCategory(fav.categoria ?? 'outro');
    setProt(String(fav.proteina_g));
    setCarb(String(fav.carboidrato_g));
    setGord(String(fav.gordura_g));
    setFib(String(fav.fibras_g));
    setKcalOverride(String(fav.calorias_kcal));
    setPendingItems(fav.itens ?? []);
    setPendingObservation(fav.observacao ?? null);
    setSaveAsFavorite(false);
    setFeedback(`Editando template "${fav.nome_refeicao}".`);
  };

  const handleSaveMealAsTemplate = async (meal: MealLog) => {
    if (busyMutation) return;
    setErrorMsg(null);
    setBusyMutation(true);
    try {
      await saveMealFavorite({
        nome_refeicao: meal.nome_refeicao,
        categoria: 'outro',
        carboidrato_g: meal.carboidrato_g,
        fibras_g: meal.fibras_g,
        proteina_g: meal.proteina_g,
        gordura_g: meal.gordura_g,
        calorias_kcal: meal.calorias_kcal,
        itens: meal.itens ?? [],
        observacao: meal.observacao_curta ?? null,
      });
      setFeedback(`"${meal.nome_refeicao}" salva nos templates.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao salvar template.');
    } finally {
      setBusyMutation(false);
    }
  };

  const handleStartEditMeal = (meal: MealLog) => {
    setEditingMealId(meal.id);
    setEditMealName(meal.nome_refeicao);
    setEditMealProt(String(meal.proteina_g));
    setEditMealCarb(String(meal.carboidrato_g));
    setEditMealGord(String(meal.gordura_g));
    setEditMealFib(String(meal.fibras_g));
    setEditMealKcal(String(meal.calorias_kcal));
  };

  const handleCommitEditMeal = async (mealId: string) => {
    if (busyMutation) return;
    setErrorMsg(null);
    setBusyMutation(true);
    try {
      const p = Math.max(0, Number(editMealProt) || 0);
      const c = Math.max(0, Number(editMealCarb) || 0);
      const g = Math.max(0, Number(editMealGord) || 0);
      const f = Math.max(0, Number(editMealFib) || 0);
      const kcal =
        editMealKcal.trim() !== ''
          ? Math.max(0, Math.round(Number(editMealKcal) || 0))
          : Math.round(p * 4 + c * 4 + g * 9);
      await updateMealLog(mealId, {
        nome_refeicao: editMealName.trim() || 'Refeição',
        proteina_g: p,
        carboidrato_g: c,
        gordura_g: g,
        fibras_g: f,
        calorias_kcal: kcal,
      });
      setEditingMealId(null);
      setFeedback('Refeição atualizada.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao atualizar refeição.');
    } finally {
      setBusyMutation(false);
    }
  };

  const handleDeleteMeal = async (meal: MealLog) => {
    if (busyMutation) return;
    setErrorMsg(null);
    setBusyMutation(true);
    try {
      await deleteMealLog(meal.id);
      if (editingMealId === meal.id) setEditingMealId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao excluir refeição.');
    } finally {
      setBusyMutation(false);
    }
  };

  const handleCopyYesterday = async () => {
    if (busyMutation) return;
    setErrorMsg(null);
    setBusyMutation(true);
    try {
      const count = await copyYesterdayMeals(selectedDate);
      setFeedback(
        count > 0
          ? `${count} ${count === 1 ? 'refeição copiada' : 'refeições copiadas'} ${isToday ? 'de ontem' : 'do dia anterior'}.`
          : prevDayMeals.length > 0
            ? 'As refeições do dia anterior já foram copiadas para este dia.'
            : isToday
              ? 'Nenhuma refeição registrada ontem.'
              : 'Nenhuma refeição registrada no dia anterior.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao copiar refeições.');
    } finally {
      setBusyMutation(false);
    }
  };

  const handleSyncQueue = useCallback(async (silent = false) => {
    if (syncingQueue) return;
    if (!silent) setErrorMsg(null);
    setSyncingQueue(true);
    try {
      const res = await syncPendingAiQueue();
      if (!silent || res.processed > 0) {
        setFeedback(
          `${res.processed} ${res.processed === 1 ? 'refeição estimada' : 'refeições estimadas'}.` +
            (res.failed > 0 ? ` Não foi possível estimar ${res.failed}.` : '')
        );
      }
    } catch (err) {
      if (!silent) {
        setErrorMsg(err instanceof Error ? err.message : 'Não foi possível estimar as refeições.');
      }
    } finally {
      setSyncingQueue(false);
    }
  }, [syncingQueue, syncPendingAiQueue]);

  // Automatically process pending offline AI queue when connectivity returns or app resumes
  useEffect(() => {
    if (!hasAiKey || pendingAiQueue.length === 0) return;
    const onReconnect = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      void handleSyncQueue(true);
    };
    window.addEventListener('online', onReconnect);
    window.addEventListener('baygym:app-resume', onReconnect);
    return () => {
      window.removeEventListener('online', onReconnect);
      window.removeEventListener('baygym:app-resume', onReconnect);
    };
  }, [hasAiKey, pendingAiQueue.length, handleSyncQueue]);

  const filteredFavorites = useMemo(() => {
    if (templateFilter === 'todos') return mealFavorites;
    return mealFavorites.filter((f) => (f.categoria ?? 'outro') === templateFilter);
  }, [mealFavorites, templateFilter]);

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

  const baseNutrition =
    activePlan?.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria ?? target;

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
          <div className="space-y-1">
            <h2 className="font-display font-bold text-lg">Alimentação {headingSuffix}</h2>
            {nutritionDayType !== 'padrao' && (
              <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border border-[#111318] bg-[#EEF1F8] text-[#111318]">
                {nutritionDayType === 'treino' ? 'Dia de treino' : 'Dia de descanso'}
              </span>
            )}
          </div>
          <div className="text-right">
            <p className="font-mono-num font-bold text-xl text-[#111318]">
              {Math.round(totals.kcal)}
              <span className="text-xs font-semibold text-[#525866]"> / {target.calorias_kcal}</span>
            </p>
            <p className="text-[11px] font-semibold text-[#525866]">calorias</p>
          </div>
        </div>

        {target.observacao && (
          <p className="text-xs text-[#525866] bg-[#F5F6FA] rounded-xl px-3 py-2 border border-[#111318]/15">
            {target.observacao}
          </p>
        )}

        <div className="space-y-2.5">
          {macroBars.map((bar) => {
            const rawPct = Math.round((bar.value / bar.goal) * 100);
            const clampedScale = Math.min(1, Math.max(0, bar.value / bar.goal));
            const isOver = rawPct > 110;
            return (
              <div key={bar.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>{bar.label}</span>
                  <span className={`font-mono-num ${isOver ? 'text-[#B91C1C]' : 'text-[#111318]'}`}>
                    {bar.value} / {bar.goal} {bar.unit} ({rawPct}%)
                  </span>
                </div>
                <div className="w-full h-3 rounded-full border-2 border-[#111318] bg-[#F5F6FA] overflow-hidden">
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: clampedScale }}
                    transition={timing('data')}
                    className="h-full"
                    style={{
                      backgroundColor: isOver ? '#DC2626' : bar.color,
                      transformOrigin: 'left',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Pending Offline AI Queue Banner + Item Management */}
      {pendingAiQueue.length > 0 && (
        <section role="status" className="bay-card-sm bg-[#FEF3C7] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-start gap-2">
              <CloudOff className="w-4 h-4 text-[#92400E] shrink-0 mt-0.5" />
              <div className="text-xs">
                <p className="font-bold text-[#78350F]">
                  {pendingAiQueue.length}{' '}
                  {pendingAiQueue.length === 1
                    ? 'refeição aguardando estimativa'
                    : 'refeições aguardando estimativa'}
                </p>
                <p className="text-[11px] text-[#92400E]">
                  As estimativas precisam de internet e de uma chave de IA.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={syncingQueue}
              onClick={() => void handleSyncQueue(false)}
              className="bay-btn bay-btn-soft text-xs px-3 min-h-[40px] shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingQueue ? 'animate-spin' : ''}`} />
              Estimar agora
            </button>
          </div>
          <details className="text-xs text-[#78350F]">
            <summary className="cursor-pointer font-bold">Gerenciar itens na fila</summary>
            <div className="space-y-1.5 pt-2">
              {pendingAiQueue.map((item) => (
                <div
                  key={item.id}
                  className="p-2 rounded-lg bg-white/80 border border-[#92400E]/30 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-bold truncate">
                      {item.type === 'meal_photo' ? 'Foto' : 'Descrição'} · {item.target_date}
                    </p>
                    {item.text_prompt && (
                      <p className="text-[11px] truncate text-[#525866]">{item.text_prompt}</p>
                    )}
                    {item.error_message && (
                      <p className="text-[11px] text-[#9F1239]">{item.error_message}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={`Remover item da fila ${item.id}`}
                    onClick={() => void deletePendingAiItem(item.id)}
                    className="w-8 h-8 rounded-lg border border-[#111318]/25 bg-white text-[#E63946] flex items-center justify-center shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </details>
        </section>
      )}

      {/* Feedback / Error Banners */}
      <Expand>
        {feedback && (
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
        )}
      </Expand>
      {errorMsg && (
        <div role="alert" className="bay-card-sm bg-[#FFE4E6] text-[#9F1239] p-3 text-xs font-bold">
          {errorMsg}
        </div>
      )}

      {/* Editable Meal Plan Slots & Training/Rest Targets */}
      {activePlan && (
        <MealPlanSection
          baseNutrition={baseNutrition}
          daySlots={dayMealSlots}
          nutritionDayType={nutritionDayType}
          portionMultiplier={portionMultiplier}
          disabled={busyMutation}
          onLogSlot={handleLogMealPlanSlot}
          onSaveNutrition={async (patch) => {
            await updateActivePlanNutrition(patch);
            setFeedback('Plano alimentar atualizado.');
          }}
        />
      )}

      {/* 3-Speed Meal Logging Card */}
      <section className="bay-card p-4 space-y-3.5" aria-label="Registrar refeição">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display font-bold text-base">
            {editingFavoriteId ? 'Editar template' : 'Registrar refeição'}
          </h3>
          <button
            type="button"
            onClick={() => void handleCopyYesterday()}
            disabled={prevDayMeals.length === 0 || busyMutation}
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
            onClick={() => {
              setMode('foto');
              setEditingFavoriteId(null);
            }}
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
            onClick={() => {
              setMode('texto');
              setEditingFavoriteId(null);
            }}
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
              setPendingItems([]);
              setPendingObservation(null);
            }}
            className={`min-h-[44px] rounded-xl border-2 border-[#111318] text-xs font-bold flex items-center justify-center gap-1 ${
              mode === 'manual' ? 'bg-[#111318] text-white' : 'bg-white text-[#111318]'
            }`}
          >
            <Utensils className="w-3.5 h-3.5" />
            Manual
          </button>
        </div>

        {/* Templates & Quick Favorites Chips with Category Filter & Portion Multiplier */}
        {mealFavorites.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#525866]">
                Favoritos e templates 1-toque
              </p>
              <div className="flex items-center gap-1" role="group" aria-label="Multiplicador de porção">
                {PORTION_OPTIONS.map((mult) => (
                  <button
                    key={mult}
                    type="button"
                    aria-pressed={portionMultiplier === mult}
                    onClick={() => setPortionMultiplier(mult)}
                    className={`px-2 py-0.5 rounded-lg border text-[10px] font-mono-num font-bold cursor-pointer ${
                      portionMultiplier === mult
                        ? 'bg-[#111318] text-white border-[#111318]'
                        : 'bg-white text-[#111318] border-[#111318]/30'
                    }`}
                  >
                    {mult}×
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                aria-pressed={templateFilter === 'todos'}
                onClick={() => setTemplateFilter('todos')}
                className={`px-2 py-1 rounded-full text-[10px] font-bold border cursor-pointer ${
                  templateFilter === 'todos'
                    ? 'bg-[#111318] text-white border-[#111318]'
                    : 'bg-[#F5F6FA] text-[#525866] border-[#111318]/20'
                }`}
              >
                Todos ({mealFavorites.length})
              </button>
              {MEAL_CATEGORIES.map((cat) => {
                const count = mealFavorites.filter((f) => (f.categoria ?? 'outro') === cat).length;
                if (count === 0) return null;
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={templateFilter === cat}
                    onClick={() => setTemplateFilter(cat)}
                    className={`px-2 py-1 rounded-full text-[10px] font-bold border cursor-pointer ${
                      templateFilter === cat
                        ? 'bg-[#111318] text-white border-[#111318]'
                        : 'bg-[#F5F6FA] text-[#525866] border-[#111318]/20'
                    }`}
                  >
                    {MEAL_CATEGORY_LABELS[cat]} ({count})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {filteredFavorites.map((fav) => {
                const scaledKcal = Math.round(fav.calorias_kcal * portionMultiplier);
                return (
                  <div
                    key={fav.id}
                    className="inline-flex items-center rounded-xl border-2 border-[#111318] bg-[#FEF3C7] overflow-hidden"
                  >
                    <button
                      type="button"
                      disabled={busyMutation}
                      onClick={() => void handleQuickAddFavorite(fav)}
                      className="px-2.5 py-1.5 min-h-[38px] text-xs font-bold text-[#78350F] bg-transparent border-0 cursor-pointer flex items-center gap-1"
                    >
                      <Star className="w-3 h-3 fill-current" />
                      {fav.nome_refeicao} ({scaledKcal} calorias)
                    </button>
                    <button
                      type="button"
                      aria-label={`Editar favorito ${fav.nome_refeicao}`}
                      onClick={() => handleStartEditFavorite(fav)}
                      className="px-2 min-h-[38px] border-l border-[#111318]/20 text-[#78350F] bg-transparent cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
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
                );
              })}
            </div>
          </div>
        )}

        {/* Speed 1: Photo Vision (separate Gallery & Camera triggers for Android compatibility) */}
        {mode === 'foto' && (
          <div className="space-y-2.5 pt-1">
            <p className="text-xs text-[#525866]">
              Tire uma foto ou escolha uma da galeria.
              {!hasAiKey && ' Sem uma chave de IA, a foto ficará guardada para estimar mais tarde.'}
            </p>
            <label htmlFor="meal-photo-note" className="text-xs font-bold block">
              Contexto opcional da foto
            </label>
            <input
              id="meal-photo-note"
              type="text"
              value={photoNote}
              onChange={(e) => setPhotoNote(e.target.value)}
              placeholder="Ex: 1 colher de azeite por cima, suco sem açúcar"
              className="bay-input text-sm"
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className="visually-hidden"
              id="meal-photo-input"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoChange}
              className="visually-hidden"
              id="meal-camera-input"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => galleryInputRef.current?.click()}
                className="bay-btn bay-btn-primary text-xs"
              >
                <ImagePlus className="w-4 h-4" />
                {aiLoading ? 'Analisando...' : 'Escolher Foto'}
              </button>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => cameraInputRef.current?.click()}
                className="bay-btn bay-btn-soft text-xs"
              >
                <Camera className="w-4 h-4" />
                Usar Câmera
              </button>
            </div>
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
            {editingFavoriteId && (
              <div className="flex items-center justify-between rounded-xl bg-[#FEF3C7] px-3 py-2 text-xs font-bold text-[#78350F]">
                <span>Editando template salvo</span>
                <button
                  type="button"
                  onClick={resetManualForm}
                  className="inline-flex items-center gap-1 underline bg-transparent border-0 cursor-pointer text-inherit"
                >
                  <X className="w-3.5 h-3.5" /> Cancelar
                </button>
              </div>
            )}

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
                  onChange={handleMacroFieldChange(setProt)}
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
                  onChange={handleMacroFieldChange(setCarb)}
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
                  onChange={handleMacroFieldChange(setGord)}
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

            {pendingObservation && (
              <p className="text-[11px] text-[#525866] bg-[#F5F6FA] rounded-lg px-2.5 py-1.5">
                {pendingObservation}
              </p>
            )}

            {!editingFavoriteId && (
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer min-h-[40px]">
                <input
                  type="checkbox"
                  checked={saveAsFavorite}
                  onChange={(e) => setSaveAsFavorite(e.target.checked)}
                  className="w-5 h-5 accent-[#E63946]"
                />
                Adicionar aos favoritos
              </label>
            )}

            {(saveAsFavorite || editingFavoriteId) && (
              <div className="space-y-1">
                <label htmlFor="meal-template-cat" className="text-xs font-bold block">
                  Categoria do template
                </label>
                <select
                  id="meal-template-cat"
                  value={favoriteCategory}
                  onChange={(e) => setFavoriteCategory(e.target.value as MealCategory)}
                  className="bay-input text-sm"
                >
                  {MEAL_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {MEAL_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="submit"
              disabled={busyMutation}
              className="bay-btn bay-btn-primary w-full text-sm"
            >
              <Check className="w-4 h-4" />
              {editingFavoriteId
                ? `Atualizar template (${effectiveKcal} calorias)`
                : `Salvar refeição (${effectiveKcal} calorias)`}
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
              const isEditingThis = editingMealId === meal.id;
              return (
                <motion.div
                  {...recordMotion}
                  key={meal.id}
                  className="p-3 rounded-xl bg-[#F5F6FA] border-2 border-[#111318] space-y-2"
                >
                  {isEditingThis ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        aria-label="Editar nome da refeição"
                        value={editMealName}
                        onChange={(e) => setEditMealName(e.target.value)}
                        className="bay-input text-xs"
                      />
                      <div className="grid grid-cols-3 gap-1.5">
                        <label className="text-[10px] font-bold">
                          Prot (g)
                          <input
                            type="number"
                            min={0}
                            step="0.5"
                            value={editMealProt}
                            onChange={(e) => {
                              setEditMealProt(e.target.value);
                              setEditMealKcal('');
                            }}
                            className="bay-input text-xs font-mono-num"
                          />
                        </label>
                        <label className="text-[10px] font-bold">
                          Carb (g)
                          <input
                            type="number"
                            min={0}
                            step="0.5"
                            value={editMealCarb}
                            onChange={(e) => {
                              setEditMealCarb(e.target.value);
                              setEditMealKcal('');
                            }}
                            className="bay-input text-xs font-mono-num"
                          />
                        </label>
                        <label className="text-[10px] font-bold">
                          Gord (g)
                          <input
                            type="number"
                            min={0}
                            step="0.5"
                            value={editMealGord}
                            onChange={(e) => {
                              setEditMealGord(e.target.value);
                              setEditMealKcal('');
                            }}
                            className="bay-input text-xs font-mono-num"
                          />
                        </label>
                        <label className="text-[10px] font-bold">
                          Fibras (g)
                          <input
                            type="number"
                            min={0}
                            step="0.5"
                            value={editMealFib}
                            onChange={(e) => setEditMealFib(e.target.value)}
                            className="bay-input text-xs font-mono-num"
                          />
                        </label>
                        <label className="text-[10px] font-bold col-span-2">
                          Calorias (opcional)
                          <input
                            type="number"
                            min={0}
                            value={editMealKcal}
                            placeholder={String(
                              Math.round(
                                (Number(editMealProt) || 0) * 4 +
                                  (Number(editMealCarb) || 0) * 4 +
                                  (Number(editMealGord) || 0) * 9
                              )
                            )}
                            onChange={(e) => setEditMealKcal(e.target.value)}
                            className="bay-input text-xs font-mono-num"
                          />
                        </label>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyMutation}
                          onClick={() => void handleCommitEditMeal(meal.id)}
                          className="bay-btn bay-btn-primary text-xs min-h-[38px] flex-1"
                        >
                          <Check className="w-3.5 h-3.5" /> Salvar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingMealId(null)}
                          className="bay-btn bay-btn-soft text-xs min-h-[38px]"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-bold text-sm truncate">{meal.nome_refeicao}</p>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border border-[#111318] ${badge.bg}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <p className="text-[11px] font-mono-num text-[#525866] mt-1">
                          {meal.calorias_kcal} calorias
                        </p>
                        <details className="text-[11px] text-[#525866] mt-1">
                          <summary className="cursor-pointer">Nutrientes</summary>
                          {meal.confianca_ia && (
                            <p>
                              Confiança da estimativa:{' '}
                              {meal.confianca_ia === 'media' ? 'média' : meal.confianca_ia}
                            </p>
                          )}
                          <p>
                            Proteínas: {meal.proteina_g} gramas · Carboidratos: {meal.carboidrato_g}{' '}
                            gramas
                          </p>
                          <p>
                            Gorduras: {meal.gordura_g} gramas · Fibras: {meal.fibras_g} gramas
                          </p>
                          {meal.observacao_curta && (
                            <p className="mt-1 italic">{meal.observacao_curta}</p>
                          )}
                          {meal.itens && meal.itens.length > 0 && (
                            <ul className="mt-1 list-disc pl-4 space-y-0.5">
                              {meal.itens.map((item, idx) => (
                                <li key={`${meal.id}_item_${idx}`}>
                                  {item.nome} ({item.porcao_estimada}) — {item.calorias_kcal} kcal
                                </li>
                              ))}
                            </ul>
                          )}
                        </details>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label={`Salvar ${meal.nome_refeicao} como template`}
                          disabled={busyMutation}
                          onClick={() => void handleSaveMealAsTemplate(meal)}
                          className="w-9 h-9 rounded-xl border-2 border-[#111318] bg-[#FEF3C7] text-[#78350F] flex items-center justify-center"
                        >
                          <Star className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Editar refeição ${meal.nome_refeicao}`}
                          disabled={busyMutation}
                          onClick={() => handleStartEditMeal(meal)}
                          className="w-9 h-9 rounded-xl border-2 border-[#111318] bg-white text-[#111318] flex items-center justify-center"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Excluir refeição ${meal.nome_refeicao}`}
                          disabled={busyMutation}
                          onClick={() => void handleDeleteMeal(meal)}
                          className="w-9 h-9 rounded-xl border-2 border-[#111318] bg-white text-[#E63946] flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </RecordList>
        )}
      </section>
    </div>
  );
};
