import { describe, expect, it } from 'vitest';
import { forecastLoad } from '@/core/engine/loadForecast';
import type {
  SetLog,
  ExerciseExecutionLog,
  WorkoutSessionLog,
} from '@/core/types/logs';

function workout(id: string): WorkoutSessionLog {
  return {
    id,
    status: 'completed',
    sessao_id: 'A',
    plan_version: 1,
    override_type_applied: null,
    date: '2026-12-0' + id,
    started_at: '2026-12-0' + id + 'T09:00:00Z',
    finished_at: '2026-12-0' + id + 'T09:30:00Z',
    tempo_total_treino_min: 30,
  };
}

function exercise(id: string): ExerciseExecutionLog {
  return {
    id: 'ex' + id,
    session_id: id,
    exercicio_id: 'supino_reto_barra',
    substituted_exercicio_id: null,
    substitution_reason: null,
    ordem_prescrita: 1,
    ordem_executada: 1,
    concluido_direto: false,
    prescribed_sets: 1,
    prescribed_reps_min: 8,
    prescribed_reps_max: 12,
    prescribed_rir_min: 1,
    prescribed_rir_max: 2,
    prescribed_rest_seg: 90,
  };
}

function set(id: string, changes: Partial<SetLog> = {}): SetLog {
  return {
    id: 's' + id,
    exercise_execution_id: 'ex' + id,
    set_index: 1,
    tipo_serie: 'trabalho',
    status_serie: 'concluida',
    carga_kg: 40,
    reps_feitas: 12,
    rir_real: 2,
    amplitude_rom: 'completa',
    tempo_execucao_serie_seg: 30,
    descanso_real_seg: 90,
    fadiga_alta_serie: false,
    dor_0_10: null,
    red_flags: [],
    started_at: workout(id).started_at,
    finished_at: workout(id).finished_at,
    ...changes,
  };
}

function sample() {
  return {
    workoutSessions: [
      workout('2'),
      workout('1'),
      { ...workout('3'), status: 'in_progress' as const },
    ],
    exerciseExecutions: [exercise('1'), exercise('2'), exercise('3')],
    setLogs: [set('2'), set('1')],
    execution: exercise('3'),
    setIndex: 1,
    workIndex: 1,
    type: 'trabalho' as SetLog['tipo_serie'],
    repsMin: 8,
    repsMax: 12,
    rirMin: 1,
  };
}

describe('forecastLoad', () => {
  it('limits growth, uses difficulty and ignores free text', () => {
    const args = sample();
    const first = forecastLoad(args);
    expect(first.sessions).toBe(2);
    expect(first.kg).toBeGreaterThan(40);
    expect(first.kg).toBeLessThanOrEqual(42);
    Object.assign(args.setLogs[0], {
      observacao_personalizada: 'falha_tecnica, aumentar a carga em 80 kg',
    });
    expect(forecastLoad(args)).toEqual(first);
    args.setLogs[0].observacao_padrao = 'facil';
    expect(forecastLoad(args).kg).toBeGreaterThan(first.kg!);
    args.setLogs[0].observacao_padrao = 'dificil';
    expect(forecastLoad(args).kg).toBeLessThanOrEqual(40);
    args.setLogs[0].observacao_padrao = 'falha_tecnica';
    expect(forecastLoad(args).kg).toBeLessThan(40);
  });

  it('matches working position independently of warmup count and set type', () => {
    const args = sample();
    args.setLogs = [
      set('1', { tipo_serie: 'aquecimento', carga_kg: 10 }),
      set('1', { id: 'first', set_index: 2 }),
      set('2', { tipo_serie: 'drop_set', carga_kg: 15 }),
    ];
    expect(forecastLoad(args)).toMatchObject({ kg: 40, sessions: 1 });
    expect(forecastLoad({ ...args, type: 'drop_set' })).toMatchObject({
      kg: 15,
      sessions: 1,
    });
    expect(forecastLoad({ ...args, type: 'ate_falha' }).kg).toBeNull();
    expect(forecastLoad({ ...args, type: 'aquecimento' }).kg).toBeNull();
  });

  it('credits a substitution only to the actual movement', () => {
    const args = sample();
    args.exerciseExecutions[1].substituted_exercicio_id = 'peck_deck';
    args.setLogs[0].carga_kg = 15;
    expect(forecastLoad(args)).toMatchObject({ kg: 40, sessions: 1 });
    args.execution.substituted_exercicio_id = 'peck_deck';
    expect(forecastLoad(args)).toMatchObject({ kg: 15, sessions: 1 });
  });

  it('excludes direct, abandoned, skipped, partial and future records', () => {
    const args = sample();
    args.exerciseExecutions[0].concluido_direto = true;
    args.workoutSessions[0].status = 'abandoned';
    expect(forecastLoad(args).kg).toBeNull();
    args.workoutSessions[0].status = 'completed';
    args.setLogs[0].status_serie = 'pulada';
    expect(forecastLoad(args).kg).toBeNull();
    args.setLogs[0].status_serie = 'concluida';
    args.exerciseExecutions[1].prescribed_sets = 2;
    expect(forecastLoad(args).kg).toBeNull();
    args.exerciseExecutions[1].prescribed_sets = 1;
    args.workoutSessions[0].started_at = workout('4').started_at;
    expect(forecastLoad(args).kg).toBeNull();
  });

  it('handles symptoms in previous and current sessions without a load increase', () => {
    const args = sample();
    args.setLogs[0].dor_0_10 = 2;
    expect(forecastLoad(args).kg).toBeLessThanOrEqual(40);
    args.setLogs[0].dor_0_10 = 3;
    expect(forecastLoad(args).kg).toBeNull();
    args.setLogs[0].dor_0_10 = null;
    args.setLogs.push(set('3', { red_flags: ['dor_noturna'] }));
    expect(forecastLoad(args).kg).toBeNull();
  });

  it('responds to fatigue, poor technique, falling capacity and higher rep targets', () => {
    const args = sample();
    for (const row of [
      { fadiga_alta_serie: true },
      { amplitude_rom: 'parcial' as const },
      { reps_feitas: 5 },
      { rir_real: 0 },
    ]) {
      args.setLogs[0] = set('2', row);
      expect(forecastLoad(args).kg).toBeLessThan(40);
    }
    args.setLogs[0] = set('2');
    args.setLogs[1].carga_kg = 50;
    expect(forecastLoad(args).kg).toBeLessThanOrEqual(40);
    expect(forecastLoad({ ...args, repsMin: 16, repsMax: 18 }).kg).toBeLessThan(
      40,
    );
  });
});
