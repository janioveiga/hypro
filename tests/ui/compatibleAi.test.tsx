import { expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { App } from "@/App";
import { WebHyproRepository } from "@/core/storage";
import {
  useBayGymStore,
  setBayGymRepositoryForTesting,
} from "@/state/useBayGymStore";
import { createValidSamplePlan } from "../fixtures/samplePlan";
vi.mock("@/components/avatar/Baymax3DCompanion", () => ({
  Baymax3DCompanion: () => null,
}));
it("generates a validated plan through a custom API without exporting credentials", async () => {
  const state = useBayGymStore.getState;
  setBayGymRepositoryForTesting(new WebHyproRepository({ forceMemory: true }));
  const network = vi.fn(async (_url: string, _options: RequestInit) =>
    Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              plano_ativo: createValidSamplePlan(),
              resumo_executivo_markdown: "Teste",
            }),
          },
        },
      ],
    }),
  );
  vi.stubGlobal("fetch", network);
  try {
    await state().init();
    render(<App />);
    const fill = (name: string, value: string) =>
      fireEvent.change(screen.getByLabelText(name), { target: { value } });
    const click = (name: string | RegExp) =>
      fireEvent.click(screen.getByRole("button", { name }));
    click(/Com assistente/);
    fill("Nome", "Pessoa Fictícia");
    fill("Idade em anos", "25");
    click("Continuar");
    click("Continuar");
    fireEvent.click(screen.getByRole("combobox", { name: "Formato da API" }));
    fireEvent.click(screen.getByRole("option", { name: "Chat Completions" }));
    const destination = "https://example.org/v1/chat/completions";
    fill("Endereço completo da API", destination);
    fill("Modelo de planejamento", "plan-01");
    fill("Chave de acesso", "test-secret");
    expect(network).not.toHaveBeenCalled();
    click("Gerar meu plano");
    await waitFor(() =>
      expect(state().activePlan?.schema_version).toBe("1.1.0"),
    );
    expect(network).toHaveBeenCalledTimes(1);
    const [url, opts] = network.mock.calls[0];
    expect(url).toBe(destination);
    expect(opts.body).not.toContain("Pessoa Fictícia");
    expect(opts.body).not.toContain("test-secret");
    expect(JSON.parse(String(opts.body)).model).toBe("plan-01");
    cleanup();
    await state().init();
    expect(state().userProfile?.modelo_agente_protocolo).toBe("plan-01");
    expect(state().hasAiKey).toBe(true);
    const backup = JSON.stringify(await state().exportBackup());
    expect(backup).not.toContain(destination);
    expect(backup).not.toContain("test-secret");
    expect(backup).toContain("Pessoa Fictícia");
  } finally {
    cleanup();
    await state().clearApiKey();
    setBayGymRepositoryForTesting(null);
    vi.unstubAllGlobals();
  }
});
