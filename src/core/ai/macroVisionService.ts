import Ajv2020 from 'ajv/dist/2020';
import type { HyproRepository } from '@/core/storage/types';
import type { MealFoodItem, MealLog, PendingAiQueueItem } from '@/core/types/logs';
import {
  DEFAULT_FAST_MODEL,
  extractJsonFromOutput,
  type GeminiInputPart,
  type GeminiInteractionsTransport,
} from './geminiClient';
import { buildMealVisionPrompt } from './prompts';

export interface MealEstimationResult {
  origin: 'foto_gemini' | 'texto_gemini' | 'foto_ia' | 'texto_ia';
  nome_refeicao: string;
  itens: MealFoodItem[];
  carboidrato_g: number;
  fibras_g: number;
  proteina_g: number;
  gordura_g: number;
  calorias_kcal: number;
  confianca: 'baixa' | 'media' | 'alta';
  observacao_curta: string;
}

export interface EstimateMealParams {
  imageBase64?: string;
  mimeType?: string;
  textDescription?: string;
  transport: GeminiInteractionsTransport;
  model?: string;
}

export interface ProcessPendingMealQueueParams {
  repo: HyproRepository;
  transport: GeminiInteractionsTransport;
  model?: string;
}

const MEAL_ESTIMATION_SCHEMA: Record<string, unknown> = {
  type: 'object',
  required: [
    'nome_refeicao',
    'itens',
    'carboidrato_g',
    'fibras_g',
    'proteina_g',
    'gordura_g',
    'calorias_kcal',
    'confianca',
    'observacao_curta',
  ],
  properties: {
    nome_refeicao: { type: 'string' },
    itens: {
      type: 'array',
      items: {
        type: 'object',
        required: [
          'nome',
          'porcao_estimada',
          'carboidrato_g',
          'fibras_g',
          'proteina_g',
          'gordura_g',
          'calorias_kcal',
        ],
        properties: {
          nome: { type: 'string' },
          porcao_estimada: { type: 'string' },
          carboidrato_g: { type: 'number', minimum: 0 },
          fibras_g: { type: 'number', minimum: 0 },
          proteina_g: { type: 'number', minimum: 0 },
          gordura_g: { type: 'number', minimum: 0 },
          calorias_kcal: { type: 'number', minimum: 0 },
        },
      },
    },
    carboidrato_g: { type: 'number', minimum: 0 },
    fibras_g: { type: 'number', minimum: 0 },
    proteina_g: { type: 'number', minimum: 0 },
    gordura_g: { type: 'number', minimum: 0 },
    calorias_kcal: { type: 'number', minimum: 0 },
    confianca: { type: 'string', enum: ['baixa', 'media', 'alta'] },
    observacao_curta: { type: 'string' },
  },
};

const compileMealValidator = () => new Ajv2020().compile(MEAL_ESTIMATION_SCHEMA);
let validator: ReturnType<typeof compileMealValidator> | undefined;

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function stripDataUriPrefix(raw: string): { base64: string; inferredMimeType?: string } {
  const match = raw.match(/^data:([^;]+);base64,(.+)$/s);
  if (match) {
    return { inferredMimeType: match[1], base64: match[2].trim() };
  }
  return { base64: raw.trim() };
}

function toSafeNumber(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 10) / 10;
}

function normalizeFoodItems(raw: unknown): MealFoodItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => ({
      nome: typeof item.nome === 'string' && item.nome.trim() ? item.nome.trim() : 'Item alimentar',
      porcao_estimada:
        typeof item.porcao_estimada === 'string' && item.porcao_estimada.trim()
          ? item.porcao_estimada.trim()
          : '1 porção',
      carboidrato_g: toSafeNumber(item.carboidrato_g),
      fibras_g: toSafeNumber(item.fibras_g),
      proteina_g: toSafeNumber(item.proteina_g),
      gordura_g: toSafeNumber(item.gordura_g),
      calorias_kcal: Math.round(toSafeNumber(item.calorias_kcal)),
    }));
}

function normalizeConfidence(value: unknown): 'baixa' | 'media' | 'alta' {
  if (value === 'baixa' || value === 'media' || value === 'alta') {
    return value;
  }
  return 'media';
}

/**
 * Estimates macronutrients (including `fibras_g`) and calories from a meal photo and/or text
 * description using `gemini-helium` (default) via the Interactions API (`store: false`).
 */
export async function estimateMealFromPhotoOrText(
  params: EstimateMealParams
): Promise<MealEstimationResult> {
  const hasImage = Boolean(params.imageBase64 && params.imageBase64.trim().length > 0);
  const hasText = Boolean(params.textDescription && params.textDescription.trim().length > 0);

  if (!hasImage && !hasText) {
    throw new Error('Forneça uma foto ou descrição textual da refeição para estimar os macros.');
  }

  const { systemInstruction, userPrompt } = buildMealVisionPrompt(params.textDescription);
  const inputParts: GeminiInputPart[] = [];

  if (hasImage && params.imageBase64) {
    const stripped = stripDataUriPrefix(params.imageBase64);
    inputParts.push({
      type: 'image',
      data: stripped.base64,
      mime_type: params.mimeType ?? stripped.inferredMimeType ?? 'image/jpeg',
    });
  }

  inputParts.push({
    type: 'text',
    text: userPrompt,
  });

  const response = await params.transport.createInteraction({
    model: params.model ?? DEFAULT_FAST_MODEL,
    system_instruction: systemInstruction,
    input: inputParts,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: MEAL_ESTIMATION_SCHEMA,
    },
  });

  const parsed = extractJsonFromOutput(response.output_text);
  const validMeal = validator ??= compileMealValidator();
  if (!validMeal(parsed)) {
    throw new Error('Resposta de estimativa nutricional inválida.');
  }
  const obj = parsed as Record<string, unknown>;

  const carboidrato_g = toSafeNumber(obj.carboidrato_g);
  const fibras_g = toSafeNumber(obj.fibras_g);
  const proteina_g = toSafeNumber(obj.proteina_g);
  const gordura_g = toSafeNumber(obj.gordura_g);
  const rawKcal = Math.round(toSafeNumber(obj.calorias_kcal));
  const calorias_kcal =
    rawKcal > 0 ? rawKcal : Math.round(carboidrato_g * 4 + proteina_g * 4 + gordura_g * 9);

  const google = !params.transport.provider || params.transport.provider === 'gemini';
  return {
    origin: hasImage ? (google ? 'foto_gemini' : 'foto_ia') : (google ? 'texto_gemini' : 'texto_ia'),
    nome_refeicao:
      typeof obj.nome_refeicao === 'string' && obj.nome_refeicao.trim()
        ? obj.nome_refeicao.trim()
        : 'Refeição Estimada',
    itens: normalizeFoodItems(obj.itens),
    carboidrato_g,
    fibras_g,
    proteina_g,
    gordura_g,
    calorias_kcal,
    confianca: normalizeConfidence(obj.confianca),
    observacao_curta:
      typeof obj.observacao_curta === 'string' ? obj.observacao_curta.trim() : '',
  };
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

async function blobToRawBase64(file: Blob): Promise<string> {
  if (typeof file.arrayBuffer === 'function') {
    const buffer = await file.arrayBuffer();
    return arrayBufferToBase64(buffer);
  }
  if (typeof FileReader !== 'undefined') {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        resolve(stripDataUriPrefix(result).base64);
      };
      reader.onerror = () => reject(reader.error ?? new Error('Falha ao ler arquivo de imagem.'));
      reader.readAsDataURL(file);
    });
  }
  throw new Error('Ambiente sem suporte para leitura de Blob.');
}

/**
 * Browser canvas helper that resizes an image to `maxDim` (default 1024px) and re-encodes
 * as JPEG (`quality` default 0.8), falling back safely to raw base64 in headless/test runtimes.
 */
export async function compressImageToJpegBase64(
  file: Blob,
  maxDim = 1024,
  quality = 0.8
): Promise<{ base64: string; mimeType: string }> {
  try {
    if (
      typeof document !== 'undefined' &&
      typeof createImageBitmap === 'function'
    ) {
      const bitmap = await createImageBitmap(file);
      try {
        const largest = Math.max(bitmap.width, bitmap.height);
        const scale = largest > maxDim ? maxDim / largest : 1;
        const targetW = Math.max(1, Math.round(bitmap.width * scale));
        const targetH = Math.max(1, Math.round(bitmap.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, targetW, targetH);
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          if (dataUrl.startsWith('data:image/jpeg;base64,')) {
            return {
              base64: stripDataUriPrefix(dataUrl).base64,
              mimeType: 'image/jpeg',
            };
          }
        }
      } finally {
        if (typeof bitmap.close === 'function') {
          bitmap.close();
        }
      }
    }
  } catch {
    // Fall back safely when Canvas / createImageBitmap is unavailable (e.g. jsdom or restricted WebView)
  }

  const fallbackBase64 = await blobToRawBase64(file);
  const rawMime = typeof file.type === 'string' && /^image\/[a-z0-9.+-]+$/i.test(file.type)
    ? file.type
    : 'image/jpeg';
  return {
    base64: fallbackBase64,
    mimeType: rawMime,
  };
}

/**
 * Enqueues a meal photo or text prompt locally when offline so it can be processed
 * automatically once connectivity returns.
 */
export async function queueOfflineMealEstimation(
  repo: HyproRepository,
  item: Omit<PendingAiQueueItem, 'id' | 'status' | 'error_message' | 'created_at'>
): Promise<PendingAiQueueItem> {
  const record: PendingAiQueueItem = {
    ...item,
    id: generateId('aiq'),
    status: 'pending',
    error_message: null,
    created_at: new Date().toISOString(),
  };

  await repo.enqueuePendingAiItem(record);
  return record;
}

/**
 * Processes pending/failed offline meal queue items via the active provider, persists resulting `MealLog`
 * entries, and clears processed items from the queue.
 */
export function processPendingMealQueue(params: ProcessPendingMealQueueParams) {
  const running = activeQueues.get(params.repo);
  if (running) return running;
  const job = drainQueue(params).finally(() => activeQueues.delete(params.repo));
  activeQueues.set(params.repo, job);
  return job;
}

const activeQueues = new WeakMap<HyproRepository, Promise<{ processed: number; failed: number }>>();

async function drainQueue(
  params: ProcessPendingMealQueueParams
): Promise<{ processed: number; failed: number }> {
  const queue = await params.repo.getPendingAiQueue();
  let processed = 0;
  let failed = 0;

  for (const item of queue) {
    // A crash may have left the meal committed but the queue item unacknowledged.
    const mealId = 'meal_' + item.id;
    if (item.status !== 'pending' && (await params.repo.getMealLogs(item.target_date, item.target_date)).some(m => m.id === mealId)) {
      await params.repo.removePendingAiItem(item.id);
      processed++;
      continue;
    }

    await params.repo.updatePendingAiItem({
      ...item,
      status: 'processing',
      error_message: null,
    });

    try {
      const estimation = await estimateMealFromPhotoOrText({
        imageBase64: item.image_base64 ?? undefined,
        mimeType: item.mime_type ?? undefined,
        textDescription: item.text_prompt ?? undefined,
        transport: params.transport,
        model: params.model,
      });

      const mealLog: MealLog = {
        id: mealId,
        date: item.target_date,
        logged_at: new Date().toISOString(),
        nome_refeicao: estimation.nome_refeicao,
        carboidrato_g: estimation.carboidrato_g,
        fibras_g: estimation.fibras_g,
        proteina_g: estimation.proteina_g,
        gordura_g: estimation.gordura_g,
        calorias_kcal: estimation.calorias_kcal,
        origem_registro: estimation.origin,
        confianca_ia: estimation.confianca,
        itens: estimation.itens,
        observacao_curta: estimation.observacao_curta || null,
      };

      await params.repo.saveMealLog(mealLog);
      await params.repo.removePendingAiItem(item.id);
      processed += 1;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await params.repo.updatePendingAiItem({
        ...item,
        status: 'failed',
        error_message: message,
      });
      failed += 1;
    }
  }

  return { processed, failed };
}
