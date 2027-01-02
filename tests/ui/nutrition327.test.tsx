import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MacrosTab } from '@/components/tabs/MacrosTab';
import { createDemoPlanoAtivoV1_1 } from '@/core/catalog/demoPlan';
import { resolveDailyPlan } from '@/core/engine/planResolver';
import { validatePlanoAtivo } from '@/core/engine/schemaValidator';
import { compressImageToJpegBase64 } from '@/core/ai/macroVisionService';
import { WebHyproRepository } from '@/core/storage/webStorageAdapter';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import { secureKeyStore } from '@/core/storage/secureKeyStore';

describe('GymBay 3.27 — Meal Plan, Templates, Rest-Day Targets & Nutrition Fixes', () => {
  beforeEach(async () => {
    const repo = new WebHyproRepository({ forceMemory: true });
    setBayGymRepositoryForTesting(repo);
    const plan = createDemoPlanoAtivoV1_1('2027-01-04'); // Monday (segunda)
    plan.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria = {
      ...plan.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria,
      calorias_kcal: 2600,
      proteina_g: 170,
      carboidrato_g: 320,
      gordura_g: 70,
      fibras_g: 35,
      diferenciar_dia_treino_descanso: true,
      metas_dia_descanso: {
        calorias_kcal: 2200,
        proteina_g: 170,
        carboidrato_g: 220,
        gordura_g: 70,
        fibras_g: 32,
      },
      plano_refeicoes: [
        {
          id: 'slot_cafe',
          nome: 'Café proteico',
          categoria: 'cafe',
          horario_sugerido: '07:30',
          calorias_kcal: 500,
          proteina_g: 35,
          carboidrato_g: 60,
          gordura_g: 13,
          fibras_g: 8,
          alimentos_sugeridos: 'Ovos + aveia + banana',
          dias_aplicaveis: 'todos',
        },
        {
          id: 'slot_pos',
          nome: 'Pós-treino reforçado',
          categoria: 'lanche',
          horario_sugerido: '18:00',
          calorias_kcal: 450,
          proteina_g: 35,
          carboidrato_g: 65,
          gordura_g: 5,
          fibras_g: 5,
          dias_aplicaveis: 'treino',
        },
        {
          id: 'slot_desc',
          nome: 'Lanche leve descanso',
          categoria: 'lanche',
          calorias_kcal: 250,
          proteina_g: 25,
          carboidrato_g: 20,
          gordura_g: 8,
          fibras_g: 4,
          dias_aplicaveis: 'descanso',
        },
      ],
      observacao: 'Priorize carboidratos perto do treino.',
    };

    const check = validatePlanoAtivo(plan, { enforceCatalog: false });
    expect(check.valid).toBe(true);

    await repo.savePlanVersion({
      id: 'pv_327',
      version: 1,
      schema_version: '1.1.0',
      created_at: '2027-01-04T08:00:00Z',
      next_review_date: null,
      trigger_event: 'planejamento_inicial',
      plan_json: JSON.stringify(plan),
      report_markdown: null,
      summary_diff_markdown: null,
      is_active: true,
    });

    const todayIso = '2027-01-04'; // segunda (training day in demoPlan)
    useBayGymStore.setState({
      initialized: true,
      todayIso,
      activePlan: plan,
      planVersions: await repo.getPlanVersions(),
      resolvedDay: resolveDailyPlan(plan, todayIso),
      hasAiKey: false,
      todayMeals: [],
      yesterdayMeals: [],
      allMealLogs: [],
      mealFavorites: [],
      pendingAiQueue: [],
      gamification: {
        id: 'default',
        total_xp: 0,
        level: 1,
        current_streak_days: 0,
        longest_streak_days: 0,
        badges: [],
        last_active_date: null,
      },
      gamificationEvents: [],
    });
  });

  it('resolves distinct training vs rest day nutrition targets and filters meal plan slots by day type', () => {
    const plan = useBayGymStore.getState().activePlan!;
    // Find a training day and a rest day in dias_semana_mapa
    const trainDay = resolveDailyPlan(plan, '2027-01-04'); // segunda -> treino
    const restDay = resolveDailyPlan(plan, '2027-01-10'); // domingo -> descanso_total

    expect(trainDay.tipoDia).toBe('treino');
    expect(trainDay.nutritionDayType).toBe('treino');
    expect(trainDay.nutrition.calorias_kcal).toBe(2600);
    expect(trainDay.mealPlanSlots.map((s) => s.id)).toEqual(['slot_cafe', 'slot_pos']);

    expect(restDay.tipoDia).not.toBe('treino');
    expect(restDay.nutritionDayType).toBe('descanso');
    expect(restDay.nutrition.calorias_kcal).toBe(2200);
    expect(restDay.nutrition.carboidrato_g).toBe(220);
    expect(restDay.mealPlanSlots.map((s) => s.id)).toEqual(['slot_cafe', 'slot_desc']);
  });

  it('rolls back XP atomically on deleteMealLog, edits meals, deduplicates favorites, and copies yesterday safely', async () => {
    const store = useBayGymStore.getState();

    // Add meal -> awards +15 XP
    const added = await store.addMealLog({
      date: '2027-01-03',
      nome_refeicao: 'Almoço foto',
      carboidrato_g: 80,
      fibras_g: 8,
      proteina_g: 45,
      gordura_g: 12,
      calorias_kcal: 608,
      origem_registro: 'foto_gemini',
      confianca_ia: 'alta',
      itens: [],
      observacao_curta: 'Arroz e frango',
    });
    expect(useBayGymStore.getState().gamification.total_xp).toBe(15);

    // Copy yesterday (2027-01-03 -> 2027-01-04): must NOT keep foto_gemini origin
    const copiedCount = await useBayGymStore.getState().copyYesterdayMeals('2027-01-04');
    expect(copiedCount).toBe(1);
    const todayMeal = useBayGymStore.getState().allMealLogs.find((m) => m.date === '2027-01-04')!;
    expect(todayMeal.origem_registro).toBe('manual');
    expect(todayMeal.confianca_ia).toBeNull();

    // Second copy on same day must not duplicate identical meals
    const secondCopy = await useBayGymStore.getState().copyYesterdayMeals('2027-01-04');
    expect(secondCopy).toBe(0);

    // Update meal inline
    await useBayGymStore.getState().updateMealLog(todayMeal.id, {
      nome_refeicao: 'Almoço ajustado',
      proteina_g: 55,
      calorias_kcal: 650,
    });
    expect(
      useBayGymStore.getState().allMealLogs.find((m) => m.id === todayMeal.id)?.proteina_g
    ).toBe(55);

    // Delete original meal -> XP rolls back cleanly to 0
    await useBayGymStore.getState().deleteMealLog(added.id);
    expect(useBayGymStore.getState().gamification.total_xp).toBe(0);

    // Deduplicate favorites by normalized name
    const f1 = await useBayGymStore.getState().saveMealFavorite({
      nome_refeicao: 'Shake Aveia',
      categoria: 'lanche',
      carboidrato_g: 40,
      fibras_g: 6,
      proteina_g: 30,
      gordura_g: 8,
      calorias_kcal: 352,
      itens: [],
    });
    const f2 = await useBayGymStore.getState().saveMealFavorite({
      nome_refeicao: '  shake aveia ',
      categoria: 'cafe',
      carboidrato_g: 50,
      fibras_g: 7,
      proteina_g: 35,
      gordura_g: 8,
      calorias_kcal: 412,
      itens: [],
    });
    expect(f2.id).toBe(f1.id);
    expect(useBayGymStore.getState().mealFavorites).toHaveLength(1);
    expect(useBayGymStore.getState().mealFavorites[0].categoria).toBe('cafe');
  });

  it('preserves real PNG MIME type on fallback compression and enqueues offline on network errors', async () => {
    const pngBlob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    const compressed = await compressImageToJpegBase64(pngBlob);
    expect(compressed.mimeType).toBe('image/png');

    vi.spyOn(secureKeyStore, 'getGeminiApiKey').mockResolvedValueOnce('fake-key-for-test');
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new TypeError('Failed to fetch'));
    try {
      const res = await useBayGymStore.getState().estimateMealWithAi({
        textDescription: '2 ovos e pão',
        targetDate: '2027-01-04',
      });
      expect('queuedOffline' in res && res.queuedOffline).toBe(true);
      expect(useBayGymStore.getState().pendingAiQueue).toHaveLength(1);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('renders Meal Plan, true >100% progress, portioned templates, inline editing, gallery input without capture, and advances on midnight rollover', async () => {
    await useBayGymStore.getState().saveMealFavorite({
      nome_refeicao: 'Omelete 3 ovos',
      categoria: 'cafe',
      carboidrato_g: 4,
      fibras_g: 1,
      proteina_g: 24,
      gordura_g: 18,
      calorias_kcal: 274,
      itens: [],
    });
    await useBayGymStore.getState().addMealLog({
      date: '2027-01-04',
      nome_refeicao: 'Banquete',
      carboidrato_g: 400,
      fibras_g: 30,
      proteina_g: 200,
      gordura_g: 90,
      calorias_kcal: 3250,
      origem_registro: 'manual',
      confianca_ia: null,
      itens: [
        {
          nome: 'Arroz branco',
          porcao_estimada: '300g',
          carboidrato_g: 84,
          fibras_g: 1,
          proteina_g: 7,
          gordura_g: 1,
          calorias_kcal: 373,
        },
      ],
      observacao_curta: 'Refeição livre controlada',
    });

    render(<MacrosTab />);

    // Nutrition observation and training day badge visible
    expect(screen.getByText('Priorize carboidratos perto do treino.')).toBeInTheDocument();
    expect(screen.getByText('Dia de treino')).toBeInTheDocument();

    // True >100% displayed (3250 / 2600 = 125%)
    expect(screen.getByText(/3250 \/ 2600 calorias \(125%\)/)).toBeInTheDocument();

    // Meal plan slot shown for training day (not rest-only slot)
    expect(screen.getByText('Café proteico')).toBeInTheDocument();
    expect(screen.getByText('Pós-treino reforçado')).toBeInTheDocument();
    expect(screen.queryByText('Lanche leve descanso')).not.toBeInTheDocument();

    // Portion multiplier 1.5x updates template button label (274 * 1.5 = 411)
    fireEvent.click(screen.getByRole('button', { name: '1.5×' }));
    expect(screen.getByRole('button', { name: /Omelete 3 ovos \(411 calorias\)/i })).toBeInTheDocument();

    // Photo mode separates gallery input (no capture) from camera input
    fireEvent.click(screen.getByRole('button', { name: /^Foto$/i }));
    const galleryInput = document.getElementById('meal-photo-input') as HTMLInputElement;
    const cameraInput = document.getElementById('meal-camera-input') as HTMLInputElement;
    expect(galleryInput).not.toHaveAttribute('capture');
    expect(cameraInput).toHaveAttribute('capture', 'environment');

    // Editing a macro clears stale kcal override in Manual mode
    fireEvent.click(screen.getByRole('button', { name: /^Manual$/i }));
    fireEvent.change(screen.getByLabelText(/Estimativa de/i), { target: { value: '999' } });
    fireEvent.change(screen.getByLabelText(/Proteína em gramas/i), { target: { value: '50' } });
    expect(screen.getByRole('button', { name: /Salvar refeição \(200 calorias\)/i })).toBeInTheDocument();

    // Logged meal shows itens and observacao_curta inside Nutrientes
    expect(screen.getByText('Refeição livre controlada')).toBeInTheDocument();
    expect(screen.getByText(/Arroz branco \(300g\)/)).toBeInTheDocument();

    // Midnight rollover advances Hoje automatically
    expect(screen.getByText(/Hoje · 04\/01/)).toBeInTheDocument();
    await act(async () => {
      useBayGymStore.setState({ todayIso: '2027-01-05' });
    });
    await waitFor(() => expect(screen.getByText(/Hoje · 05\/01/)).toBeInTheDocument());
  });
});
