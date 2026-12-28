import {
  createGeminiClient,
  DEFAULT_FAST_MODEL,
  DEFAULT_PROTOCOL_MODEL,
  extractJsonFromOutput,
  type GeminiInteractionRequest,
  type GeminiInteractionsTransport,
} from "./geminiClient";
import type { UserProfile } from "../types/logs";

export const formats = {
  gemini: ["Google Gemini", ""],
  chat: ["Chat Completions", "https://api.openai.com/v1/chat/completions"],
  responses: ["OpenAI Responses", "https://api.openai.com/v1/responses"],
  anthropic: ["Anthropic Messages", "https://api.anthropic.com/v1/messages"],
} as const;
export type Format = keyof typeof formats;
export interface Configuration {
  provider: Format;
  endpoint: string;
  protocolModel: string;
  fastModel: string;
}
export function preset(
  provider: Format,
  profile?: UserProfile | null,
): Configuration {
  return {
    provider,
    endpoint: formats[provider][1],
    protocolModel:
      provider === "gemini"
        ? profile?.modelo_agente_protocolo || DEFAULT_PROTOCOL_MODEL
        : "",
    fastModel:
      provider === "gemini"
        ? profile?.modelo_assistente_rapido || DEFAULT_FAST_MODEL
        : "",
  };
}

// The whole connection belongs in the existing per-account vault. A raw legacy key
// can only ever address the Google SDK, even after a profile backup is restored.
export function encodeConnection(config: Configuration, key: string) {
  return JSON.stringify({ ...config, key: key.trim() });
}
export function decodeConnection(value: string, profile?: UserProfile | null) {
  const invalid = new Error("Confira a configuração do provedor de IA.");
  let data;
  try {
    data = value.trim().startsWith("{")
      ? JSON.parse(value)
      : { ...preset("gemini", profile), key: value };
  } catch {
    throw invalid;
  }
  if (
    !data ||
    typeof data.provider !== "string" ||
    !Object.hasOwn(formats, data.provider) ||
    ![data.key, data.endpoint, data.protocolModel, data.fastModel].every(
      (v) => typeof v === "string",
    )
  )
    throw invalid;
  const provider = data.provider as Format;
  const key: string = data.key.trim();
  if (!key || /[\r\n]/.test(key))
    throw new Error("Informe uma chave de acesso válida.");
  let endpoint = "";
  if (provider !== "gemini") {
    let url;
    try {
      url = new URL(data.endpoint.trim());
    } catch {
      throw new Error("Informe o endereço completo da API.");
    }
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      /[?#]/.test(url.href)
    )
      throw new Error(
        "Use HTTPS sem credenciais, parâmetros ou fragmentos no endereço.",
      );
    endpoint = url.href;
  }
  const protocolModel: string = data.protocolModel.trim();
  const fastModel: string = data.fastModel.trim() || protocolModel;
  if ([protocolModel, fastModel].some((model) => model === key))
    throw new Error(
      "Informe o identificador do modelo em um campo separado da chave.",
    );
  if (!protocolModel) throw new Error("Informe o modelo de planejamento.");
  if (
    provider === "gemini" &&
    [protocolModel, fastModel].some((m) =>
      /^(models\/)?gemini-(1\.5|2\.[05])(-|$)/i.test(m),
    )
  )
    throw new Error("Escolha um modelo Gemini mais recente.");
  return { config: { provider, endpoint, protocolModel, fastModel }, key };
}
export function reuseKey(
  config: Configuration,
  saved: string | null,
  profile?: UserProfile | null,
) {
  const old = saved && decodeConnection(saved, profile);
  if (
    !old ||
    old.config.provider !== config.provider ||
    old.config.endpoint !== config.endpoint.trim()
  )
    throw new Error("Informe uma chave para este destino.");
  return old.key;
}

function payload(config: Configuration, request: GeminiInteractionRequest) {
  const { provider } = config;
  const model = request.model;
  const schema = request.response_format?.schema;
  const system = [
    request.system_instruction,
    schema &&
      "Retorne somente JSON conforme este esquema: " + JSON.stringify(schema),
  ]
    .filter(Boolean)
    .join("\n");
  const content =
    typeof request.input === "string"
      ? request.input
      : request.input.map((part) => {
          if (part.type === "text")
            return {
              type: provider === "responses" ? "input_text" : "text",
              text: part.text,
            };
          const url = "data:" + part.mime_type + ";base64," + part.data;
          if (provider === "anthropic")
            return {
              type: "image",
              source: {
                type: "base64",
                media_type: part.mime_type,
                data: part.data,
              },
            };
          if (provider === "responses")
            return { type: "input_image", image_url: url };
          return { type: "image_url", image_url: { url } };
        });
  const user = { role: "user", content };
  if (provider === "anthropic")
    return {
      model,
      system,
      max_tokens:
        schema && Object.hasOwn(schema.properties ?? {}, "ok") ? 256 : 16384,
      messages: [user],
    };
  if (provider === "responses")
    return { model, store: false, instructions: system, input: [user] };
  return {
    model,
    ...(new URL(config.endpoint).hostname === "api.openai.com" && {
      store: false,
    }),
    messages: [...(system ? [{ role: "system", content: system }] : []), user],
  };
}

function failure(status?: number) {
  if (status === 401 || status === 403)
    return new Error("Confira a chave e a permissão para usar o modelo.");
  if (status === 429)
    return new Error("Limite de solicitações ou de saldo atingido.");
  if (status === 404) return new Error("Endereço ou modelo não encontrado.");
  if (status === 400 || status === 422)
    return new Error(
      "O provedor recusou o formato. Confira o modelo, a entrada e o esquema.",
    );
  return new Error(
    "Falha ao consultar a IA. Verifique a rede e o acesso direto do aplicativo à API.",
  );
}

export function clientFor(
  value: string,
  purpose: "plan" | "fast",
  profile?: UserProfile | null,
): GeminiInteractionsTransport {
  const { config, key } = decodeConnection(value, profile);
  const model = purpose === "plan" ? config.protocolModel : config.fastModel;
  const google = config.provider === "gemini" ? createGeminiClient(key) : null;
  return {
    provider: config.provider,
    async createInteraction(input) {
      const request = { ...input, model, store: false };
      if (google) {
        try {
          return await google.createInteraction(request);
        } catch (err) {
          throw failure((err as { status?: number })?.status);
        }
      }
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (config.provider === "anthropic")
        Object.assign(headers, {
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        });
      else headers.Authorization = "Bearer " + key;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 120000);
      let status;
      try {
        const response = await fetch(config.endpoint, {
          method: "POST",
          headers,
          body: JSON.stringify(payload(config, request)),
          redirect: "error",
          credentials: "omit",
          referrerPolicy: "no-referrer",
          signal: controller.signal,
        });
        status = response.status;
        if (!response.ok) throw failure(status);
        const result = await response.json();
        const text =
          config.provider === "chat"
            ? result.choices?.[0]?.message?.content
            : config.provider === "responses"
              ? result.output
                  ?.flatMap((m: { content?: unknown[] }) => m.content ?? [])
                  .filter((p: { type: string }) => p.type === "output_text")
                  .map((p: { text: string }) => p.text)
                  .join("")
              : result.content
                  ?.filter((p: { type: string }) => p.type === "text")
                  .map((p: { text: string }) => p.text)
                  .join("");
        if (typeof text === "string" && text.trim())
          return { output_text: text };
      } catch {
        if (controller.signal.aborted)
          throw new Error("A IA demorou demais para responder.");
        if (!status || status >= 300) throw failure(status);
      } finally {
        clearTimeout(timeout);
      }
      throw new Error("Resposta incompatível com o formato de API escolhido.");
    },
  };
}

export async function testConnection(
  value: string,
  profile?: UserProfile | null,
) {
  try {
    const transport = clientFor(value, "plan", profile);
    const response = await transport.createInteraction({
      model: decodeConnection(value, profile).config.protocolModel,
      store: false,
      input:
        'Teste de JSON para Hipertrofia 2027. Responda somente {"schema_version":"1.1.0","ok":true}.',
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          required: ["schema_version", "ok"],
          properties: {
            schema_version: { type: "string" },
            ok: { type: "boolean" },
          },
        },
      },
    });
    const result = extractJsonFromOutput(response.output_text) as {
      schema_version?: string;
      ok?: boolean;
    };
    if (result?.schema_version !== "1.1.0" || result.ok !== true)
      throw new Error("O modelo não respondeu no formato solicitado.");
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Falha na conexão.",
    };
  }
}
