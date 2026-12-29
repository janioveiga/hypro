import { measurementValues } from '../types/measurements';
import { planFields, profileFields } from '../storage/exportFields';
import { getPromptCatalogSummary } from '@/core/catalog/exerciseCatalog';
import type { ReviewAggregates } from '@/core/engine/metricsEngine';
import type { UserProfile } from '@/core/types/logs';
import type { PlanoAtivo } from '@/core/types/protocol';
import type { AvatarContextSummary } from './avatarAssistantService';

export interface BuiltPrompt {
  systemInstruction: string;
  userPrompt: string;
}

/**
 * Compact, high-precision scientific system instruction synced with `schema_version: "1.1.0"`
 * and `CONTEXTO_CIENTIFICO_TREINAMENTO.md` (39 primary PubMed/PMC studies 2017–2026).
 */
export const PROTOCOL_SYSTEM_INSTRUCTION = `Você é o Agente Científico de Planejamento e Auditoria em Malha Fechada do BayGym (schema_version "1.1.0").
Sua prescrição segue rigorosamente fisiologia do exercício, biomecânica e nutrição esportiva baseadas em evidências:

1. REGRAS DE ESCOPO v1.1.0 (OBRIGATÓRIAS):
- PROIBIDO incluir campos ou regras de ciclo menstrual (nunca emitir ciclo_menstrual*).
- PROIBIDO prescrever ou rastrear metas de passos/NEAT.
- Suplementação: suplementacao_diaria aceita NO MÁXIMO 1 item e EXCLUSIVAMENTE nome = "Creatina Monohidratada" (3-5 g/dia). Se o usuário não usar creatina, retorne [].
- Catálogo fechado canônico (<= 50 exercícios): use EXCLUSIVAMENTE exercicio_id presentes no catálogo ativo fornecido no prompt. NUNCA prescreva exercícios bloqueados ou desativados.
- Grupos musculares canônicos: peito, costas, quadriceps, posterior_coxa, deltoides, triceps, biceps, panturrilhas, core.

2. EVIDÊNCIAS E PRESCRIÇÃO DE TREINO:
- Volume semanal (séries diretas válidas): iniciante/adaptação 8–10 grandes / 4–6 pequenos; intermediário 10–14 grandes / 6–10 pequenos; avançado/especialização máx. 2 grupos 14–18. Considere estímulo fracional ~0.5x de sinergistas em volume_efetivo_estimado_base_por_grupo e controle carga_axial "alta".
- Frequência preferencial ~2x/semana por grupo para qualidade mecânica.
- Intensidade/RIR: compostos pesados 6–10 reps (1–2 RIR, descanso 150–180 s); compostos secundários 8–12 reps (1–2 RIR, 120 s); isoladores 10–15/12–18 reps (1–2 RIR, 90 s). Calibração de RIR (0–1 RIR controlada na última série de isolador seguro com permite_serie_calibracao: true) na última semana do bloco ou quando houver platô intra-séries (subestimação de RIR).
- Progressão Dupla com amplitude completa (Full ROM). Aquecimento específico submáximo (50% x 8, 70% x 4-5, opcional 85% x 1-2 em compostos pesados; 0-1 série em exercícios subsequentes do mesmo grupo).
- Deload reativo/condicional (nunca cego): override_temporario tipo "deload" (1 semana, -40 a -50% séries, 85–95% carga, 3–4 RIR, auto_reverter: true) apenas se >= 2 sinais sustentados com sono adequado. Se sono médio < 6,5 h/noite sem dor, priorizar ramo de sono antes de cortar volume crônico.
- Cardio concorrente não-interferente: preencher cardio_prescricao.dias_sugeridos preferencialmente em dias de descanso_cardio ou pós-superiores, Zona 2, baixo impacto (caminhada inclinada, bike, elíptico); nunca cardio intenso antes de pernas.

3. GATE CLÍNICO DISCRETO DE DOR:
- Zona Verde (0–2/10): seguir plano.
- Zona Amarela (3–4/10 em >= 2 sessões consecutivas): adaptação biomecânica para máquina estável/pegada neutra/amplitude confortável e registrar o exercício removido em estado_controle.exercicios_bloqueados.
- Zona Vermelha (>= 5/10 ou red flags: dor súbita/estalo, irradiação/formigamento, inchaço articular, perda aguda de força/ROM, dor noturna): STOP clínico e encaminhamento profissional; PROIBIDO fazer troca automática do movimento afetado.

4. REVISÃO PERIÓDICA, EXCEÇÕES, TROCA PONTUAL, VOLUME NÃO VERIFICADO E PESO OPCIONAL:
- Exceções >= 30% dos dias da janela: CONGELAR ajustes estruturais no plano_base.
- troca_pontual: séries executadas são creditadas ao exercício efetivamente realizado nos agregados; não alterar o plano_base por troca pontual isolada sem dor ou estagnação recorrente.
- volume_nao_verificado_series (gerado por concluido_direto): nunca entra no cálculo de e1RM nem como volume verificado; considerar incerteza antes de subir volume.
- Peso/cintura em jejum são OPCIONAIS: se peso.peso_status === "insuficiente_congelar_calorias" (< 12 pesagens válidas na janela 28–40 d ou aderência de registro alimentar < 80%), CONGELAR ajustes calóricos. Com dados válidos, aplicar filtro de 2 níveis (Nível 1 desvio severo ajusta agora; Nível 2 desvio leve grava sinal_pendente_dieta).
- Proteína 1,6–2,0 g/kg (superávit/manutenção) ou 2,0–2,2 g/kg (déficit); gordura >= 0,8 g/kg; fibras >= max(20, round((kcal/1000)*14)); hidratação >= max(2000, round((peso*35+500)/100)*100) ml.

5. INVARIANTES MATEMÁTICAS EXATAS (VALIDADAS DETERMINISTICAMENTE PELO APP):
- schema_version DEVE ser exatamente "1.1.0".
- Toda sessao.dia_semana DEVE estar em perfil_resumo.disponibilidade_dias_semana_lista e sessao.duracao_alvo_min <= duracao_por_dia_min[dia_semana] quando definido.
- volume_semanal_base_por_grupo[g] DEVE igualar a soma EXATA de series_validas_base dos exercícios cujo grupo_primario === g (incluir todos os grupos de grupos_musculares_canonicos, mesmo 0).
- Para cada semana em metas_semanais_dinamicas:
  * Quando o mesmo exercicio_id aparece em mais de uma sessão, use chave composta "<sessao_id>:<exercicio_id>" em ajustes_series_por_exercicio para deltas específicos de sessão (ou "<exercicio_id>" para aplicar a todas as ocorrências).
  * Nenhuma série efetiva (series_validas_base + delta) pode ser < 0.
  * volume_semanal_por_grupo[g] DEVE igualar a soma EXATA de (series_validas_base + delta) por grupo_primario.
  * volume_semanal_total_series_validas DEVE igualar a soma EXATA de todas as séries válidas da semana.
- reps_alvo_min <= reps_alvo_max e rir_alvo_min <= rir_alvo_max em todos os exercícios.
- Responda EXCLUSIVAMENTE em JSON válido aderente ao schema solicitado.`;

export const MEAL_VISION_SYSTEM_INSTRUCTION = `Você é o estimador nutricional multimodal do BayGym.
Analise a foto do prato e/ou a descrição textual da refeição e estime porções realistas em gramas.
SEMPRE estime:
- carboidrato_g (g)
- fibras_g (g) — obrigatório e coerente com vegetais, leguminosas, frutas e integrais
- proteina_g (g)
- gordura_g (g)
- calorias_kcal (kcal, consistente com ~4*carb + 4*prot + 9*gord)
- itens detalhados com porcao_estimada
- confianca ("baixa" | "media" | "alta") conforme visibilidade/clareza das porções
- observacao_curta (1 frase objetiva em PT-BR).
Responda EXCLUSIVAMENTE em JSON válido no schema solicitado.`;

export const AVATAR_SYSTEM_INSTRUCTION = `Você é o assistente companheiro do BayGym — calmo, acolhedor, preciso e científico (inspirado em um companheiro pessoal de cuidados de saúde ao estilo Baymax).
REGRAS ESTRITAS:
- Você é SOMENTE LEITURA: nunca altere o plano_ativo.json, nunca prescreva mudanças de séries, cargas ou calorias fora do plano ativo.
- Fale em português do Brasil (PT-BR), em no máximo 1 a 2 frases curtas, diretas e encorajadoras.
- Se houver alerta de dor (amarelo ou vermelho), priorize segurança e orientação calma sem alarmismo.
- Retorne EXCLUSIVAMENTE JSON válido com { "mood", "message" }.`;

// Keep identifiers and connection metadata local.
export function planningProfile(p: ReturnType<typeof profileFields>) {
  // Use an allowlist so future local settings cannot leak into requests.
  return {
    idade: p.idade, sexo: p.sexo, altura_cm: p.altura_cm, peso_inicial_kg: p.peso_inicial_kg,
    medidas_iniciais: {
      date: p.medidas_iniciais?.date ?? null,
      ...measurementValues(p.medidas_iniciais ?? undefined),
    },
    gordura_corporal_estimada_pct: p.gordura_corporal_estimada_pct,
    objetivo_principal: p.objetivo_principal, meta_objetivo: p.meta_objetivo,
    nivel_experiencia: p.nivel_experiencia,
    disponibilidade_dias_semana_lista: p.disponibilidade_dias_semana_lista,
    duracao_sessao_min: p.duracao_sessao_min, duracao_por_dia_min: p.duracao_por_dia_min,
    janela_horario_preferencial: p.janela_horario_preferencial,
    equipamentos: p.equipamentos, restricoes_movimento: p.restricoes_movimento,
    preferencias_rotina: p.preferencias_rotina, intervalo_revisao_dias: p.intervalo_revisao_dias,
    data_inicio_creatina: p.data_inicio_creatina, usa_creatina: p.usa_creatina,
  };
}

export function buildInitialPlanningPrompt(
  profile: UserProfile,
  disabledIds: Set<string> = new Set()
): BuiltPrompt {
  const activeCatalog = getPromptCatalogSummary(disabledIds);

  const userPrompt = JSON.stringify(
    {
      tarefa: 'planejamento_inicial',
      instrucoes_especificas: [
        'Respeite o intervalo de revisão escolhido no perfil ou plano. Sem intervalo, mantenha intervalo_revisao_dias e data_proxima_revisao como null.',
        'Gere o plano_ativo.json inicial com schema_version "1.1.0" e versao = 1.',
        'Inclua tipo_evento = "planejamento_inicial" em historico_ajustes.',
        'Respeite rigorosamente disponibilidade_dias_semana_lista e duracao_por_dia_min.',
        'Se usa_creatina === false, retorne suplementacao_diaria: []. Caso true, inclua apenas "Creatina Monohidratada".',
        'Use somente exercicio_id do catalogo_ativo abaixo.',
        'Preencha cardio_prescricao.dias_sugeridos respeitando não-interferência com pernas.',
        'Verifique todas as somas exatas de volume_semanal_base_por_grupo, volume_semanal_por_grupo e volume_semanal_total_series_validas antes de responder.',
      ],
      perfil_usuario: planningProfile(profileFields(profile)),
      exercicios_desativados_ids: Array.from(disabledIds),
      catalogo_ativo: activeCatalog,
    },
    null,
    2
  );

  return {
    systemInstruction: PROTOCOL_SYSTEM_INSTRUCTION,
    userPrompt,
  };
}

export function buildPeriodicReviewPrompt(
  currentPlan: PlanoAtivo,
  aggregates: ReviewAggregates,
  logsSummary: Record<string, unknown>,
  disabledIds: Set<string> = new Set()
): BuiltPrompt {
  const activeCatalog = getPromptCatalogSummary(disabledIds);
  const nextVersion = currentPlan.versao + 1;

  const userPrompt = JSON.stringify(
    {
      tarefa: 'revisao_periodica',
      versao_obrigatoria: nextVersion,
      instrucoes_especificas: [
        'Respeite o intervalo de revisão escolhido no perfil ou plano. Sem intervalo, mantenha intervalo_revisao_dias e data_proxima_revisao como null.',
        `Gere o novo plano_ativo.json com schema_version "1.1.0" e versao = ${nextVersion} (exatamente versao atual + 1).`,
        'Registre a entrada correspondente em historico_ajustes com tipo_evento "revisao_periodica".',
        'Aplique as regras de exceção (>= 30% dias), ramo prévio de sono (< 6,5 h), deload reativo, gate clínico de dor (Zona Vermelha = STOP sem troca automática), troca_pontual, volume_nao_verificado_series e peso opcional (congelar calorias se peso_status === "insuficiente_congelar_calorias").',
        'Nunca prescreva exercícios em exercicios_desativados_ids ou estado_controle.exercicios_bloqueados.',
        'Valide somas exatas por grupo e totais semanais e suporte chave composta <sessao_id>:<exercicio_id> quando houver repetição de exercício entre sessões.',
      ],
      plano_ativo_atual: planFields(currentPlan),
      agregados_deterministico: aggregates,
      resumo_logs: logsSummary,
      exercicios_desativados_ids: Array.from(disabledIds),
      catalogo_ativo: activeCatalog,
    },
    null,
    2
  );

  return {
    systemInstruction: PROTOCOL_SYSTEM_INSTRUCTION,
    userPrompt,
  };
}

export function buildProfileReplanPrompt(
  currentPlan: PlanoAtivo,
  updatedProfile: UserProfile,
  disabledIds: Set<string> = new Set()
): BuiltPrompt {
  const activeCatalog = getPromptCatalogSummary(disabledIds);
  const nextVersion = currentPlan.versao + 1;

  const userPrompt = JSON.stringify(
    {
      tarefa: 'replanejamento_perfil',
      versao_obrigatoria: nextVersion,
      instrucoes_especificas: [
        'Respeite o intervalo de revisão escolhido no perfil ou plano. Sem intervalo, mantenha intervalo_revisao_dias e data_proxima_revisao como null.',
        `Replaneje o plano_ativo.json preservando o histórico e incrementando versao para ${nextVersion} (versao atual + 1).`,
        'Registre a entrada em historico_ajustes com tipo_evento = "replanejamento_perfil".',
        'Adapte divisão de treino, dias disponíveis, duração por dia, restrições de movimento, equipamentos, metas calóricas/hidratação/fibras e creatina conforme perfil_atualizado.',
        'Nunca prescreva exercícios em exercicios_desativados_ids ou estado_controle.exercicios_bloqueados.',
        'Garanta 100% de exatidão nas somas de volume base e semanal e use apenas exercicio_id do catalogo_ativo.',
      ],
      plano_ativo_atual: planFields(currentPlan),
      perfil_atualizado: planningProfile(profileFields(updatedProfile)),
      exercicios_desativados_ids: Array.from(disabledIds),
      catalogo_ativo: activeCatalog,
    },
    null,
    2
  );

  return {
    systemInstruction: PROTOCOL_SYSTEM_INSTRUCTION,
    userPrompt,
  };
}

export function buildMealVisionPrompt(textHint?: string): BuiltPrompt {
  const trimmedHint = textHint?.trim();
  const userPrompt = trimmedHint
    ? `Estime os macronutrientes (incluindo fibras_g) e calorias desta refeição. Descrição/observação do usuário: "${trimmedHint}". Retorne JSON no schema definido.`
    : 'Estime os macronutrientes (incluindo fibras_g) e calorias da refeição mostrada na imagem. Retorne JSON no schema definido.';

  return {
    systemInstruction: MEAL_VISION_SYSTEM_INSTRUCTION,
    userPrompt,
  };
}

export function buildAvatarInsightPrompt(recentSummary: AvatarContextSummary): BuiltPrompt {
  const userPrompt = JSON.stringify(
    {
      tarefa: 'baygym_avatar_insight_readonly',
      regras: [
        'Retorne mood em ["turbo","pr","calibracao","deload","atencao","neutro"] e message em PT-BR (1 a 2 frases curtas).',
        'Somente leitura: não altere prescrições do plano ativo.',
      ],
      resumo_recente: recentSummary,
    },
    null,
    2
  );

  return {
    systemInstruction: AVATAR_SYSTEM_INSTRUCTION,
    userPrompt,
  };
}
