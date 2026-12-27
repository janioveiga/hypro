export type MuscleGroup =
  | 'peito'
  | 'costas'
  | 'quadriceps'
  | 'posterior_coxa'
  | 'deltoides'
  | 'triceps'
  | 'biceps'
  | 'panturrilhas'
  | 'core';

export const CANONICAL_MUSCLE_GROUPS: readonly MuscleGroup[] = [
  'peito',
  'costas',
  'quadriceps',
  'posterior_coxa',
  'deltoides',
  'triceps',
  'biceps',
  'panturrilhas',
  'core',
] as const;

export type AxialLoad = 'baixa' | 'media' | 'alta';

export interface ExerciseCatalogItem {
  exercicio_id: string;
  nome: string;
  grupo_primario: MuscleGroup;
  grupos_sinergistas: MuscleGroup[];
  padrao_movimento: string;
  carga_axial: AxialLoad;
  equipamento: string;
  possui_modelo_3d: boolean;
  glb_asset_path: string | null;
  permite_serie_calibracao: boolean;
  cues_padrao: string;
}
