import { useMemo } from 'react';
import { planDiff, type PlanChange } from '@/core/engine/planDiff';
import type { PlanoAtivo } from '@/core/types/protocol';

const labels = new Map(Object.entries({
  schema_version: 'Formato do plano',
  versao: 'Versão',
  macrociclo_anual: 'Planejamento anual',
  parametros_fixos_ciclo: 'Parâmetros do ciclo',
  objetivo_principal: 'Objetivo principal',
  sono_horas_meta: 'Sono em horas',
  cardio_prescricao: 'Cardio',
  frequencia_semanal: 'Frequência semanal',
  duracao_sessao_min: 'Duração em minutos',
  duracao_alvo_min: 'Duração prevista em minutos',
  override_temporario: 'Ajuste temporário',
  estado_controle: 'Acompanhamento',
  series_aquecimento_sugeridas: 'Aquecimento',
  data_proxima_revisao: 'Próxima revisão',
  intervalo_revisao_dias: 'Intervalo entre revisões em dias',
  perfil_resumo: 'Perfil',
  historico_ajustes: 'Histórico de ajustes',
  mesociclo_ativo: 'Ciclo atual',
  metas_diarias_e_por_serie: 'Metas',
  metas_semanais_dinamicas: 'Semana',
  nutricao_diaria: 'Alimentação',
  hidratacao_meta_ml: 'Água em mililitros',
  calorias_kcal: 'Calorias',
  sessoes_treino: 'Treino',
  exercicios: 'Exercício',
  exercicio_id: 'Identificador do exercício',
  series_personalizadas: 'Série',
  series_validas_base: 'Séries válidas',
  tipo_serie: 'Tipo de série',
  reps_alvo: 'Repetições',
  rir_alvo: 'Repetições em reserva',
  carga_alvo_kg: 'Carga em quilos',
  descanso_seg: 'Descanso em segundos',
  descanso_alvo_seg: 'Descanso previsto em segundos',
}));

function exerciseName(plan: PlanoAtivo, path: PlanChange['path']) {
  const session = path[3];
  const exercise = path[5];
  if (path[2] !== 'sessoes_treino' || typeof session !== 'number' ||
      path[4] !== 'exercicios' || typeof exercise !== 'number') return null;
  return plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[session]
    ?.exercicios[exercise]?.nome;
}

function display(value: unknown): string {
  if (value === undefined) return 'Campo ausente';
  if (value === null) return 'Sem valor';
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  if (typeof value === 'number') return value.toString().replace('.', ',');
  return JSON.stringify(value, null, 2);
}

export function PlanChanges({ before, after }: { before: PlanoAtivo; after: PlanoAtivo }) {
  const changes = useMemo(() => planDiff(before, after), [before, after]);
  if (!changes.length) return <p>O conteúdo do plano permanece igual.</p>;
  return (
    <details className="bay-card-sm p-3 text-sm">
      <summary className="font-bold">Ver todas as alterações ({changes.length})</summary>
      <p className="my-2">Comparação feita neste aparelho, na ordem do plano.</p>
      <ol className="space-y-3 max-h-[45dvh] overflow-y-auto" tabIndex={0} aria-label="Alterações no plano">
        {changes.map(({ path, before: oldValue, after: newValue }) => (
          <li key={JSON.stringify(path)} className="space-y-1 [overflow-wrap:anywhere]">
            <p>{exerciseName(after, path) ?? exerciseName(before, path)}</p>
            <strong>
              {path.map((part, index) =>
                typeof part === 'number'
                  ? ' ' + (part + 1)
                  : (index ? ' › ' : '') + (labels.get(part) ?? part.replaceAll('_', ' ')),
              ).join('')}
            </strong>
            <p className="whitespace-pre-wrap">Antes · {display(oldValue)}</p>
            <p className="whitespace-pre-wrap">Depois · {display(newValue)}</p>
          </li>
        ))}
      </ol>
    </details>
  );
}
