import type { AvatarInsight } from '@/core/types/logs';
import {
  DEFAULT_FAST_MODEL,
  extractJsonFromOutput,
  type GeminiInteractionsTransport,
} from './geminiClient';
import { buildAvatarInsightPrompt } from './prompts';

export interface AvatarContextSummary {
  userName?: string;
  dateIso: string;
  streakDays: number;
  level: number;
  recentWorkoutAdherencePct?: number | null;
  lastSetProximityScore?: number | null;
  prAchievedRecently?: boolean;
  prExerciseName?: string | null;
  isDeloadActive?: boolean;
  calibracaoRirPendente?: boolean;
  painAlertZone?: 'verde' | 'amarelo' | 'vermelho';
  painExerciseName?: string | null;
  averageSleepHours7d?: number | null;
  hydrationPctToday?: number | null;
  proteinPctToday?: number | null;
  daysUntilNextReview?: number | null;
  fatigueMedian1to5?: number | null;
}

export interface GenerateAvatarInsightParams {
  summary: AvatarContextSummary;
  transport: GeminiInteractionsTransport;
  model?: string;
}

const VALID_MOODS: ReadonlySet<AvatarInsight['mood']> = new Set([
  'turbo',
  'pr',
  'calibracao',
  'deload',
  'atencao',
  'neutro',
]);

const AVATAR_INSIGHT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  required: ['mood', 'message'],
  properties: {
    mood: {
      type: 'string',
      enum: ['turbo', 'pr', 'calibracao', 'deload', 'atencao', 'neutro'],
    },
    message: { type: 'string' },
  },
};

function generateInsightId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function greetingPrefix(userName?: string): string {
  const clean = userName?.trim();
  return clean ? `${clean}, ` : '';
}

/**
 * 100% offline, strictly read-only deterministic BayGym companion insight generator.
 * Never mutates `plano_ativo.json` or repository state.
 */
export function buildLocalDeterministicInsight(summary: AvatarContextSummary): AvatarInsight {
  const createdAt = new Date().toISOString();
  const prefix = greetingPrefix(summary.userName);

  // 1. Clinical Red Zone (highest priority — calm safety focus, never auto-swap)
  if (summary.painAlertZone === 'vermelho') {
    const exText = summary.painExerciseName ? ` em ${summary.painExerciseName}` : '';
    return {
      id: generateInsightId('av_local'),
      created_at: createdAt,
      source: 'local',
      mood: 'atencao',
      message: `${prefix}percebi um sinal de alerta${exText}. Interrompa esse movimento com calma e considere uma avaliação profissional antes de retomá-lo.`,
    };
  }

  // 2. Clinical Yellow Zone
  if (summary.painAlertZone === 'amarelo') {
    const exText = summary.painExerciseName ? ` em ${summary.painExerciseName}` : '';
    return {
      id: generateInsightId('av_local'),
      created_at: createdAt,
      source: 'local',
      mood: 'atencao',
      message: `${prefix}notamos desconforto persistente${exText}. Vale ajustar a amplitude ou optar por uma máquina mais estável na próxima sessão.`,
    };
  }

  // 3. Active Deload
  if (summary.isDeloadActive) {
    return {
      id: generateInsightId('av_local'),
      created_at: createdAt,
      source: 'local',
      mood: 'deload',
      message: `${prefix}semana de deload ativa para dissipar fadiga sem perder massa muscular. Mantenha técnica limpa com 3–4 RIR e priorize o sono.`,
    };
  }

  // 4. Recent PR / Progression
  if (summary.prAchievedRecently) {
    const exText = summary.prExerciseName ? ` em ${summary.prExerciseName}` : '';
    return {
      id: generateInsightId('av_local'),
      created_at: createdAt,
      source: 'local',
      mood: 'pr',
      message: `${prefix}excelente progressão${exText}! Sua consistência está rendendo força limpa — hidrate-se bem para consolidar a adaptação.`,
    };
  }

  // 5. Pending RIR calibration
  if (summary.calibracaoRirPendente) {
    return {
      id: generateInsightId('av_local'),
      created_at: createdAt,
      source: 'local',
      mood: 'calibracao',
      message: `${prefix}hora de calibrar sua percepção de RIR na última série de um isolador seguro (0–1 RIR controlado). Isso mantém suas cargas precisas.`,
    };
  }

  // 6. Low sleep alert (< 6.5 h)
  if (typeof summary.averageSleepHours7d === 'number' && summary.averageSleepHours7d < 6.5) {
    return {
      id: generateInsightId('av_local'),
      created_at: createdAt,
      source: 'local',
      mood: 'atencao',
      message: `${prefix}sua média recente de sono está em ${summary.averageSleepHours7d.toFixed(1)} h. Dormir um pouco mais hoje vai proteger sua recuperação e força.`,
    };
  }

  // 7. High precision / active streak ("turbo")
  if (
    summary.streakDays >= 5 ||
    (typeof summary.lastSetProximityScore === 'number' && summary.lastSetProximityScore >= 85)
  ) {
    return {
      id: generateInsightId('av_local'),
      created_at: createdAt,
      source: 'local',
      mood: 'turbo',
      message: `${prefix}ritmo excelente com ${summary.streakDays} dias de sequência no nível ${summary.level}! Continue respeitando os intervalos e a amplitude completa.`,
    };
  }

  // 8. Neutral friendly companion check-in
  const reviewHint =
    typeof summary.daysUntilNextReview === 'number' && summary.daysUntilNextReview <= 3
      ? ` Faltam ${Math.max(0, summary.daysUntilNextReview)} dias para sua próxima revisão científica.`
      : '';

  return {
    id: generateInsightId('av_local'),
    created_at: createdAt,
    source: 'local',
    mood: 'neutro',
    message: `${prefix}olá, eu sou seu companheiro BayGym. Vamos manter o foco em séries limpas, proteína em dia e boa hidratação hoje.${reviewHint}`,
  };
}

/**
 * Generates a read-only BayGym companion insight via `gemini-helium` (`store: false`).
 * Strictly read-only: accepts only `AvatarContextSummary` and never mutates `plano_ativo.json`.
 */
export async function generateAvatarInsight(
  params: GenerateAvatarInsightParams
): Promise<AvatarInsight> {
  const { systemInstruction, userPrompt } = buildAvatarInsightPrompt(params.summary);

  const response = await params.transport.createInteraction({
    model: params.model ?? DEFAULT_FAST_MODEL,
    system_instruction: systemInstruction,
    input: userPrompt,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: AVATAR_INSIGHT_SCHEMA,
    },
  });

  const parsed = extractJsonFromOutput(response.output_text);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Resposta inválida do assistente BayGym.');
  }

  const obj = parsed as Record<string, unknown>;
  const mood: AvatarInsight['mood'] =
    typeof obj.mood === 'string' && VALID_MOODS.has(obj.mood as AvatarInsight['mood'])
      ? (obj.mood as AvatarInsight['mood'])
      : 'neutro';

  const message =
    typeof obj.message === 'string' && obj.message.trim().length > 0
      ? obj.message.trim()
      : buildLocalDeterministicInsight(params.summary).message;

  return {
    id: generateInsightId('av_gemini'),
    created_at: new Date().toISOString(),
    source: 'gemini',
    mood,
    message,
  };
}
