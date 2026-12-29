import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_LEVELS,
  createManualExercise,
  createManualPlanDraft,
  estimateManualTargets,
  finalizeManualPlan,
  getManualRestRange,
} from '@/core/engine/manualPlan';
import { validatePlanoAtivo } from '@/core/engine/schemaValidator';
import type { UserProfile } from '@/core/types/logs';

const profile: UserProfile = {
  id: 'default',
  nome: 'Atleta',
  idade: 30,
  sexo: 'outro',
  altura_cm: null,
  peso_inicial_kg: null,
  gordura_corporal_estimada_pct: null,
  objetivo_principal: 'Hipertrofia',
  meta_objetivo: null,
  nivel_experiencia: 'iniciante',
  disponibilidade_dias_semana_lista: ['quarta'],
  duracao_sessao_min: { min: 30, max: 45 },
  duracao_por_dia_min: { quarta: 45 },
  janela_horario_preferencial: null,
  equipamentos: 'Academia',
  restricoes_movimento: [],
  preferencias_rotina: '',
  intervalo_revisao_dias: 20,
  data_inicio_creatina: null,
  usa_creatina: false,
  modelo_agente_protocolo: 'gemini-4-neon',
  modelo_assistente_rapido: 'gemini-helium',
  created_at: '2027-01-06T10:00:00Z',
  updated_at: '2027-01-06T10:00:00Z',
};

describe('manual plan', () => {
  it('builds a valid plan with exact volumes for a user-defined training day', () => {
    const draft = createManualPlanDraft(profile, null, '2027-01-06');
    draft.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino.push({
      sessao_id: 'quarta',
      nome: 'Treino A',
      dia_semana: 'quarta',
      duracao_alvo_min: 45,
      exercicios: [createManualExercise('flexao_solo', 1)],
    });
    const plan = finalizeManualPlan(draft);
    expect(validatePlanoAtivo(plan).valid).toBe(true);
    expect(plan.mesociclo_ativo.parametros_fixos_ciclo.volume_semanal_base_por_grupo.peito).toBe(3);
    expect(
      plan.mesociclo_ativo.metas_semanais_dinamicas.every(
        (week) => week.volume_semanal_total_series_validas === 3
      )
    ).toBe(true);
  });

  it('edits and validates an existing plan without mutating its recorded history', () => {
    const original = finalizeManualPlan(createManualPlanDraft(profile, null, '2027-01-06'));
    const draft = createManualPlanDraft(profile, original, '2027-02-02');
    draft.mesociclo_ativo.metas_diarias_e_por_serie.hidratacao_meta_ml = 2400;
    const edited = finalizeManualPlan(draft);
    expect(edited.historico_ajustes).toEqual(original.historico_ajustes);
    expect(edited.mesociclo_ativo.metas_diarias_e_por_serie.hidratacao_meta_ml).toBe(2400);
    expect(original.mesociclo_ativo.metas_diarias_e_por_serie.hidratacao_meta_ml).toBe(2000);
  });
});

it('estimates adult maintenance and macro targets and requires sufficient profile data', () => {
  const adult = { ...profile, sexo: 'masculino' as const, altura_cm: 175, peso_inicial_kg: 70 };
  const activity = ACTIVITY_LEVELS[2];
  expect(estimateManualTargets(adult, activity)).toEqual({
    resting: 1649,
    calories: 2556,
    water: 2100,
    nutrition: {
      calorias_kcal: 2556,
      proteina_g: 112,
      gordura_g: 71,
      carboidrato_g: 367,
      fibras_g: 36,
    },
  });
  expect(estimateManualTargets({ ...adult, idade: 17 }, activity)).toBeNull();
  expect(estimateManualTargets({ ...adult, peso_inicial_kg: null }, activity)).toBeNull();
  expect(estimateManualTargets({ ...adult, sexo: 'outro' }, activity)).toBeNull();
});

it('estimates the published example for a moderately active woman', () => {
  const adult = { ...profile, idade: 25, sexo: 'feminino' as const, altura_cm: 165, peso_inicial_kg: 60 };
  expect(estimateManualTargets(adult, ACTIVITY_LEVELS[2])).toEqual({
    resting: 1345, calories: 2085, water: 1800,
    nutrition: { calorias_kcal: 2085, proteina_g: 96, gordura_g: 58, carboidrato_g: 295, fibras_g: 29 },
  });
});

it('preserves the rest range alongside a compatible scalar rest target', () => {
  const draft = createManualPlanDraft(profile, null, '2027-01-06');
  const exercise = createManualExercise('flexao_solo', 1);
  exercise.descanso_min_seg = 60;
  exercise.descanso_max_seg = 120;
  draft.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino.push({
    sessao_id: 'quarta', nome: 'Treino A', dia_semana: 'quarta', duracao_alvo_min: 45, exercicios: [exercise],
  });
  const plan = finalizeManualPlan(draft);
  const saved = plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[0].exercicios[0];
  expect(getManualRestRange(saved)).toEqual({ min: 60, max: 120 });
  expect(saved.descanso_alvo_seg).toBe(90);
  expect(saved.series_aquecimento_sugeridas[0].pct_carga_trabalho * 20 / 100).toBe(12);
  exercise.descanso_min_seg = 121;
  expect(() => finalizeManualPlan(draft)).toThrow('descanso válido');
});

it('validates individual targets without counting warmups or duplicating specialized sets', () => {
  const draft = createManualPlanDraft(profile, null, '2027-01-06');
  const exercise = createManualExercise('flexao_solo', 1);
  exercise.series_personalizadas = [
    {tipo_serie:'trabalho', reps_alvo:8,rir_alvo:2,carga_alvo_kg:20,descanso_seg:120},
    {tipo_serie:'drop_set', reps_alvo:10,rir_alvo:1,carga_alvo_kg:15,descanso_seg:75},
    {tipo_serie:'ate_falha', reps_alvo:12,rir_alvo:0,carga_alvo_kg:null,descanso_seg:90},
  ];
  draft.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino.push({
    sessao_id:'quarta', nome:'Treino A',dia_semana:'quarta',duracao_alvo_min:45, exercicios:[exercise],
  });
  const plan = finalizeManualPlan(draft);
  expect(plan.mesociclo_ativo.parametros_fixos_ciclo.volume_semanal_base_por_grupo.peito).toBe(3);
  const items = plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[0].exercicios[0].series_personalizadas!;
  expect(items).toEqual(exercise.series_personalizadas);
  for(const bad of [{carga_alvo_kg:-1},{reps_alvo:0},{rir_alvo:2},{tipo_serie:'x'},{descanso_seg:0}]){
    const clone = structuredClone(plan);
    Object.assign(clone.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[0].exercicios[0].series_personalizadas![2], bad);
    expect(validatePlanoAtivo(clone).valid).toBe(false);
  }
  items.pop();
  expect(validatePlanoAtivo(plan).valid).toBe(false);
});
