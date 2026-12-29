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
