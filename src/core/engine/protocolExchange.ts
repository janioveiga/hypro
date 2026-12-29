import { findForbiddenSecretKey } from '../storage/backupService';
import type { PlanoAtivo } from '../types/protocol';
import { upgradeV1ToV1_1, validatePlanoAtivo } from './schemaValidator';
import {
  checkContext,
  validateExchange,
  type Context,
} from '../protocol/exchange';
import { getCatalogExercise } from '../catalog/exerciseCatalog';

export function parseProposal(
  text: string,
  current: PlanoAtivo | null,
  disabled: Set<string>,
) {
  let input;
  try {
    input = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw Error(
      'Não foi possível ler o arquivo. Selecione o plano em formato JSON.',
    );
  }
  if (!input || typeof input !== 'object' || 'backup_version' in input)
    throw Error(
      'Escolha o plano atualizado. Para restaurar uma cópia, abra Configurações.',
    );
  if (
    findForbiddenSecretKey(input) ||
    /"(?:authorization|access_token|password|__proto__|constructor)"\s*:|(?:Bearer\s+|sk-|AIza)[A-Za-z0-9_-]{15,}/i.test(
      JSON.stringify(input),
    )
  )
    throw Error('Remova as chaves de acesso do arquivo.');
  let context: Context | null = null;
  if (
    ['contrato', 'contexto_cientifico', 'versao_base', 'catalogo_versao'].some(
      (k) => k in input,
    )
  ) {
    validateExchange('proposta', input);
    if (
      input.versao_base !== (current?.versao ?? null) ||
      input.tarefa !== (current ? 'revisao' : 'planejamento_inicial')
    )
      throw Error(
        'A proposta não corresponde ao plano atual. Exporte os dados novamente.',
      );
    checkContext(input.contexto_cientifico);
    context = input.contexto_cientifico as Context;
  }
  const raw = input.plano_ativo ?? input;
  const result = validatePlanoAtivo(
    raw.schema_version === '1.0.0' ? upgradeV1ToV1_1(raw) : raw,
    { enforceCatalog: true, disabledExerciseIds: disabled },
  );
  if (!result.valid || !result.plan)
    throw Error('Plano inválido. ' + result.errors.slice(0, 3).join(' '));
  const plan = result.plan;
  if (context)
    for (const s of plan.mesociclo_ativo.metas_diarias_e_por_serie
      .sessoes_treino) {
      for (const ex of s.exercicios) {
        const item = getCatalogExercise(ex.exercicio_id);
        if (
          !item ||
          item.nome !== ex.nome ||
          item.grupo_primario !== ex.grupo_primario ||
          (ex.descanso_min_seg ?? 0) > ex.descanso_alvo_seg ||
          (ex.descanso_max_seg ?? Infinity) < ex.descanso_alvo_seg ||
          (ex.descanso_min_seg ?? 0) > (ex.descanso_max_seg ?? Infinity)
        )
          throw Error(
            'Grupo muscular ou intervalo de descanso inválido em ' + ex.nome,
          );
      }
    }
  const history = plan.historico_ajustes.find((e) => e.versao === plan.versao);
  const report = [
    ...(context?.alertas ?? []),
    typeof input.relatorio_tecnico_markdown === 'string'
      ? input.relatorio_tecnico_markdown
      : 'Plano importado manualmente.',
    ...(context
      ? [
          context.critica,
          ...context.incertezas,
          ...context.decisoes.map(
            (d) =>
              d.acao +
              ' — ' +
              d.motivo +
              ' (' +
              d.confianca +
              '). Observar ' +
              d.observar,
          ),
          ...context.fontes.map((f) => f.titulo + ' · PMID ' + f.pmid),
        ]
      : []),
  ].join('\n');
  const summary =
    typeof input.resumo_diferencas_markdown === 'string'
      ? input.resumo_diferencas_markdown
      : (history?.resumo_alteracoes.join('\n') ?? '');
  return { plan, context, report, summary };
}
