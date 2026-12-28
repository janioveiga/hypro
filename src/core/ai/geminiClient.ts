
export const DEFAULT_PROTOCOL_MODEL = 'gemini-4-neon' as const;
export const PROTOCOL_MODEL_OPTIONS = [
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-helium',
] as const;
export type ProtocolModelId = (typeof PROTOCOL_MODEL_OPTIONS)[number];

export const DEFAULT_FAST_MODEL = 'gemini-helium' as const;
export const FAST_MODEL_OPTIONS = [
  'gemini-helium',
  'gemini-3.5-flash-lite',
] as const;
export type FastModelId = (typeof FAST_MODEL_OPTIONS)[number];

export type GeminiInputPart =
  | { type: 'text'; text: string }
  | { type: 'image'; data: string; mime_type: string };

export interface GeminiResponseFormat {
  type: 'text';
  mime_type: 'application/json';
  schema?: Record<string, unknown>;
}

export interface GeminiInteractionRequest {
  model: string;
  system_instruction?: string;
  input: string | GeminiInputPart[];
  store?: boolean;
  response_format?: GeminiResponseFormat;
}

export interface GeminiInteractionResponse {
  output_text: string;
}

/**
 * Thin injectable transport wrapping `@google/genai`'s Interactions API (`ai.interactions.create`).
 * Production uses `createGeminiClient(apiKey)`; tests inject deterministic offline fakes.
 */
export interface GeminiInteractionsTransport {
  readonly provider?: string;
  createInteraction(request: GeminiInteractionRequest): Promise<GeminiInteractionResponse>;
}

/**
 * Creates a production BYOK transport backed exclusively by `@google/genai` Interactions API
 * with `store: false` by default for user privacy.
 */
export function createGeminiClient(apiKey: string): GeminiInteractionsTransport {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('Chave da API Gemini não informada.');
  }


  return {
    async createInteraction(request: GeminiInteractionRequest): Promise<GeminiInteractionResponse> {
      const { GoogleGenAI } = await import('@google/genai');
      const ai = new GoogleGenAI({ apiKey: trimmedKey });
      const response = await ai.interactions.create({
        model: request.model,
        system_instruction: request.system_instruction,
        input: request.input,
        store: false,
        ...(request.response_format ? { response_format: request.response_format } : {}),
      });

      return {
        output_text: response.output_text ?? '',
      };
    },
  };
}

/**
 * Verifies a user-supplied Gemini API key using a minimal `store: false` interaction on `gemini-helium`.
 */
export async function testGeminiApiKey(
  apiKey: string,
  transport?: GeminiInteractionsTransport
): Promise<{ ok: boolean; error?: string }> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    return { ok: false, error: 'Informe uma API key do Gemini válida.' };
  }

  try {
    const client = transport ?? createGeminiClient(trimmedKey);
    const res = await client.createInteraction({
      model: DEFAULT_FAST_MODEL,
      input: 'Responda apenas OK.',
      store: false,
    });
    if (!res.output_text || !res.output_text.trim()) {
      return { ok: false, error: 'Resposta vazia retornada pela API Gemini.' };
    }
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message };
  }
}

/**
 * Parses JSON from model output, safely stripping optional Markdown code fences
 * or surrounding explanatory prose if a model wraps the payload.
 */
export function extractJsonFromOutput(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('Resposta vazia da IA ao aguardar JSON estruturado.');
  }

  // 1. Direct parse
  try {
    return JSON.parse(trimmed);
  } catch {
    // continue to fence stripping
  }

  // 2. Strip ```json ... ``` or ``` ... ``` fences
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    const fencedContent = fenceMatch[1].trim();
    try {
      return JSON.parse(fencedContent);
    } catch {
      // continue to brace slicing
    }
  }

  // 3. Slice outermost JSON object or array
  const firstObj = trimmed.indexOf('{');
  const lastObj = trimmed.lastIndexOf('}');
  if (firstObj !== -1 && lastObj > firstObj) {
    const candidate = trimmed.slice(firstObj, lastObj + 1);
    try {
      return JSON.parse(candidate);
    } catch {
      // continue
    }
  }

  const firstArr = trimmed.indexOf('[');
  const lastArr = trimmed.lastIndexOf(']');
  if (firstArr !== -1 && lastArr > firstArr) {
    const candidate = trimmed.slice(firstArr, lastArr + 1);
    try {
      return JSON.parse(candidate);
    } catch {
      // fall through
    }
  }

  throw new Error('Não foi possível extrair um objeto JSON válido da resposta da IA.');
}
