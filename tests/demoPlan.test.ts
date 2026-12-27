import { describe, expect, it } from 'vitest';
import { createDemoPlanoAtivoV1_1 } from '@/core/catalog/demoPlan';
import { getCatalogExercise } from '@/core/catalog/exerciseCatalog';
import { validatePlanoAtivo } from '@/core/engine/schemaValidator';

describe('createDemoPlanoAtivoV1_1', () => {
  it('generates a 100% valid v1.1.0 PPLUL protocol passing strict catalog enforcement', () => {
    const plan = createDemoPlanoAtivoV1_1('2026-12-27');
    const result = validatePlanoAtivo(plan, { enforceCatalog: true });

    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(plan.schema_version).toBe('1.1.0');
    expect(plan.versao).toBe(1);
    expect(plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino).toHaveLength(5);
  });

  it('includes both 3D .glb exercises and anatomical SVG fallback exercises across sessions', () => {
    const plan = createDemoPlanoAtivoV1_1('2026-12-27');
    const allExercises = plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino.flatMap(
      (s) => s.exercicios
    );

    const with3d = allExercises.filter((ex) => getCatalogExercise(ex.exercicio_id)?.possui_modelo_3d);
    const without3d = allExercises.filter(
      (ex) => !getCatalogExercise(ex.exercicio_id)?.possui_modelo_3d
    );

    expect(with3d.length).toBeGreaterThanOrEqual(8);
    expect(without3d.length).toBeGreaterThanOrEqual(5);
  });
});
