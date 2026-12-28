import { describe, it, expect } from 'vitest';
import { validatePlanoAtivo, upgradeV1ToV1_1 } from '@/core/engine/schemaValidator';
import { createValidSamplePlan } from '../fixtures/samplePlan';

describe('schemaValidator — v1.1.0 validation, mathematical invariants & v1.0.0 upgrade', () => {
  it('validates a strictly conforming v1.1.0 PlanoAtivo with composite and bare weekly deltas', () => {
    const plan = createValidSamplePlan();
    const res = validatePlanoAtivo(plan);
    expect(res.errors).toEqual([]);
    expect(res.valid).toBe(true);
    expect(res.plan?.schema_version).toBe('1.1.0');
  });

  it('gracefully upgrades a legacy v1.0.0 plano_ativo.json to valid v1.1.0', () => {
    const sample = createValidSamplePlan();
    const { disponibilidade_dias_semana_lista, duracao_por_dia_min, ...profile } = sample.perfil_resumo;
    const { hidratacao_meta_ml, nutricao_diaria, ...daily } = sample.mesociclo_ativo.metas_diarias_e_por_serie;
    const { fibras_g, ...nutrition } = nutricao_diaria;
    const { intervalo_revisao_dias, ...legacy } = sample;
    const v1Raw = {
      ...legacy,
      schema_version: '1.0.0',
      perfil_resumo: { ...profile, peso_referencia_kg: 58, ciclo_menstrual_rastreavel: false },
      mesociclo_ativo: {
        ...sample.mesociclo_ativo,
        metas_diarias_e_por_serie: {
          ...daily,
          nutricao_diaria: { ...nutrition, calorias_kcal: 2800 },
          suplementacao_diaria: [{ nome: 'Whey' }, ...daily.suplementacao_diaria],
        },
      },
    };
    daily.sessoes_treino[0].exercicios[1].exercicio_id = 'push_remada';
    const upgraded = upgradeV1ToV1_1(v1Raw);

    expect(upgraded.schema_version).toBe('1.1.0');
    expect(upgraded.intervalo_revisao_dias).toBeNull();
    expect(upgraded.data_proxima_revisao).toBeNull();
    expect(upgraded.perfil_resumo.disponibilidade_dias_semana_lista).toEqual([
      'segunda',
      'terca',
      'quinta',
      'sexta',
    ]);
    expect((upgraded.perfil_resumo as unknown as Record<string, unknown>).ciclo_menstrual_rastreavel).toBeUndefined();
    // 58 * 35 + 500 = 2530 -> rounded to nearest 100 = 2500
    expect(upgraded.mesociclo_ativo.metas_diarias_e_por_serie.hidratacao_meta_ml).toBe(2500);
    // (2800 / 1000) * 14 = 39.2 -> 39
    expect(upgraded.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria.fibras_g).toBe(39);
    // Whey stripped, only Creatina kept without extra properties
    expect(upgraded.mesociclo_ativo.metas_diarias_e_por_serie.suplementacao_diaria).toHaveLength(1);
    expect(upgraded.mesociclo_ativo.metas_diarias_e_por_serie.suplementacao_diaria[0].nome).toBe(
      'Creatina Monohidratada'
    );

    // Legacy v1.0.0 uses session-prefixed IDs, so enforceCatalog: false must validate cleanly
    const res = validatePlanoAtivo(upgraded, { enforceCatalog: false });
    expect(res.errors).toEqual([]);
    expect(res.valid).toBe(true);
  });

  it('rejects a null session without crashing the repair loop', () => {
    const plan = createValidSamplePlan();
    Object.assign(plan.mesociclo_ativo.metas_diarias_e_por_serie, { sessoes_treino: [null] });
    expect(validatePlanoAtivo(plan).valid).toBe(false);
  });

  it('rejects a plan when base weekly volume sum per muscle group does not match sessions', () => {
    const plan = createValidSamplePlan();
    plan.mesociclo_ativo.parametros_fixos_ciclo.volume_semanal_base_por_grupo.peito = 99;
    const res = validatePlanoAtivo(plan);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('peito') && e.includes('volume_semanal_base_por_grupo'))).toBe(true);
  });

  it('rejects a plan when a dynamic week sum or total does not match base + deltas', () => {
    const plan = createValidSamplePlan();
    plan.mesociclo_ativo.metas_semanais_dinamicas[0].volume_semanal_por_grupo.peito = 6; // actual is 5 (seg_upper_a:-1)
    plan.mesociclo_ativo.metas_semanais_dinamicas[0].volume_semanal_total_series_validas = 99;
    const res = validatePlanoAtivo(plan);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('Semana 1') && e.includes('peito'))).toBe(true);
    expect(res.errors.some((e) => e.includes('Semana 1') && e.includes('volume_semanal_total_series_validas'))).toBe(
      true
    );
  });

  it('rejects an exercise ID outside the closed canonical catalog when enforceCatalog is enabled', () => {
    const plan = createValidSamplePlan();
    plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[0].exercicios[0].exercicio_id =
      'exercicio_inventado_999';
    const res = validatePlanoAtivo(plan, { enforceCatalog: true });
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('exercicio_inventado_999'))).toBe(true);
  });

  it('rejects exercises present in exercicios_bloqueados or disabledExerciseIds', () => {
    const plan = createValidSamplePlan();
    plan.estado_controle.exercicios_bloqueados.push({
      exercicio_id: 'agachamento_livre',
      nome: 'Agachamento Livre',
      motivo: 'Dor lombar',
      data_bloqueio: '2027-01-01',
    });
    const resBlocked = validatePlanoAtivo(plan);
    expect(resBlocked.valid).toBe(false);
    expect(resBlocked.errors.some((e) => e.includes('agachamento_livre'))).toBe(true);

    const plan2 = createValidSamplePlan();
    const resDisabled = validatePlanoAtivo(plan2, {
      disabledExerciseIds: new Set(['leg_press_45']),
    });
    expect(resDisabled.valid).toBe(false);
    expect(resDisabled.errors.some((e) => e.includes('leg_press_45'))).toBe(true);
  });

  it('rejects session scheduled outside disponibilidade_dias_semana_lista or exceeding duracao_por_dia_min', () => {
    const plan = createValidSamplePlan();
    plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[0].dia_semana = 'domingo';
    plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[1].duracao_alvo_min = 95; // terca max is 65
    const res = validatePlanoAtivo(plan);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('domingo'))).toBe(true);
    expect(res.errors.some((e) => e.includes('duracao_por_dia_min'))).toBe(true);
  });

  it('rejects non-Creatine supplements or more than 1 supplement', () => {
    const plan = createValidSamplePlan();
    (plan.mesociclo_ativo.metas_diarias_e_por_serie.suplementacao_diaria as unknown as Array<Record<string, string>>).push({
      nome: 'Whey Protein',
      dose: '30g',
      frequencia: 'diaria',
      observacao: 'nao permitido',
    });
    const res = validatePlanoAtivo(plan);
    expect(res.valid).toBe(false);
  });

  it('rejects unknown grupo_primario not in grupos_musculares_canonicos', () => {
    const plan = createValidSamplePlan();
    (plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[0].exercicios[0] as unknown as Record<string, string>).grupo_primario =
      'antebraco_custom';
    const res = validatePlanoAtivo(plan);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('antebraco_custom'))).toBe(true);
  });
});
