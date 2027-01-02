import React, { useMemo, useState } from 'react';
import { CalendarClock, Check, Pencil, Plus, Trash2, UtensilsCrossed, X } from 'lucide-react';
import type {
  DailyNutritionTarget,
  MealPlanSlot,
  MealSlotCategory,
  RestDayNutritionTarget,
} from '@/core/types/protocol';
import { genId } from '@/core/utils/timeAndId';

export const MEAL_CATEGORY_LABELS: Record<MealSlotCategory, string> = {
  cafe: 'Café',
  almoco: 'Almoço',
  lanche: 'Lanche',
  jantar: 'Jantar',
  ceia: 'Ceia',
  outro: 'Outro',
};

export const MEAL_CATEGORIES: MealSlotCategory[] = [
  'cafe',
  'almoco',
  'lanche',
  'jantar',
  'ceia',
  'outro',
];

const DAY_SCOPE_LABELS: Record<'todos' | 'treino' | 'descanso', string> = {
  todos: 'Todos os dias',
  treino: 'Dias de treino',
  descanso: 'Dias de descanso',
};

interface MealPlanSectionProps {
  baseNutrition: DailyNutritionTarget;
  daySlots: MealPlanSlot[];
  nutritionDayType: 'treino' | 'descanso' | 'padrao';
  portionMultiplier: number;
  disabled: boolean;
  onLogSlot: (slot: MealPlanSlot, multiplier: number) => Promise<void>;
  onSaveNutrition: (patch: Partial<DailyNutritionTarget>) => Promise<void>;
}

function defaultRestTarget(base: DailyNutritionTarget): RestDayNutritionTarget {
  const restCarb = Math.max(0, Math.round(base.carboidrato_g * 0.8));
  const restKcal = Math.max(
    1000,
    Math.round(base.proteina_g * 4 + restCarb * 4 + base.gordura_g * 9)
  );
  return {
    calorias_kcal: restKcal,
    proteina_g: base.proteina_g,
    carboidrato_g: restCarb,
    gordura_g: base.gordura_g,
    fibras_g: base.fibras_g,
  };
}

export const MealPlanSection: React.FC<MealPlanSectionProps> = ({
  baseNutrition,
  daySlots,
  nutritionDayType,
  portionMultiplier,
  disabled,
  onLogSlot,
  onSaveNutrition,
}) => {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const [differentiate, setDifferentiate] = useState(
    Boolean(baseNutrition.diferenciar_dia_treino_descanso)
  );
  const [restTarget, setRestTarget] = useState<RestDayNutritionTarget>(
    baseNutrition.metas_dia_descanso ?? defaultRestTarget(baseNutrition)
  );
  const [slotsDraft, setSlotsDraft] = useState<MealPlanSlot[]>(
    () => structuredClone(baseNutrition.plano_refeicoes ?? [])
  );

  // Add/Edit slot form state
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [slotName, setSlotName] = useState('');
  const [slotCat, setSlotCat] = useState<MealSlotCategory>('cafe');
  const [slotTime, setSlotTime] = useState('');
  const [slotScope, setSlotScope] = useState<'todos' | 'treino' | 'descanso'>('todos');
  const [slotProt, setSlotProt] = useState('35');
  const [slotCarb, setSlotCarb] = useState('60');
  const [slotGord, setSlotGord] = useState('15');
  const [slotFib, setSlotFib] = useState('6');
  const [slotFoods, setSlotFoods] = useState('');

  const openEditor = () => {
    setDifferentiate(Boolean(baseNutrition.diferenciar_dia_treino_descanso));
    setRestTarget(baseNutrition.metas_dia_descanso ?? defaultRestTarget(baseNutrition));
    setSlotsDraft(structuredClone(baseNutrition.plano_refeicoes ?? []));
    setEditingSlotId(null);
    setSlotName('');
    setSlotTime('');
    setSlotFoods('');
    setLocalError(null);
    setEditing(true);
  };

  const startEditSlot = (slot: MealPlanSlot) => {
    setEditingSlotId(slot.id);
    setSlotName(slot.nome);
    setSlotCat(slot.categoria);
    setSlotTime(slot.horario_sugerido ?? '');
    setSlotScope(slot.dias_aplicaveis ?? 'todos');
    setSlotProt(String(slot.proteina_g));
    setSlotCarb(String(slot.carboidrato_g));
    setSlotGord(String(slot.gordura_g));
    setSlotFib(String(slot.fibras_g));
    setSlotFoods(slot.alimentos_sugeridos ?? '');
  };

  const handleUpsertSlot = () => {
    const cleanName = slotName.trim();
    if (!cleanName) {
      setLocalError('Informe um nome para a refeição planejada.');
      return;
    }
    const p = Math.max(0, Number(slotProt) || 0);
    const c = Math.max(0, Number(slotCarb) || 0);
    const g = Math.max(0, Number(slotGord) || 0);
    const f = Math.max(0, Number(slotFib) || 0);
    const kcal = Math.round(p * 4 + c * 4 + g * 9);

    const nextSlot: MealPlanSlot = {
      id: editingSlotId ?? genId('slot'),
      nome: cleanName,
      categoria: slotCat,
      horario_sugerido: slotTime.trim() || null,
      proteina_g: p,
      carboidrato_g: c,
      gordura_g: g,
      fibras_g: f,
      calorias_kcal: kcal,
      alimentos_sugeridos: slotFoods.trim() || null,
      dias_aplicaveis: slotScope,
    };

    setSlotsDraft((prev) =>
      editingSlotId
        ? prev.map((s) => (s.id === editingSlotId ? nextSlot : s))
        : [...prev, nextSlot]
    );
    setEditingSlotId(null);
    setSlotName('');
    setSlotTime('');
    setSlotFoods('');
    setLocalError(null);
  };

  const handleSavePlan = async () => {
    if (saving) return;
    setSaving(true);
    setLocalError(null);
    try {
      await onSaveNutrition({
        diferenciar_dia_treino_descanso: differentiate,
        metas_dia_descanso: differentiate
          ? {
              calorias_kcal: Math.max(1000, Math.round(restTarget.calorias_kcal)),
              proteina_g: Math.max(40, Math.round(restTarget.proteina_g)),
              carboidrato_g: Math.max(0, Math.round(restTarget.carboidrato_g)),
              gordura_g: Math.max(20, Math.round(restTarget.gordura_g)),
              fibras_g: Math.max(10, Math.round(restTarget.fibras_g)),
            }
          : null,
        plano_refeicoes: slotsDraft,
      });
      setEditing(false);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Não foi possível salvar o plano alimentar.');
    } finally {
      setSaving(false);
    }
  };

  const draftSummary = useMemo(() => {
    return slotsDraft.reduce(
      (acc, s) => ({
        kcal: acc.kcal + s.calorias_kcal,
        prot: acc.prot + s.proteina_g,
      }),
      { kcal: 0, prot: 0 }
    );
  }, [slotsDraft]);

  return (
    <section className="bay-card p-4 space-y-3" aria-label="Plano alimentar">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <UtensilsCrossed className="w-4 h-4 text-[#E63946] shrink-0" />
          <div className="min-w-0">
            <h3 className="font-display font-bold text-base">Plano alimentar</h3>
            {nutritionDayType !== 'padrao' && (
              <p className="text-[11px] font-semibold text-[#525866]">
                {nutritionDayType === 'treino'
                  ? 'Metas de dia de treino ativas'
                  : 'Metas de dia de descanso ativas'}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => (editing ? setEditing(false) : openEditor())}
          className="bay-btn bay-btn-soft text-[11px] px-2.5 min-h-[38px] shrink-0"
        >
          {editing ? (
            <>
              <X className="w-3.5 h-3.5" /> Fechar
            </>
          ) : (
            <>
              <Pencil className="w-3.5 h-3.5" /> Editar plano
            </>
          )}
        </button>
      </div>

      {!editing && daySlots.length === 0 && (
        <p className="text-xs text-[#525866]">
          Organize suas refeições planejadas (café, almoço, lanche, jantar) ou diferencie metas entre
          dias de treino e descanso em <strong>Editar plano</strong>.
        </p>
      )}

      {!editing && daySlots.length > 0 && (
        <div className="space-y-2">
          {daySlots.map((slot) => {
            const scaledKcal = Math.round(slot.calorias_kcal * portionMultiplier);
            const scaledProt = Math.round(slot.proteina_g * portionMultiplier * 10) / 10;
            const scaledCarb = Math.round(slot.carboidrato_g * portionMultiplier * 10) / 10;
            const scaledGord = Math.round(slot.gordura_g * portionMultiplier * 10) / 10;
            return (
              <div
                key={slot.id}
                className="p-3 rounded-xl bg-[#F5F6FA] border-2 border-[#111318] flex items-start justify-between gap-2"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border border-[#111318] bg-white text-[#111318]">
                      {MEAL_CATEGORY_LABELS[slot.categoria]}
                    </span>
                    <p className="font-bold text-sm truncate">{slot.nome}</p>
                    {slot.horario_sugerido && (
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-mono-num text-[#525866]">
                        <CalendarClock className="w-3 h-3" />
                        {slot.horario_sugerido}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-mono-num text-[#525866]">
                    {scaledKcal} kcal · P {scaledProt}g · C {scaledCarb}g · G {scaledGord}g
                  </p>
                  {slot.alimentos_sugeridos && (
                    <p className="text-[11px] text-[#525866]">{slot.alimentos_sugeridos}</p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => void onLogSlot(slot, portionMultiplier)}
                  className="bay-btn bay-btn-primary text-[11px] px-2.5 min-h-[38px] shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {portionMultiplier === 1 ? 'Registrar' : `Registrar ${portionMultiplier}×`}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {editing && (
        <div className="space-y-3 pt-1 border-t border-[#111318]/15">
          {localError && (
            <div role="alert" className="bay-card-sm bg-[#FFE4E6] text-[#9F1239] p-2.5 text-xs font-bold">
              {localError}
            </div>
          )}

          {/* Training vs Rest Differentiation */}
          <div className="space-y-2 rounded-xl bg-[#F5F6FA] p-3 border border-[#111318]/20">
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                checked={differentiate}
                onChange={(e) => setDifferentiate(e.target.checked)}
                className="w-4 h-4 accent-[#E63946]"
              />
              Diferenciar metas de dia de treino e dia de descanso
            </label>
            {differentiate && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="text-[11px] font-bold space-y-1">
                  <span>Calorias (descanso)</span>
                  <input
                    type="number"
                    min={1000}
                    value={restTarget.calorias_kcal}
                    onChange={(e) =>
                      setRestTarget((t) => ({ ...t, calorias_kcal: Number(e.target.value) || 0 }))
                    }
                    className="bay-input text-xs font-mono-num"
                  />
                </label>
                <label className="text-[11px] font-bold space-y-1">
                  <span>Proteína g (descanso)</span>
                  <input
                    type="number"
                    min={40}
                    value={restTarget.proteina_g}
                    onChange={(e) =>
                      setRestTarget((t) => ({ ...t, proteina_g: Number(e.target.value) || 0 }))
                    }
                    className="bay-input text-xs font-mono-num"
                  />
                </label>
                <label className="text-[11px] font-bold space-y-1">
                  <span>Carbo g (descanso)</span>
                  <input
                    type="number"
                    min={0}
                    value={restTarget.carboidrato_g}
                    onChange={(e) =>
                      setRestTarget((t) => ({ ...t, carboidrato_g: Number(e.target.value) || 0 }))
                    }
                    className="bay-input text-xs font-mono-num"
                  />
                </label>
                <label className="text-[11px] font-bold space-y-1">
                  <span>Gordura g (descanso)</span>
                  <input
                    type="number"
                    min={20}
                    value={restTarget.gordura_g}
                    onChange={(e) =>
                      setRestTarget((t) => ({ ...t, gordura_g: Number(e.target.value) || 0 }))
                    }
                    className="bay-input text-xs font-mono-num"
                  />
                </label>
                <label className="text-[11px] font-bold space-y-1">
                  <span>Fibras g (descanso)</span>
                  <input
                    type="number"
                    min={10}
                    value={restTarget.fibras_g}
                    onChange={(e) =>
                      setRestTarget((t) => ({ ...t, fibras_g: Number(e.target.value) || 0 }))
                    }
                    className="bay-input text-xs font-mono-num"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Slots List */}
          {slotsDraft.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-[#525866]">
                Refeições planejadas ({slotsDraft.length} · soma {Math.round(draftSummary.kcal)} kcal /{' '}
                {Math.round(draftSummary.prot)}g prot)
              </p>
              {slotsDraft.map((slot) => (
                <div
                  key={slot.id}
                  className="p-2.5 rounded-xl bg-white border border-[#111318]/25 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 text-xs">
                    <p className="font-bold truncate">
                      {MEAL_CATEGORY_LABELS[slot.categoria]} · {slot.nome}
                    </p>
                    <p className="text-[11px] font-mono-num text-[#525866]">
                      {slot.calorias_kcal} kcal · P {slot.proteina_g}g · C {slot.carboidrato_g}g · G{' '}
                      {slot.gordura_g}g · {DAY_SCOPE_LABELS[slot.dias_aplicaveis ?? 'todos']}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Editar refeição planejada ${slot.nome}`}
                      onClick={() => startEditSlot(slot)}
                      className="w-9 h-9 rounded-lg border border-[#111318]/25 bg-[#F5F6FA] flex items-center justify-center"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remover refeição planejada ${slot.nome}`}
                      onClick={() => setSlotsDraft((prev) => prev.filter((s) => s.id !== slot.id))}
                      className="w-9 h-9 rounded-lg border border-[#111318]/25 bg-white text-[#E63946] flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add / Edit Slot Mini Form */}
          <div className="rounded-xl bg-[#F5F6FA] p-3 border border-[#111318]/20 space-y-2">
            <p className="text-xs font-bold">
              {editingSlotId ? 'Editar refeição planejada' : 'Adicionar refeição ao plano'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] font-bold space-y-1 col-span-2">
                <span>Nome</span>
                <input
                  type="text"
                  value={slotName}
                  onChange={(e) => setSlotName(e.target.value)}
                  placeholder="Ex: Café da manhã proteico"
                  className="bay-input text-xs"
                />
              </label>
              <label className="text-[11px] font-bold space-y-1">
                <span>Categoria</span>
                <select
                  value={slotCat}
                  onChange={(e) => setSlotCat(e.target.value as MealSlotCategory)}
                  className="bay-input text-xs"
                >
                  {MEAL_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {MEAL_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-[11px] font-bold space-y-1">
                <span>Aplicar em</span>
                <select
                  value={slotScope}
                  onChange={(e) =>
                    setSlotScope(e.target.value as 'todos' | 'treino' | 'descanso')
                  }
                  className="bay-input text-xs"
                >
                  <option value="todos">Todos os dias</option>
                  <option value="treino">Dias de treino</option>
                  <option value="descanso">Dias de descanso</option>
                </select>
              </label>
              <label className="text-[11px] font-bold space-y-1">
                <span>Horário (opcional)</span>
                <input
                  type="text"
                  value={slotTime}
                  onChange={(e) => setSlotTime(e.target.value)}
                  placeholder="07:30"
                  className="bay-input text-xs font-mono-num"
                />
              </label>
              <label className="text-[11px] font-bold space-y-1">
                <span>Proteína (g)</span>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={slotProt}
                  onChange={(e) => setSlotProt(e.target.value)}
                  className="bay-input text-xs font-mono-num"
                />
              </label>
              <label className="text-[11px] font-bold space-y-1">
                <span>Carboidratos (g)</span>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={slotCarb}
                  onChange={(e) => setSlotCarb(e.target.value)}
                  className="bay-input text-xs font-mono-num"
                />
              </label>
              <label className="text-[11px] font-bold space-y-1">
                <span>Gorduras (g)</span>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={slotGord}
                  onChange={(e) => setSlotGord(e.target.value)}
                  className="bay-input text-xs font-mono-num"
                />
              </label>
              <label className="text-[11px] font-bold space-y-1">
                <span>Fibras (g)</span>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={slotFib}
                  onChange={(e) => setSlotFib(e.target.value)}
                  className="bay-input text-xs font-mono-num"
                />
              </label>
              <label className="text-[11px] font-bold space-y-1 col-span-2">
                <span>Alimentos sugeridos (opcional)</span>
                <input
                  type="text"
                  value={slotFoods}
                  onChange={(e) => setSlotFoods(e.target.value)}
                  placeholder="Ex: 3 ovos, 60g aveia, 1 banana"
                  className="bay-input text-xs"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={handleUpsertSlot}
              className="bay-btn bay-btn-soft w-full text-xs min-h-[38px]"
            >
              <Plus className="w-3.5 h-3.5" />
              {editingSlotId ? 'Atualizar item na lista' : 'Incluir no plano alimentar'}
            </button>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSavePlan()}
            className="bay-btn bay-btn-primary w-full text-sm"
          >
            <Check className="w-4 h-4" />
            {saving ? 'Salvando plano…' : 'Salvar plano alimentar'}
          </button>
        </div>
      )}
    </section>
  );
};
