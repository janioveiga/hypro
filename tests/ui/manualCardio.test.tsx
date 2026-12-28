import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { createValidSamplePlan } from "../fixtures/samplePlan";
import { CardioTab } from "@/components/tabs/CardioTab";
import HistoryTab from "@/components/tabs/HistoryTab";
import { WebHyproRepository } from "@/core/storage";
import { validateBackupRecords } from "@/core/storage/backupRecords";
import { buildMetricsDashboard } from "@/core/engine/metricsDashboard";
import { historyCardioEstimate } from "@/core/engine/history";
import {
  setBayGymRepositoryForTesting,
  useBayGymStore,
} from "@/state/useBayGymStore";

const state = useBayGymStore.getState;
let repo: WebHyproRepository;
beforeEach(async () => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  repo = new WebHyproRepository({ forceMemory: true });
  setBayGymRepositoryForTesting(repo);
  await state().init();
});
afterEach(() => {
  cleanup();
  setBayGymRepositoryForTesting(null);
  vi.restoreAllMocks();
});

const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const fill = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
const distance = "Distância em quilômetros (opcional)";

it("registers manual cardio with decimal distance, preserves a running rest and shares history and metrics", async () => {
  const timer = {
    kind: "workout_rest" as const,
    ref_id: "set-1",
    target_sec: 60,
    started_at: new Date().toISOString(),
    paused_at: null,
    accumulated_paused_ms: 0,
  };
  await repo.saveActiveTimer(timer);
  useBayGymStore.setState({ activeTimer: timer });
  render(<CardioTab />);
  click("Registrar sem cronômetro");
  fill("Duração em minutos", "30");
  fill(distance, "4,25");
  fireEvent.click(screen.getByRole("combobox", { name: "Modalidade" }));
  fireEvent.click(screen.getByRole("option", { name: "Natação" }));
  fireEvent.click(screen.getByRole("combobox", { name: "Intensidade" }));
  fireEvent.click(screen.getByRole("option", { name: "Moderada" }));
  click("Salvar cardio");
  await waitFor(() => expect(state().todayCardioLogs).toHaveLength(1));
  expect(state().activeTimer).toEqual(timer);
  expect(await repo.getActiveTimer()).toEqual(timer);
  expect(screen.getByText(/4,25 quilômetros/)).toBeInTheDocument();
  const snapshot = await repo.exportSnapshot();
  expect(() => validateBackupRecords(snapshot)).not.toThrow();
  expect(snapshot.cardio_logs[0]).toMatchObject({
    modalidade: "Natação",
    intensidade: "moderada",
    distancia_km: 4.25,
    duracao_real_seg: 1800,
    tempo_prolongado_seg: 0,
    origem_registro: "manual",
  });
  cleanup();
  await state().init();
  const { todayIso, allCardioLogs: cardioLogs } = state();
  expect(historyCardioEstimate(cardioLogs[0], 60).calories).toBe(150);
  expect(
    buildMetricsDashboard({
      todayIso,
      period: 7,
      cardioLogs,
      workoutSessions: [],
      exerciseExecutions: [],
      setLogs: [],
      hydrationLogs: [],
      sleepLogs: [],
    }).cardio.total,
  ).toBe(1800);
  render(<HistoryTab />);
  click("Editar cardio");
  const editor = within(screen.getByRole("form", { name: "Editar registro" }));
  fireEvent.change(editor.getByLabelText(distance), {
    target: { value: "5.5" },
  });
  click("Salvar");
  await waitFor(() =>
    expect(state().todayCardioLogs[0].distancia_km).toBe(5.5),
  );
  expect((await repo.getCardioLogs())[0].distancia_km).toBe(5.5);
});

it("rejects invalid distances and allows activities without a distance", async () => {
  render(<CardioTab />);
  click("Registrar sem cronômetro");
  fill("Duração em minutos", "3");
  fill(distance, "-4");
  click("Salvar cardio");
  expect(await screen.findByRole("alert")).toHaveTextContent(/distância/i);
  expect(await repo.getCardioLogs()).toHaveLength(0);
  fill(distance, "");
  click("Salvar cardio");
  await waitFor(() => expect(state().todayCardioLogs).toHaveLength(1));
  expect(state().todayCardioLogs[0]).toMatchObject({
    distancia_km: null,
    duracao_real_seg: 180,
  });
  expect(state().activeTimer).toBeNull();
});

it("counts manual prescribed cardio at actual duration and leaves the timer path available", async () => {
  useBayGymStore.setState({ activePlan: createValidSamplePlan() });
  render(<CardioTab />);
  click("Registrar sem cronômetro");
  click("Cardio do plano");
  fill("Duração em minutos", "32");
  click("Salvar cardio");
  await waitFor(() => expect(state().todayCardioLogs).toHaveLength(1));
  expect(state().todayCardioLogs[0]).toMatchObject({
    is_alternativo: false,
    modalidade: "Caminhada inclinada",
    duracao_meta_min: 25,
    duracao_real_seg: 1920,
    tempo_prolongado_seg: 0,
  });
  await screen.findByRole("button", { name: "Adicionar cardio" });
  click("Adicionar cardio");
  click("Iniciar cardio extra");
  await waitFor(() => expect(state().activeTimer?.kind).toBe("cardio"));
  click("Concluir e Salvar");
  await waitFor(() => expect(state().todayCardioLogs).toHaveLength(2));
  expect(state().todayCardioLogs[1].origem_registro).toBe("cronometro");
  expect(state().activeTimer).toBeNull();
});
