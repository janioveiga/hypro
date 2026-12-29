import { EXERCISE_CATALOG } from '@/core/catalog/exerciseCatalog';
import type { MuscleGroup } from '@/core/types/catalog';

export const muscles: Record<MuscleGroup, string> = {
  peito: 'Peitoral',
  costas: 'Costas',
  quadriceps: 'Quadríceps',
  posterior_coxa: 'Posteriores e glúteos',
  deltoides: 'Deltoides',
  triceps: 'Tríceps',
  biceps: 'Bíceps',
  panturrilhas: 'Panturrilhas',
  core: 'Abdômen e core',
};
export const equipment: Record<string, string> = {
  halteres: 'Halteres',
  barra: 'Barra',
  cabo: 'Cabo',
  maquina: 'Máquina',
  peso_corporal: 'Peso corporal',
};
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const index = EXERCISE_CATALOG.map((item) => ({
  item,
  keywords: fold(item.nome),
})).sort((a, b) => a.keywords.localeCompare(b.keywords, 'pt-BR'));
export function searchCatalog(query: string, muscle = '', gear = '') {
  const terms = fold(query).trim().split(/\s+/);
  return index
    .filter(({ item }) => !muscle || item.grupo_primario === muscle)
    .filter(({ item }) => !gear || item.equipamento === gear)
    .filter(({ keywords }) => terms.every((term) => keywords.includes(term)))
    .map((entry) => entry.item);
}
