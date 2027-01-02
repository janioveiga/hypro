import { schedule } from '@/core/engine/reviewSchedule';
import { restingEnergy } from './restingEnergy';
import { createDemoPlanoAtivoV1_1 } from '@/core/catalog/demoPlan';
import { getCatalogExercise } from '@/core/catalog/exerciseCatalog';
import { DAYS_OF_WEEK, type PlanoAtivo, type PrescribedExercise } from '@/core/types/protocol';
import type { UserProfile } from '@/core/types/logs';
import { resolveExerciseWeeklyDelta, validatePlanoAtivo } from './schemaValidator';

export function createManualExercise(id: string, order: number): PrescribedExercise {
  const item = getCatalogExercise(id);
  if (!item) throw new Error('Escolha um exercício do catálogo.');
  return {
    exercicio_id: item.exercicio_id,
    ordem: order,
    nome: item.nome,
    grupo_primario: item.grupo_primario,
    grupos_sinergistas: [...item.grupos_sinergistas],
    padrao_movimento: item.padrao_movimento,
    carga_axial: item.carga_axial,
    equipamento: item.equipamento,
    possui_modelo_3d: item.possui_modelo_3d,
    series_aquecimento_sugeridas: [{ pct_carga_trabalho: 60, reps: '8', descanso_seg: 60 }],
    series_validas_base: 3,
    reps_alvo_min: 8,
    reps_alvo_max: 12,
    rir_alvo_min: 1,
    rir_alvo_max: 2,
    descanso_alvo_seg: 120,
    descanso_min_seg: 90,
    descanso_max_seg: 150,
    tipo_serie_padrao: 'trabalho',
    permite_serie_calibracao: item.permite_serie_calibracao,
    notas_tecnicas_biomecanica: item.cues_padrao,
  };
}

export function createManualPlanDraft(
  profile: UserProfile,
  existing: PlanoAtivo | null,
  today: string
): PlanoAtivo {
  const draft = existing ? structuredClone(existing) : createDemoPlanoAtivoV1_1(today);
  const cycle = draft.mesociclo_ativo;
  const daily = cycle.metas_diarias_e_por_serie;
  draft.perfil_resumo = {
    objetivo_principal: profile.objetivo_principal,
    meta_objetivo: profile.meta_objetivo,
    nivel_experiencia: profile.nivel_experiencia,
    disponibilidade_dias_semana: profile.disponibilidade_dias_semana_lista.length,
    disponibilidade_dias_semana_lista: profile.disponibilidade_dias_semana_lista,
    duracao_sessao_min: profile.duracao_sessao_min,
    duracao_por_dia_min: profile.duracao_por_dia_min,
    janela_horario_preferencial: profile.janela_horario_preferencial,
    peso_referencia_kg: profile.peso_inicial_kg,
    gordura_corporal_estimada_pct: profile.gordura_corporal_estimada_pct,
    altura_cm: profile.altura_cm,
    sexo: profile.sexo,
    restricoes_movimento: profile.restricoes_movimento,
    equipamentos: profile.equipamentos,
  };
  draft.estado_controle.data_inicio_creatina = profile.data_inicio_creatina;
  if (!profile.usa_creatina) daily.suplementacao_diaria = [];
  else if(!daily.suplementacao_diaria.length)daily.suplementacao_diaria=[{nome:'Creatina Monohidratada',dose:'Conforme uso informado',frequencia:'Diária',observacao:'Registro de uso informado no perfil.'}];
  if (!existing) {
    Object.assign(draft, schedule(profile.intervalo_revisao_dias, today));
    cycle.id = 'mesociclo_manual';
    cycle.nome = 'Treino manual';
    draft.macrociclo_anual.fases = [];
    cycle.parametros_fixos_ciclo.divisao_treino = 'Divisão manual';
    daily.cardio_prescricao.dias_sugeridos = null;
    daily.cardio_prescricao.frequencia_semanal = 0;
    daily.cardio_prescricao.duracao_sessao_min = 0;
    daily.cardio_prescricao.relacao_treino = 'Escolha um horário compatível com sua rotina.';
    daily.cardio_prescricao.intensidade = 'Leve';
    daily.nutricao_diaria = {
      calorias_kcal: 2000,
      proteina_g: 100,
      carboidrato_g: 250,
      gordura_g: 67,
      fibras_g: 28,
      diferenciar_dia_treino_descanso: false,
    };
    daily.hidratacao_meta_ml = profile.peso_inicial_kg && profile.peso_inicial_kg>=34 ? Math.round(profile.peso_inicial_kg*30/100)*100 : 2000;

    draft.historico_ajustes = [
      {
        versao: 1,
        data: today,
        tipo_evento: 'planejamento_inicial',
        resumo_alteracoes: ['Plano inicial montado manualmente.'],
        justificativa_evidencia: 'Divisão semanal e metas escolhidas no editor.',
      },
    ];
    daily.sessoes_treino = [];
    cycle.metas_semanais_dinamicas.forEach((week) => {
      week.ajustes_series_por_exercicio = {};
      week.foco_semana = 'Seguir a divisão e registrar o treino.';
      week.rir_alvo_compostos = '1–2';
      week.rir_alvo_isoladores = '1–2';
      week.incluir_calibracao_rir = false;
      week.peso_corporal_meta_kg = null;
      week.peso_corporal_faixa_min_kg = null;
      week.peso_corporal_faixa_max_kg = null;
      delete week.observacao_peso;
    });
  }
  daily.sessoes_treino = daily.sessoes_treino
    .filter((session) => profile.disponibilidade_dias_semana_lista.includes(session.dia_semana))
    .map((session) => ({
      ...session,
      duracao_alvo_min: Math.min(
        session.duracao_alvo_min,
        profile.duracao_por_dia_min?.[session.dia_semana] ?? profile.duracao_sessao_min.max
      ),
    }));
  return draft;
}

export function getManualRestRange(exercise: PrescribedExercise) {
  return {
    min: exercise.descanso_min_seg ?? exercise.descanso_alvo_seg,
    max: exercise.descanso_max_seg ?? exercise.descanso_alvo_seg,
  };
}

export function finalizeManualPlan(draft: PlanoAtivo): PlanoAtivo {
  const plan = structuredClone(draft);
  const {
    parametros_fixos_ciclo: fixed,
    metas_diarias_e_por_serie: daily,
    metas_semanais_dinamicas: weeks,
  } = plan.mesociclo_ativo;
  if (daily.sono_horas_meta.min <= 0 || daily.sono_horas_meta.ideal < daily.sono_horas_meta.min) {
    throw new Error('Informe uma meta de sono ideal igual ou maior que o mínimo.');
  }
  const sessions = daily.sessoes_treino.filter((session) => session.exercicios.length > 0);
  daily.sessoes_treino = sessions;
  const previousCardioDays = fixed.dias_semana_mapa
    .filter((slot) => slot.tipo_dia === 'descanso_cardio')
    .map((slot) => slot.dia_semana);
  const cardioDays = daily.cardio_prescricao.dias_sugeridos ?? previousCardioDays;
  fixed.dias_semana_mapa = DAYS_OF_WEEK.map((day) => {
    const session = sessions.find((item) => item.dia_semana === day);
    const cardio = cardioDays.includes(day) && daily.cardio_prescricao.frequencia_semanal > 0;
    return {
      dia_semana: day,
      sessao_id: session?.sessao_id ?? null,
      tipo_dia: session ? 'treino' : cardio ? 'descanso_cardio' : 'descanso_total',
    };
  });
  const emptyTotals = (): Record<string, number> =>
    Object.fromEntries(fixed.grupos_musculares_canonicos.map((group) => [group, 0]));
  const base = emptyTotals();
  const effective = emptyTotals();
  for (const session of sessions) {
    session.exercicios.forEach((exercise, index) => {
      exercise.ordem = index + 1;
      const rows = exercise.series_personalizadas;
      if (rows?.length) {
        exercise.series_validas_base = rows.length;
        exercise.reps_alvo_min = Math.min(...rows.map(row => row.reps_alvo));
        exercise.reps_alvo_max = Math.max(...rows.map(row => row.reps_alvo));
        exercise.rir_alvo_min = Math.min(...rows.map(row => row.rir_alvo));
        exercise.rir_alvo_max = Math.max(...rows.map(row => row.rir_alvo));
        exercise.descanso_min_seg = Math.min(...rows.map(row => row.descanso_seg));
        exercise.descanso_max_seg = Math.max(...rows.map(row => row.descanso_seg));
      }
      const { min, max } = getManualRestRange(exercise);
      if (!Number.isInteger(min) || !Number.isInteger(max) || min < 30 || max < min) {
        throw new Error(`Informe um descanso válido para ${exercise.nome}. Use pelo menos 30 segundos e mantenha o máximo igual ou acima do mínimo.`);
      }
      if (exercise.descanso_min_seg !== undefined || exercise.descanso_max_seg !== undefined) {
        exercise.descanso_min_seg = min;
        exercise.descanso_max_seg = max;
        exercise.descanso_alvo_seg = Math.round((min + max) / 2);
      }
      base[exercise.grupo_primario] += exercise.series_validas_base;
      effective[exercise.grupo_primario] += exercise.series_validas_base;
      for (const group of exercise.grupos_sinergistas)
        effective[group] += exercise.series_validas_base * 0.5;
    });
  }
  fixed.volume_semanal_base_por_grupo = base;
  fixed.volume_efetivo_estimado_base_por_grupo = effective;
  for (const week of weeks) {
    const totals = emptyTotals();
    const adjustments: Record<string, number> = {};
    for (const session of sessions) {
      for (const exercise of session.exercicios) {
        const delta = Math.max(
          -exercise.series_validas_base,
          resolveExerciseWeeklyDelta(
            week.ajustes_series_por_exercicio,
            session.sessao_id,
            exercise.exercicio_id
          )
        );
        if (delta) adjustments[`${session.sessao_id}:${exercise.exercicio_id}`] = delta;
        totals[exercise.grupo_primario] += exercise.series_validas_base + delta;
      }
    }
    week.ajustes_series_por_exercicio = adjustments;
    week.volume_semanal_por_grupo = totals;
    week.volume_semanal_total_series_validas = Object.values(totals).reduce(
      (sum, total) => sum + total,
      0
    );
  }
  const result = validatePlanoAtivo(plan);
  if (!result.valid) throw new Error(result.errors.join('\n'));
  return plan;
}

export const ACTIVITY_LEVELS = [
  { label: 'Pouco ativo', factor: 1.2 },
  { label: 'Levemente ativo', factor: 1.375 },
  { label: 'Moderadamente ativo', factor: 1.55 },
  { label: 'Muito ativo', factor: 1.725 },
] as const;

export function estimateManualTargets(
  profile: UserProfile,
  activity: (typeof ACTIVITY_LEVELS)[number]
) {
  if (
    !Number.isFinite(profile.idade) ||
    profile.idade < 18 ||
    (profile.sexo !== 'masculino' && profile.sexo !== 'feminino')
  ) {
    return null;
  }
  const weight = profile.peso_inicial_kg;
  const resting = restingEnergy(profile, weight);
  if (resting === null || weight === null) return null;
  const calories = Math.round(resting * activity.factor);
  const protein = Math.round(weight * 1.6);
  const fat = Math.round((calories * 0.25) / 9);
  const carbs = Math.round((calories - protein * 4 - fat * 9) / 4);
  const water = Math.round((weight * 30) / 100) * 100;
  const fiber = Math.round((calories * 14) / 1000);
  if (calories < 1000 || protein < 40 || fat < 20 || carbs < 0 || water < 1000 || fiber < 10)
    return null;
  return {
    resting: Math.round(resting),
    calories,
    water,
    nutrition: {
      calorias_kcal: calories,
      proteina_g: protein,
      gordura_g: fat,
      carboidrato_g: carbs,
      fibras_g: fiber,
    },
  };
}
