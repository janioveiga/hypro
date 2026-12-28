import { afterEach, expect, it, vi } from "vitest";
import {
  clientFor,
  decodeConnection,
  encodeConnection,
  preset,
  reuseKey,
  testConnection,
} from "@/core/ai/provider";
import { generateInitialProtocol } from "@/core/ai/protocolAgentService";
import { createValidSamplePlan } from "../fixtures/samplePlan";
import type { UserProfile } from "@/core/types/logs";
const key = "fictional-secret";
const ok = '{"schema_version":"1.1.0","ok":true}';
afterEach(() => {
  vi.unstubAllGlobals();
});

it("isolates the legacy key and forbids insecure or cross-destination reuse", () => {
  const legacy = decodeConnection(key);
  expect(legacy.config.provider).toBe("gemini");
  expect(() => reuseKey(preset("chat"), key)).toThrow();
  const config = { ...preset("chat"), protocolModel: "p" };
  const saved = encodeConnection(config, key);
  expect(() =>
    reuseKey({ ...config, endpoint: "https://example.org/api" }, saved),
  ).toThrow();
  expect(reuseKey({ ...config, protocolModel: "v2" }, saved)).toEqual(key);
  for (const endpoint of [
    "http://example.org",
    "https://u:p@example.org",
    "https://example.org/?key=1",
    "https://example.org/#token",
  ])
    expect(() =>
      decodeConnection(encodeConnection({ ...config, endpoint }, key)),
    ).toThrow();
});
for (const provider of ["chat", "responses", "anthropic"] as const) {
  const config = {
    ...preset(provider),
    protocolModel: "plan-model",
    fastModel: "meal-model",
  };
  const value = encodeConnection(config, key);
  function reply(text: string) {
    return Response.json(
      provider === "chat"
        ? { choices: [{ message: { content: text } }] }
        : provider === "responses"
          ? {
              output: [
                { type: "message", content: [{ type: "output_text", text }] },
              ],
            }
          : { content: [{ type: "text", text }] },
    );
  }
  it(
    provider +
      " uses scoped authentication, synthetic check and multimodal input",
    async () => {
      const network = vi.fn(async (_url: string, _opts: RequestInit) =>
        reply(ok),
      );
      vi.stubGlobal("fetch", network);
      expect(await testConnection(value)).toEqual({ ok: true });
      const [url, opts] = network.mock.calls[0];
      expect(url).toBe(config.endpoint);
      expect(opts.redirect).toBe("error");
      expect(opts.credentials).toBe("omit");
      expect(opts.headers).toMatchObject(
        provider === "anthropic"
          ? { "x-api-key": key }
          : { Authorization: "Bearer " + key },
      );
      expect(opts.body).not.toContain(key);
      expect(JSON.parse(String(opts.body)).model).toBe("plan-model");
      await clientFor(value, "fast").createInteraction({
        model: "ignored",
        input: [
          { type: "image", mime_type: "image/jpeg", data: "YWJj" },
          { type: "text", text: "teste" },
        ],
      });
      const body = String(network.mock.calls[1][1].body);
      expect(body).toContain("YWJj");
      expect(body).toContain("meal-model");
      network.mockResolvedValueOnce(reply("OK"));
      expect((await testConnection(value)).ok).toBe(false);
      network.mockResolvedValueOnce(new Response(key, { status: 401 }));
      const fail = await testConnection(value);
      expect(fail.ok).toBe(false);
      expect(fail.error).not.toContain(key);
    },
  );
  it(
    provider + " enforces Hipertrofia schema before accepting a plan",
    async () => {
      const plan = createValidSamplePlan();
      const network = vi.fn(async () =>
        reply(
          JSON.stringify({ plano_ativo: { ...plan, schema_version: "0.0.0" } }),
        ),
      );
      vi.stubGlobal("fetch", network);
      const params = {
        profile: { idade: 25 } as UserProfile,
        transport: clientFor(value, "plan"),
      };
      await expect(generateInitialProtocol(params)).rejects.toThrow();
      network.mockResolvedValueOnce(
        reply(
          JSON.stringify({
            plano_ativo: plan,
            resumo_executivo_markdown: "Teste",
          }),
        ),
      );
      expect((await generateInitialProtocol(params)).plan).toEqual(plan);
    },
  );
}
