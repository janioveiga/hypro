import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import Measurements from '@/components/measurements/Measurements';
import { WebHyproRepository } from '@/core/storage';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import { createValidSamplePlan } from '../fixtures/samplePlan';
import type { DailyCheckinLog, ProgressPhotoRecord, SleepLog } from '@/core/types/logs';

let initialState: ReturnType<typeof useBayGymStore.getState>;

beforeEach(() => {
  initialState = useBayGymStore.getState();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  setBayGymRepositoryForTesting(null);
  useBayGymStore.setState(initialState, true);
});

describe('GymBay 3.30 — Tela Corpo (Fotos Locais, Peso EWMA e Calibração Adaptativa)', () => {
  it('renders Photo Carousel (+N badge, Before/After compare, delete), Peso vs Meta + EWMA, and Avancado with 1-tap reactive deload preserving calories', async () => {
    const repo = new WebHyproRepository({ forceMemory: true });
    setBayGymRepositoryForTesting(repo);

    const plan = createValidSamplePlan();
    plan.mesociclo_ativo.metas_semanais_dinamicas[
      plan.mesociclo_ativo.metas_semanais_dinamicas.length - 1
    ].peso_corporal_meta_kg = 78;
    const origCalories = plan.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria.calorias_kcal;

    const planRec = {
      id: 'pv-1',
      version: 1,
      schema_version: '1.1.0',
      created_at: '2027-01-01T00:00:00Z',
      next_review_date: '2027-01-21',
      trigger_event: 'planejamento_inicial',
      plan_json: JSON.stringify(plan),
      report_markdown: null,
      summary_diff_markdown: null,
      is_active: true,
    };
    await repo.savePlanVersion(planRec);

    const photos: ProgressPhotoRecord[] = [
      {
        id: 'p1',
        date: '2027-01-01',
        taken_at: '2027-01-01T08:00:00Z',
        image_base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
        mime_type: 'image/png',
        angle: 'frente',
        note: 'Início',
      },
      {
        id: 'p2',
        date: '2027-01-10',
        taken_at: '2027-01-10T08:00:00Z',
        image_base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
        mime_type: 'image/png',
        angle: 'frente',
        note: null,
      },
      {
        id: 'p3',
        date: '2027-01-10',
        taken_at: '2027-01-10T08:05:00Z',
        image_base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
        mime_type: 'image/png',
        angle: 'costas',
        note: 'Costas',
      },
    ];
    for (const ph of photos) await repo.saveProgressPhoto(ph);

    const checkins: DailyCheckinLog[] = [
      {
        id: 'c1',
        date: '2027-01-01',
        fadiga_1_5: 5,
        nota_excecao_tipo: 'nenhuma',
        nota_excecao_texto: null,
        creatina_tomada: true,
        peso_jejum_kg: 75.0,
        cintura_cm: null,
      },
      {
        id: 'c2',
        date: '2027-01-08',
        fadiga_1_5: 5,
        nota_excecao_tipo: 'nenhuma',
        nota_excecao_texto: null,
        creatina_tomada: true,
        peso_jejum_kg: 75.5,
        cintura_cm: null,
      },
      {
        id: 'c3',
        date: '2027-01-10',
        fadiga_1_5: 5,
        nota_excecao_tipo: 'nenhuma',
        nota_excecao_texto: null,
        creatina_tomada: true,
        peso_jejum_kg: 76.0,
        cintura_cm: null,
      },
    ];

    const sleepLogs: SleepLog[] = Array.from({ length: 5 }, (_, i) => ({
      id: `sl-${i}`,
      date: `2027-01-${String(6 + i).padStart(2, '0')}`,
      horas_sono: 5.0,
      qualidade_sono: 2,
      observacao: null,
    }));

    useBayGymStore.setState({
      todayIso: '2027-01-10',
      activePlan: plan,
      planVersions: [planRec],
      progressPhotos: photos,
      recentCheckins: checkins,
      recentSleepLogs: sleepLogs,
      allMealLogs: [],
      workoutSessions: [],
      exerciseExecutions: [],
      setLogs: [],
      painAdvisories: {
        supino_reto_barra: {
          exercicio_id: 'supino_reto_barra',
          zone: 'amarelo',
          hardBlock: false,
          allowAutoSwap: true,
          discreetNotice: 'Atenção articular',
          latestPainScore: 4,
          consecutiveModerateSessions: 2,
          triggeredRedFlags: [],
        },
      },
    });

    render(<Measurements back={vi.fn()} initialTab="peso" />);

    // Carousel shows +1 badge for 2027-01-10 (2 photos) and latest weight 76,0 kg
    const photoSection = within(screen.getByLabelText('Fotos de progresso corporal'));
    expect(photoSection.getByText('+1')).toBeInTheDocument();
    expect(photoSection.getByText('76,0 kg')).toBeInTheDocument();

    // Open Compare Before x After dialog
    fireEvent.click(photoSection.getByRole('button', { name: /Comparar/i }));
    expect(screen.getByText('Comparar Antes × Depois')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar galeria' }));

    // Peso tab: Atual · Meta · Diferença + EWMA chart
    const weightSummary = within(screen.getByLabelText('Resumo de peso corporal'));
    expect(weightSummary.getByText('76,0 kg')).toBeInTheDocument();
    expect(weightSummary.getByText('78,0 kg')).toBeInTheDocument();
    expect(weightSummary.getByText('-2,0 kg')).toBeInTheDocument();
    expect(screen.getByLabelText('Gráfico de peso e tendência EWMA')).toBeInTheDocument();

    // Switch to Avançado tab -> check diagnostic TDEE notice + reactive deload button
    fireEvent.click(screen.getByRole('tab', { name: 'Avançado' }));
    expect(screen.getByText(/nunca altera suas calorias automaticamente/i)).toBeInTheDocument();
    expect(screen.getByText('Calibração empírica de RIR')).toBeInTheDocument();

    // Click recommended 1-tap reactive deload and confirm
    fireEvent.click(screen.getByRole('button', { name: /Aplicar deload reativo recomendado/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar deload' }));

    await waitFor(() => {
      const updated = useBayGymStore.getState().activePlan!;
      expect(updated.override_temporario?.ativo).toBe(true);
      expect(updated.override_temporario?.tipo).toBe('deload');
      // NEVER auto-mutates calories
      expect(updated.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria.calorias_kcal).toBe(origCalories);
    });

    // Switch to Medidas tab -> still shows form cleanly
    fireEvent.click(screen.getByRole('tab', { name: 'Medidas' }));
    expect(screen.getByText('Salvar medidas')).toBeInTheDocument();
  });
});
