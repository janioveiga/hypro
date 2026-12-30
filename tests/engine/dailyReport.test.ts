import { expect, it } from 'vitest';
import { dailyReport, reportFields } from '@/core/engine/dailyReport';
import { createEmptyDatabaseSnapshot } from '@/core/storage/types';
const [a, b, c] = ['2026-04-01', '2026-04-02', '2026-04-03'];
const fields = ['data.hydration_logs[].agua_ml'];
function days() {
  const data = createEmptyDatabaseSnapshot();
  data.hydration_logs = [a, b, c].map((date, i) => ({
    date,
    id: 'private-' + date,
    modo_registro: 'copos',
    agua_ml: i * 250,
    logged_at: date + 'T12:00:00Z',
  }));
  return data;
}
it('includes both endpoints and only the selected values, keeping zeros and local days', () => {
  const { packet, records } = dailyReport(
    days(),
    { inicio: a, fim: b },
    c,
    fields,
  );
  expect(records).toEqual(2);
  expect(packet.data).toEqual({
    hydration_logs: [
      { date: a, agua_ml: 0 },
      { date: b, agua_ml: 250 },
    ],
  });
  expect(JSON.stringify(packet)).not.toMatch(
    /private-|logged_at|user_profile|backup_version/,
  );
  expect(packet.dicionario.campos[fields[0]]).toMatchObject({
    unidade: 'ml',
    tipo: 'number',
  });
});
it('deduplicates specific days and excludes other records', () => {
  const { packet } = dailyReport(days(), { dias: [c, a, a] }, c, fields);
  expect(packet.periodo).toEqual({ dias: [a, c] });
  expect(packet.data.hydration_logs.map((row) => row.date)).toEqual([a, c]);
});
it('uses the day of the parent workout for sets and obfuscates local ids', () => {
  const data = days();
  data.workout_sessions.push({
    id: 'private-session',
    date: a,
    plan_version: 1,
    sessao_id: 'A',
    started_at: a + 'T23:50:00Z',
    finished_at: b + 'T00:10:00Z',
    tempo_total_treino_min: 20,
    status: 'completed',
    override_type_applied: null,
  });
  data.exercise_executions.push({
    id: 'private-exercise',
    session_id: 'private-session',
    exercicio_id: 'supino_reto_barra',
    substituted_exercicio_id: 'supino_inclinado_halter',
    substitution_reason: null,
    ordem_prescrita: 1,
    ordem_executada: 1,
    concluido_direto: false,
    prescribed_sets: 1,
    prescribed_reps_min: 8,
    prescribed_reps_max: 10,
    prescribed_rir_min: 1,
    prescribed_rir_max: 2,
    prescribed_rest_seg: 60,
  });
  data.set_logs.push({
    id: 'private-set',
    exercise_execution_id: 'private-exercise',
    set_index: 1,
    tipo_serie: 'trabalho',
    status_serie: 'concluida',
    carga_kg: null,
    reps_feitas: 10,
    rir_real: null,
    tempo_execucao_serie_seg: null,
    descanso_real_seg: null,
    amplitude_rom: null,
    fadiga_alta_serie: false,
    dor_0_10: 0,
    red_flags: [],
    started_at: b + 'T00:01:00Z',
    finished_at: b + 'T00:02:00Z',
    observacao_personalizada: 'private-note',
  });
  const keys = ['carga_kg', 'fadiga_alta_serie', 'observacao_padrao'].map(
    (k) => 'data.set_logs[].' + k,
  );
  const { packet } = dailyReport(data, { dias: [a] }, c, keys);
  expect(packet.data).toEqual({
    set_logs: [
      {
        date: a,
        treino_ref: 1,
        execucao_ref: 1,
        exercicio_id: 'supino_inclinado_halter',
        set_index: 1,
        carga_kg: null,
        fadiga_alta_serie: false,
        observacao_padrao: null,
      },
    ],
  });
  expect(packet.dicionario.campos[keys[0]].tipo).toBe('number');
  expect(packet.dicionario.campos[keys[2]].tipo).toBe('string');
  expect(JSON.stringify(packet)).not.toContain('private-');
  expect(() => dailyReport(data, { dias: [b] }, c, keys)).toThrow(/registros/);
});
it('rejects invalid ranges, future days and selections outside the public dictionary', () => {
  for (const dates of [
    { inicio: c, fim: b },
    { dias: [] },
    { dias: ['2026-02-29'] },
    { dias: ['2026-05-01'] },
  ]) {
    expect(() => dailyReport(days(), dates, c, fields)).toThrow();
  }
  expect(() =>
    dailyReport(days(), { dias: [a] }, c, ['data.user_profile.nome']),
  ).toThrow();
  expect(reportFields().map((f) => f.name)).not.toContain('image_base64');
});
