import { expect, it } from 'vitest';
import { estimateHistoryCalories, historyCardioEstimate, historyWorkoutTime } from '@/core/engine/history';
import type { CardioLog, ExerciseExecutionLog, WorkoutSessionLog } from '@/core/types/logs';

const cardio: CardioLog = {
  id: 'cardio', date: '2027-01-04', modalidade: 'Bicicleta',
  intensidade: 'moderada', impacto: 'baixo', relacao_treino: 'descanso',
  is_alternativo: true, duracao_meta_min: 20, duracao_real_seg: 1200, tempo_prolongado_seg: 600,
  started_at: '2027-01-04T12:00:00Z', finished_at: '2027-01-04T12:30:00Z',
};

it('estimates 150 calories for 30 minutes at 5 MET and 60 kg', () => {
  expect(estimateHistoryCalories(5, 60, 1800)).toBe(150);
  expect(historyCardioEstimate(cardio, 60)).toEqual({ seconds: 1800, met: 5, calories: 150 });
  expect(historyCardioEstimate(cardio, null).calories).toBeNull();
});

it('estimates direct completion and does not invent measured rest', () => {
  const workout: WorkoutSessionLog = {
    id: 'day', date: cardio.date, plan_version: 1, sessao_id: 'lower',
    started_at: cardio.started_at, finished_at: '2027-01-04T12:01:00Z', tempo_total_treino_min: 1,
    override_type_applied: null, status: 'completed',
  };
  const direct: ExerciseExecutionLog = {
    id: 'exercise', session_id: workout.id, exercicio_id: 'agachamento_livre',
    substituted_exercicio_id: null, substitution_reason: null, ordem_prescrita: 1, ordem_executada: 1,
    concluido_direto: true, prescribed_sets: 3, prescribed_reps_min: 8, prescribed_reps_max: 12,
    prescribed_rir_min: 1, prescribed_rir_max: 3, prescribed_rest_seg: 120,
  };
  expect(historyWorkoutTime(workout, [direct], [])).toMatchObject({
    seconds: 330, estimated: true, partial: false, restSeconds: null, restPartial: true,
  });
  expect(historyWorkoutTime({ ...workout, tempo_total_treino_min: 9 }, [direct], []))
    .toMatchObject({ seconds: 540, estimated: false });
  expect(historyWorkoutTime({ ...workout, status: 'in_progress', tempo_total_treino_min: null }, [], []))
    .toMatchObject({ seconds: null, estimated: false, partial: true });
});
