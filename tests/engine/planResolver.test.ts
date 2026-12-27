import { describe, it, expect } from 'vitest';
import { resolveDailyPlan } from '@/core/engine/planResolver';
import { createValidSamplePlan } from '../fixtures/samplePlan';

describe('planResolver — daily plan resolution, composite deltas, overrides, warmups & cardio', () => {
  it('resolves mesocycle week index from data_criacao and clamps to [1, duracao_semanas]', () => {
    const plan = createValidSamplePlan(); // data_criacao: 2027-01-04 (Monday), duracao_semanas: 4

    expect(resolveDailyPlan(plan, '2027-01-01').weekNumber).toBe(1); // before start -> clamp 1
    expect(resolveDailyPlan(plan, '2027-01-04').weekNumber).toBe(1);
    expect(resolveDailyPlan(plan, '2027-01-11').weekNumber).toBe(2);
    expect(resolveDailyPlan(plan, '2027-01-18').weekNumber).toBe(3);
    expect(resolveDailyPlan(plan, '2027-01-25').weekNumber).toBe(4);
    expect(resolveDailyPlan(plan, '2027-02-20').weekNumber).toBe(4); // after end -> clamp 4
  });

  it('applies composite <sessao_id>:<exercicio_id> delta only to matching session and bare <exercicio_id> to all occurrences', () => {
    const plan = createValidSamplePlan();

    // Week 1 (2027-01-04 Mon, 2027-01-08 Fri): composite 'seg_upper_a:supino_inclinado_halter': -1
    const monW1 = resolveDailyPlan(plan, '2027-01-04');
    const friW1 = resolveDailyPlan(plan, '2027-01-08');
    const supinoMonW1 = monW1.session?.exercicios.find((e) => e.exercicio_id === 'supino_inclinado_halter');
    const supinoFriW1 = friW1.session?.exercicios.find((e) => e.exercicio_id === 'supino_inclinado_halter');
    expect(supinoMonW1?.series_alvo).toBe(2); // 3 - 1
    expect(supinoFriW1?.series_alvo).toBe(3); // untouched!

    // Week 1 Tuesday: bare key 'agachamento_livre': -1
    const tueW1 = resolveDailyPlan(plan, '2027-01-05');
    const squatTueW1 = tueW1.session?.exercicios.find((e) => e.exercicio_id === 'agachamento_livre');
    expect(squatTueW1?.series_alvo).toBe(2); // 3 - 1

    // Week 3 (2027-01-18 Mon, 2027-01-22 Fri): bare key 'supino_inclinado_halter': +1 applies to BOTH sessions
    const monW3 = resolveDailyPlan(plan, '2027-01-18');
    const friW3 = resolveDailyPlan(plan, '2027-01-22');
    expect(monW3.session?.exercicios.find((e) => e.exercicio_id === 'supino_inclinado_halter')?.series_alvo).toBe(4);
    expect(friW3.session?.exercicios.find((e) => e.exercicio_id === 'supino_inclinado_halter')?.series_alvo).toBe(4);
  });

  it('applies override_temporario only within [data_inicio, data_fim] with floor min 1 set and auto-reverts without mutating plan', () => {
    const plan = createValidSamplePlan();
    plan.override_temporario = {
      ativo: true,
      tipo: 'deload',
      data_inicio: '2027-01-11',
      data_fim: '2027-01-17',
      multiplicador_series: 0.55,
      rir_alvo: '3-4',
      auto_reverter: true,
      motivo: 'Deload reativo por fadiga',
    };

    // Inside override window (Week 2 Monday 2027-01-11)
    const during = resolveDailyPlan(plan, '2027-01-11');
    expect(during.overrideActive).toBe(true);
    expect(during.overrideAutoReverted).toBe(false);
    const supinoDuring = during.session?.exercicios.find((e) => e.exercicio_id === 'supino_inclinado_halter');
    const lateralDuring = during.session?.exercicios.find((e) => e.exercicio_id === 'elevacao_lateral_halter');
    expect(supinoDuring?.series_alvo).toBe(2); // round(3 * 0.55) = 2
    expect(lateralDuring?.series_alvo).toBe(1); // max(1, round(2 * 0.55)) = 1
    expect(supinoDuring?.rir_alvo_min).toBe(3);
    expect(supinoDuring?.rir_alvo_max).toBe(4);

    // After data_fim (Week 3 Monday 2027-01-18) -> auto-reverts cleanly without mutating plan
    const after = resolveDailyPlan(plan, '2027-01-18');
    expect(after.overrideActive).toBe(false);
    expect(after.overrideAutoReverted).toBe(true);
    expect(after.session?.exercicios.find((e) => e.exercicio_id === 'supino_inclinado_halter')?.series_alvo).toBe(4);
    // Original plan object must remain unmutated
    expect(plan.override_temporario.ativo).toBe(true);
  });

  it('calculates warmup target loads rounded to 0.5 kg step from lastLoadsByExercise', () => {
    const plan = createValidSamplePlan();
    const resolved = resolveDailyPlan(plan, '2027-01-04', {
      supino_inclinado_halter: 43, // 50%=21.5, 70%=30.1->30, 85%=36.55->36.5
    });
    const supino = resolved.session?.exercicios.find((e) => e.exercicio_id === 'supino_inclinado_halter');
    expect(supino?.aquecimento_resolvido).toEqual([
      { pct_carga_trabalho: 50, reps: '8', descanso_seg: 60, carga_sugerida_kg: 21.5 },
      { pct_carga_trabalho: 70, reps: '5', descanso_seg: 75, carga_sugerida_kg: 30 },
      { pct_carga_trabalho: 85, reps: '2', descanso_seg: 90, carga_sugerida_kg: 36.5 },
    ]);

    // When no last load exists, carga_sugerida_kg is null
    const withoutLoad = resolveDailyPlan(plan, '2027-01-04');
    const supinoNoLoad = withoutLoad.session?.exercicios.find((e) => e.exercicio_id === 'supino_inclinado_halter');
    expect(supinoNoLoad?.aquecimento_resolvido[0].carga_sugerida_kg).toBeNull();
  });

  it('resolves prescribed cardio days from dias_sugeridos and falls back to descanso_cardio + upper-body days', () => {
    const plan = createValidSamplePlan();
    // Explicit dias_sugeridos: ['quarta', 'sexta']
    expect(resolveDailyPlan(plan, '2027-01-06').cardioPrescribedToday).toBe(true); // Wednesday
    expect(resolveDailyPlan(plan, '2027-01-08').cardioPrescribedToday).toBe(true); // Friday
    expect(resolveDailyPlan(plan, '2027-01-05').cardioPrescribedToday).toBe(false); // Tuesday (Lower A)

    // Remove dias_sugeridos -> fallback should pick quarta (descanso_cardio) + segunda (Upper A) for freq=2
    delete plan.mesociclo_ativo.metas_diarias_e_por_serie.cardio_prescricao.dias_sugeridos;
    expect(resolveDailyPlan(plan, '2027-01-06').cardioPrescribedToday).toBe(true); // quarta (descanso_cardio)
    expect(resolveDailyPlan(plan, '2027-01-04').cardioPrescribedToday).toBe(true); // segunda (Upper A)
    expect(resolveDailyPlan(plan, '2027-01-05').cardioPrescribedToday).toBe(false); // terca (Lower A)
  });

  it('flags manually disabled exercises with isDisabled without removing them from the session', () => {
    const plan = createValidSamplePlan();
    const resolved = resolveDailyPlan(plan, '2027-01-04', {}, new Set(['remada_apoiada_peito']));
    const exercises = resolved.session?.exercicios ?? [];
    expect(exercises).toHaveLength(4); // none removed
    expect(exercises.find((e) => e.exercicio_id === 'remada_apoiada_peito')?.isDisabled).toBe(true);
    expect(exercises.find((e) => e.exercicio_id === 'supino_inclinado_halter')?.isDisabled).toBe(false);
  });
});
