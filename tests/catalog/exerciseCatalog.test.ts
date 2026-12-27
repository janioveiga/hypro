import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { EXERCISE_CATALOG, getCatalogExercise, getCatalogByGroup } from '@/core/catalog/exerciseCatalog';
import { CANONICAL_MUSCLE_GROUPS } from '@/core/types/catalog';

describe('Closed Canonical Exercise Catalog (<= 50)', () => {
  it('contains at most 50 exercises and all IDs are unique', () => {
    expect(EXERCISE_CATALOG.length).toBeGreaterThanOrEqual(30);
    expect(EXERCISE_CATALOG.length).toBeLessThanOrEqual(50);

    const ids = EXERCISE_CATALOG.map((e) => e.exercicio_id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('covers all 9 canonical muscle groups with multiple options', () => {
    for (const group of CANONICAL_MUSCLE_GROUPS) {
      const items = getCatalogByGroup(group);
      expect(items.length, `Missing exercises for group ${group}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('ensures every exercise marked possui_modelo_3d points to an existing MIT .glb file in public/models/', () => {
    const with3d = EXERCISE_CATALOG.filter((e) => e.possui_modelo_3d);
    expect(with3d.length).toBeGreaterThanOrEqual(15);

    for (const ex of with3d) {
      expect(ex.glb_asset_path).toBeTruthy();
      const absPath = path.resolve(process.cwd(), 'public', ex.glb_asset_path!.replace(/^\//, ''));
      expect(fs.existsSync(absPath), `Missing .glb file for ${ex.exercicio_id}: ${absPath}`).toBe(true);
      expect(fs.statSync(absPath).size).toBeGreaterThan(10000);
    }

    const without3d = EXERCISE_CATALOG.filter((e) => !e.possui_modelo_3d);
    for (const ex of without3d) {
      expect(ex.glb_asset_path).toBeNull();
    }
  });

  it('retrieves canonical exercises by ID accurately', () => {
    const squat = getCatalogExercise('agachamento_livre');
    expect(squat?.grupo_primario).toBe('quadriceps');
    expect(squat?.possui_modelo_3d).toBe(true);
    expect(getCatalogExercise('nao_existe')).toBeUndefined();
  });
});
