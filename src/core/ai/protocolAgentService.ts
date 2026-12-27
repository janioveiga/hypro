import planSchema from '@/schemas/plano_ativo.schema.json';
import type { ReviewAggregates } from '@/core/engine/metricsEngine';
import { validatePlanoAtivo } from '@/core/engine/schemaValidator';
import type { UserProfile } from '@/core/types/logs';
import type { PlanoAtivo } from '@/core/types/protocol';
import {
  DEFAULT_PROTOCOL_MODEL,
  extractJsonFromOutput,
  type GeminiInteractionsTransport,
} from './geminiClient';
import {
  buildInitialPlanningPrompt,
  buildPeriodicReviewPrompt,
  buildProfileReplanPrompt,
} from './prompts';

export const MAX_PROTOCOL_REPAIR_ATTEMPTS = 2;

export class ProtocolValidationError extends Error {
  readonly validationErrors: string[];
  readonly attempts: number;
  readonly rawOutput?: unknown;

  constructor(message: string, validationErrors: string[], attempts: number, rawOutput?: unknown) {
    super(message);
    this.name = 'ProtocolValidationError';
    this.validationErrors = validationErrors;
    this.attempts = attempts;
    this.rawOutput = rawOutput;
  }
}

export interface GenerateInitialProtocolParams {
  profile: UserProfile;
  transport: GeminiInteractionsTransport;
  model?: string;
  disabledExerciseIds?: Set<string>;
}

export interface GenerateInitialProtocolResult {
  plan: PlanoAtivo;
  summaryMarkdown: string;
  repairAttempts: number;
}

export interface RunPeriodicReviewParams {
  currentPlan: PlanoAtivo;
  aggregates: ReviewAggregates;
  logsSummary: Record<string, unknown>;
  transport: GeminiInteractionsTransport;
  model?: string;
  disabledExerciseIds?: Set<string>;
}

export interface RunPeriodicReviewResult {
  plan: PlanoAtivo;
  reportMarkdown: string;
  summaryDiffMarkdown: string;
  repairAttempts: number;
}

export interface ReplanFromProfileParams {
  currentPlan: PlanoAtivo;
  updatedProfile: UserProfile;
  transport: GeminiInteractionsTransport;
  model?: string;
  disabledExerciseIds?: Set<string>;
}

export interface ReplanFromProfileResult {
  plan: PlanoAtivo;
  summaryDiffMarkdown: string;
  repairAttempts: number;
}

/**
 * Strips JSON Schema meta-keywords (`$schema`, `$id`) so the embedded schema works smoothly
 * inside Gemini Structured Outputs `response_format.schema`.
 */
function buildCleanPlanSchema(): Record<string, unknown> {
  const clone = structuredClone(planSchema) as Record<string, unknown>;
  delete clone.$schema;
  delete clone.$id;
  return clone;
}

const CLEAN_PLAN_SCHEMA = buildCleanPlanSchema();

const INITIAL_PROTOCOL_RESPONSE_SCHEMA: Record<string, unknown> = {
  type: 'object',
  required: ['plano_ativo', 'resumo_executivo_markdown'],
  properties: {
    plano_ativo: CLEAN_PLAN_SCHEMA,
    resumo_executivo_markdown: { type: 'string' },
  },
};

const PERIODIC_REVIEW_RESPONSE_SCHEMA: Record<string, unknown> = {
  type: 'object',
  required: ['plano_ativo', 'relatorio_tecnico_markdown', 'resumo_diferencas_markdown'],
  properties: {
    plano_ativo: CLEAN_PLAN_SCHEMA,
    relatorio_tecnico_markdown: { type: 'string' },
    resumo_diferencas_markdown: { type: 'string' },
  },
};

const PROFILE_REPLAN_RESPONSE_SCHEMA: Record<string, unknown> = {
  type: 'object',
  required: ['plano_ativo', 'resumo_diferencas_markdown'],
  properties: {
    plano_ativo: CLEAN_PLAN_SCHEMA,
    resumo_diferencas_markdown: { type: 'string' },
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

interface VerifiedEnvelope {
  plan: PlanoAtivo;
  envelope: Record<string, unknown>;
  repairAttempts: number;
}

async function runValidatedProtocolLoop(params: {
  taskName: string;
  systemInstruction: string;
  userPrompt: string;
  responseSchema: Record<string, unknown>;
  transport: GeminiInteractionsTransport;
  model: string;
  disabledExerciseIds?: Set<string>;
  expectedVersion?: number;
  frozenCalories?: number;
}): Promise<VerifiedEnvelope> {
  let currentInput = params.userPrompt;
  let lastErrors: string[] = [];
  let lastRawOutput: unknown = undefined;

  for (let attempt = 0; attempt <= MAX_PROTOCOL_REPAIR_ATTEMPTS; attempt += 1) {
    const response = await params.transport.createInteraction({
      model: params.model,
      system_instruction: params.systemInstruction,
      input: currentInput,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: params.responseSchema,
      },
    });

    const errors: string[] = [];
    let parsed: unknown;
    try {
      parsed = extractJsonFromOutput(response.output_text);
      lastRawOutput = parsed;
    } catch (err) {
      errors.push(`Erro ao interpretar JSON: ${err instanceof Error ? err.message : String(err)}`);
    }

    let envelope: Record<string, unknown> = {};
    let rawPlan: unknown = undefined;

    if (errors.length === 0) {
      if (!isRecord(parsed)) {
        errors.push('A resposta JSON deve ser um objeto contendo "plano_ativo".');
      } else if ('plano_ativo' in parsed) {
        envelope = parsed;
        rawPlan = parsed.plano_ativo;
      } else if ('schema_version' in parsed && 'mesociclo_ativo' in parsed) {
        envelope = { plano_ativo: parsed };
        rawPlan = parsed;
      } else {
        errors.push('Campo obrigatório "plano_ativo" ausente na resposta JSON.');
      }
    }

    if (errors.length === 0) {
      const validation = validatePlanoAtivo(rawPlan, {
        enforceCatalog: true,
        disabledExerciseIds: params.disabledExerciseIds,
      });

      if (!validation.valid) {
        errors.push(...validation.errors);
      }

      if (
        params.expectedVersion !== undefined &&
        isRecord(rawPlan) &&
        rawPlan.versao !== params.expectedVersion
      ) {
        errors.push(
          `Campo "versao" inválido: esperado ${params.expectedVersion}, recebido ${String(rawPlan.versao)}.`
        );
      }

      if (validation.plan && params.frozenCalories !== undefined &&
          validation.plan.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria.calorias_kcal !== params.frozenCalories) {
        errors.push(`Pesagens insuficientes. Mantenha calorias_kcal em ${params.frozenCalories}.`);
      }

      if (errors.length === 0 && validation.plan) {
        return {
          plan: validation.plan,
          envelope,
          repairAttempts: attempt,
        };
      }
    }

    lastErrors = errors;

    if (attempt < MAX_PROTOCOL_REPAIR_ATTEMPTS) {
      const compactPrevious =
        response.output_text.length > 24000
          ? `${response.output_text.slice(0, 24000)}...[truncado]`
          : response.output_text;

      currentInput = [
        `CORREÇÃO OBRIGATÓRIA (${params.taskName} — tentativa de reparo ${attempt + 1}/${MAX_PROTOCOL_REPAIR_ATTEMPTS}):`,
        'O JSON anterior falhou na validação determinística local do BayGym. Corrija TODOS os erros listados abaixo e retorne o objeto JSON completo corrigido no mesmo schema.',
        '',
        'ERROS EXATOS DE VALIDAÇÃO:',
        ...errors.map((e, i) => `${i + 1}. ${e}`),
        '',
        'SAÍDA ANTERIOR INVÁLIDA:',
        compactPrevious,
        '',
        'CONTEXTO ORIGINAL:',
        params.userPrompt,
      ].join('\n');
    }
  }

  throw new ProtocolValidationError(
    `Falha na validação do plano (${params.taskName}) após ${MAX_PROTOCOL_REPAIR_ATTEMPTS} tentativas de auto-reparo: ${lastErrors.join(' | ')}`,
    lastErrors,
    MAX_PROTOCOL_REPAIR_ATTEMPTS + 1,
    lastRawOutput
  );
}

/**
 * Generates an initial v1.1.0 `PlanoAtivo` from a user profile with local schema + domain
 * validation and up to 2 automatic repair retries.
 */
export async function generateInitialProtocol(
  params: GenerateInitialProtocolParams
): Promise<GenerateInitialProtocolResult> {
  const { systemInstruction, userPrompt } = buildInitialPlanningPrompt(
    params.profile,
    params.disabledExerciseIds
  );

  const verified = await runValidatedProtocolLoop({
    taskName: 'planejamento_inicial',
    systemInstruction,
    userPrompt,
    responseSchema: INITIAL_PROTOCOL_RESPONSE_SCHEMA,
    transport: params.transport,
    model: params.model ?? DEFAULT_PROTOCOL_MODEL,
    disabledExerciseIds: params.disabledExerciseIds,
    expectedVersion: 1,
  });

  const summaryMarkdown =
    typeof verified.envelope.resumo_executivo_markdown === 'string' &&
    verified.envelope.resumo_executivo_markdown.trim().length > 0
      ? verified.envelope.resumo_executivo_markdown.trim()
      : 'Plano inicial gerado e validado com sucesso.';

  return {
    plan: verified.plan,
    summaryMarkdown,
    repairAttempts: verified.repairAttempts,
  };
}

/**
 * Runs the closed-loop periodic review (default 20 days), enforcing `versao === currentPlan.versao + 1`,
 * closed catalog compliance, disabled exercises, exact volume sums, and up to 2 auto-repair retries.
 */
export async function runPeriodicReview(
  params: RunPeriodicReviewParams
): Promise<RunPeriodicReviewResult> {
  const { systemInstruction, userPrompt } = buildPeriodicReviewPrompt(
    params.currentPlan,
    params.aggregates,
    params.logsSummary,
    params.disabledExerciseIds
  );

  const verified = await runValidatedProtocolLoop({
    taskName: 'revisao_periodica',
    frozenCalories: params.aggregates.peso.peso_status === 'insuficiente_congelar_calorias'
      ? params.currentPlan.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria.calorias_kcal
      : undefined,
    systemInstruction,
    userPrompt,
    responseSchema: PERIODIC_REVIEW_RESPONSE_SCHEMA,
    transport: params.transport,
    model: params.model ?? DEFAULT_PROTOCOL_MODEL,
    disabledExerciseIds: params.disabledExerciseIds,
    expectedVersion: params.currentPlan.versao + 1,
  });

  const reportMarkdown =
    typeof verified.envelope.relatorio_tecnico_markdown === 'string' &&
    verified.envelope.relatorio_tecnico_markdown.trim().length > 0
      ? verified.envelope.relatorio_tecnico_markdown.trim()
      : 'Revisão periódica concluída e validada.';

  const summaryDiffMarkdown =
    typeof verified.envelope.resumo_diferencas_markdown === 'string' &&
    verified.envelope.resumo_diferencas_markdown.trim().length > 0
      ? verified.envelope.resumo_diferencas_markdown.trim()
      : 'Plano atualizado para a próxima versão.';

  return {
    plan: verified.plan,
    reportMarkdown,
    summaryDiffMarkdown,
    repairAttempts: verified.repairAttempts,
  };
}

/**
 * Replans the active protocol after a significant user profile change (`replanejamento_perfil`),
 * enforcing `versao === currentPlan.versao + 1` and up to 2 auto-repair retries.
 */
export async function replanFromProfile(
  params: ReplanFromProfileParams
): Promise<ReplanFromProfileResult> {
  const { systemInstruction, userPrompt } = buildProfileReplanPrompt(
    params.currentPlan,
    params.updatedProfile,
    params.disabledExerciseIds
  );

  const verified = await runValidatedProtocolLoop({
    taskName: 'replanejamento_perfil',
    systemInstruction,
    userPrompt,
    responseSchema: PROFILE_REPLAN_RESPONSE_SCHEMA,
    transport: params.transport,
    model: params.model ?? DEFAULT_PROTOCOL_MODEL,
    disabledExerciseIds: params.disabledExerciseIds,
    expectedVersion: params.currentPlan.versao + 1,
  });

  const summaryDiffMarkdown =
    typeof verified.envelope.resumo_diferencas_markdown === 'string' &&
    verified.envelope.resumo_diferencas_markdown.trim().length > 0
      ? verified.envelope.resumo_diferencas_markdown.trim()
      : 'Protocolo replanejado conforme o perfil atualizado.';

  return {
    plan: verified.plan,
    summaryDiffMarkdown,
    repairAttempts: verified.repairAttempts,
  };
}
