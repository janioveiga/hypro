import { planningProfile } from '../ai/prompts';
import type { createReviewPacket } from './reviewPacket';

type Review = ReturnType<typeof createReviewPacket>;

// Local row IDs can contain dates and installation-specific values. Replace
// them consistently inside this export only. Catalog and protocol IDs stay intact.
export function reviewForSharing(packet: Review, includeIdentity: boolean) {
  if (includeIdentity) return packet;
  const data = packet.dados_completos;
  const profile = data.user_profile;
  const aliases = new Map<string, string>();
  function alias(id: string) {
    if (!aliases.has(id)) aliases.set(id, 'registro-' + (aliases.size + 1));
    return aliases.get(id)!;
  }
  const anonymous = Object.fromEntries(
    Object.entries(data).map(([key, rows]) => {
      if (key === 'user_profile')
        return [key, profile && planningProfile(profile)];
      if (key === 'gamification_state') {
        const { id: _id, ...stats } = data.gamification_state;
        return [key, stats];
      }
      if (key === 'active_timer' && data.active_timer) {
        const { ref_id, ...timer } = data.active_timer;
        const prefix = data.exercise_executions.find((e) =>
          ref_id.startsWith(e.id + ':'),
        )?.id;
        return [
          key,
          {
            ...timer,
            ref_id: prefix
              ? alias(prefix) + ref_id.slice(prefix.length)
              : alias(ref_id),
          },
        ];
      }
      if (!Array.isArray(rows)) return [key, rows];
      return [
        key,
        rows.map((row) => ({
          ...row,
          ...('id' in row ? { id: alias(row.id) } : {}),
          ...('session_id' in row && typeof row.session_id === 'string'
            ? { session_id: alias(row.session_id) }
            : {}),
          ...('exercise_execution_id' in row
            ? { exercise_execution_id: alias(row.exercise_execution_id) }
            : {}),
        })),
      ];
    }),
  );
  // Process nested JSON separately so a name containing quotes cannot break it.
  // Aggregates reference the same workout sessions as the anonymized history.
  const aggregates = packet.agregados;
  const agregados = {
    ...aggregates,
    trocas_pontuais: aggregates.trocas_pontuais.map(row=>({...row,session_id:alias(row.session_id)})),
    exercicios: Object.fromEntries(Object.entries(aggregates.exercicios).map(([key,row])=>[key,{
      ...row,
      e1rm_sessoes_incluidas:row.e1rm_sessoes_incluidas.map(point=>({...point,session_id:alias(point.session_id)})),
    }])),
  };
  const name = profile?.nome.trim();
  const pattern =
    name && name.length >= 3
      ? new RegExp(
          '(?<![\\p{L}\\p{N}])' +
            name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
            '(?![\\p{L}\\p{N}])',
          'giu',
        )
      : null;
  function clean(key: string, value: unknown): unknown {
    if (typeof value !== 'string') return value;
    if (key === 'plan_json') return JSON.stringify(JSON.parse(value), clean);
    if (
      key === 'id' ||
      key.endsWith('_id') ||
      key.startsWith('data') ||
      key.endsWith('_at')
    )
      return value;
    const masked = value.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/gu, '[e-mail]');
    // Never replace clinical codes or units that happen to match a nickname.
    const freeText = /^(nome|nome_refeicao|objetivo_principal|preferencias_rotina|descricao|observacao|observacao_personalizada|motivo|note|nota_excecao_texto|message|label|text_prompt|error_message|equipamentos|substitution_reason|.*_markdown)$/;
    return pattern && freeText.test(key) ? masked.replace(pattern, '[perfil]') : masked;
  }
  return JSON.parse(
    JSON.stringify({ ...packet, agregados, dados_completos: anonymous }, clean),
  ) as unknown;
}
