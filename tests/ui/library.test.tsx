import { expect, it } from 'vitest';
import { searchCatalog, equipment } from '@/components/library/catalog';
import { EXERCISE_CATALOG } from '@/core/catalog/exerciseCatalog';
it('searches canonical names regardless of case, accents and word order', () => {
  expect(searchCatalog('')).toHaveLength(EXERCISE_CATALOG.length);
  expect(
    searchCatalog('  HALTERES   supino ').map((x) => x.exercicio_id),
  ).toContain('supino_inclinado_halter');
  expect(searchCatalog('maquina').length).toBeGreaterThan(0);
  expect(searchCatalog('zzz')).toEqual([]);
  expect(EXERCISE_CATALOG.every((e) => equipment[e.equipamento])).toBe(true);
});
import { muscles } from '@/components/library/catalog';
it('selects primary muscles, not secondary groups', () => {
  for (const key of Object.keys(muscles)) {
    const group = searchCatalog('', key);
    expect(group.length).toBeGreaterThan(0);
    expect(group.every((item) => item.grupo_primario === key)).toBe(true);
  }
  expect(searchCatalog('supino', 'triceps')).toEqual([]);
});
it('combines equipment with name and muscle, including an empty result', () => {
  for (const key of Object.keys(equipment)) {
    const group = searchCatalog('', '', key);
    expect(group.length).toBeGreaterThan(0);
    expect(group.every((item) => item.equipamento === key)).toBe(true);
  }
  expect(searchCatalog('supino', 'peito', 'cabo')).toEqual([]);
  expect(
    searchCatalog('supino', 'peito', 'barra').map((x) => x.exercicio_id),
  ).toContain('supino_reto_barra');
});
import { fireEvent, render, screen } from '@testing-library/react';
import Library from '@/components/library/Library';
it('opens instructions on demand and restores the selected result and query', () => {
  render(<Library />);
  const field = screen.getByRole('searchbox');
  fireEvent.change(field, { target: { value: 'supino' } });
  const button = screen.getByRole('button', {
    name: /Supino Inclinado com Halteres/,
  });
  fireEvent.click(button);
  expect(screen.getByText(/Banco a 30°/)).toBeTruthy();
  expect(screen.getByText('Mapa muscular')).toBeTruthy();
  fireEvent.click(screen.getByText('Voltar à lista'));
  expect(document.activeElement).toBe(button);
  expect((field as HTMLInputElement).value).toBe('supino');
});
import { exerciseHistory } from '@/core/engine/exerciseHistory';
const session = {
  id: 's1',
  date: '2026-10-01',
  started_at: '2026-10-01T09:00:00Z',
};
const execution = {
  id: 'e',
  session_id: 's1',
  exercicio_id: 'a',
  substituted_exercicio_id: 'b',
  concluido_direto: false,
};
const set = {
  id: 'set',
  exercise_execution_id: 'e',
  set_index: 1,
  carga_kg: 10,
  reps_feitas: 12,
  status_serie: 'concluida',
  tipo_serie: 'trabalho',
} as const;
it('attributes sets to the substitute, skipping untouched exercises and grouping sessions in reverse date order', () => {
  const next = { ...session, id: 's2', date: '2026-10-02' };
  const direct = {
    ...execution,
    id: 'e2',
    session_id: 's2',
    concluido_direto: true,
  };
  const log = [{ ...set, id: 'set2', set_index: 2 }, set];
  const executions = [execution, direct, { ...execution, id: 'unused' }];
  expect(exerciseHistory('a', [session, next], executions, log)).toEqual([]);
  const visits = exerciseHistory('b', [session, next], executions, log);
  expect(visits.map((v) => v.session.id)).toEqual(['s2', 's1']);
  expect(visits[1].entries).toEqual([{ execution, sets: [set, log[0]] }]);
  expect(visits[0].entries[0].sets).toEqual([]);
  expect(log[0].set_index).toBe(2);
});
import { exerciseBests } from '@/core/engine/exerciseHistory';
it('keeps records paired, ignores warm-ups, calibration, empty attempts and skipped sets', () => {
  const records = exerciseBests(
    exerciseHistory(
      'b',
      [session],
      [execution],
      [
        set,
        { ...set, id: 'heavy', carga_kg: 20, reps_feitas: 8 },
        { ...set, carga_kg: 40, reps_feitas: 0 },
        { ...set, carga_kg: 90, reps_feitas: null },
        { ...set, carga_kg: 99, reps_feitas: 50, status_serie: 'pulada' },
        { ...set, carga_kg: 99, reps_feitas: 50, tipo_serie: 'aquecimento' },
        { ...set, carga_kg: 99, reps_feitas: 50, tipo_serie: 'calibracao' },
      ],
    ),
  );
  expect(records.load.best?.set.reps_feitas).toBe(8);
  expect(records.reps.best?.set.carga_kg).toBe(10);
});
it('uses all sessions for records, keeps recent chart chronological and accepts bodyweight', () => {
  const visits = Array.from({ length: 12 }, (_, i) => ({
    session: { ...session, id: String(i) },
    entries: [
      { execution, sets: [{ ...set, carga_kg: null, reps_feitas: i + 1 }] },
    ],
  }));
  const records = exerciseBests(visits);
  expect(records.load.best).toBeNull();
  expect(records.reps.best?.value).toBe(12);
  expect(records.reps.points.map((p) => p.value)).toEqual([
    8, 7, 6, 5, 4, 3, 2, 1,
  ]);
});
