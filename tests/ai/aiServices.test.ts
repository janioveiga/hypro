import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_FAST_MODEL,
  DEFAULT_PROTOCOL_MODEL,
  FAST_MODEL_OPTIONS,
  PROTOCOL_MODEL_OPTIONS,
  ProtocolValidationError,
  buildAvatarInsightPrompt,
  buildInitialPlanningPrompt,
  buildLocalDeterministicInsight,
  buildMealVisionPrompt,
  buildPeriodicReviewPrompt,
  buildProfileReplanPrompt,
  compressImageToJpegBase64,
  estimateMealFromPhotoOrText,
  extractJsonFromOutput,
  generateAvatarInsight,
  generateInitialProtocol,
  processPendingMealQueue,
  queueOfflineMealEstimation,
  replanFromProfile,
  runPeriodicReview,
  testGeminiApiKey,
  type AvatarContextSummary,
  type GeminiInteractionRequest,
  type GeminiInteractionsTransport,
} from '@/core/ai';
import { computeReviewAggregates } from '@/core/engine/metricsEngine';
import { WebHyproRepository } from '@/core/storage/webStorageAdapter';
import type { UserProfile } from '@/core/types/logs';
import type { PlanoAtivo } from '@/core/types/protocol';
import { createValidSamplePlan } from '../fixtures/samplePlan';

function createSampleProfile(): UserProfile {
  return {
    id: 'default',
    nome: 'Janio',
    idade: 28,
    sexo: 'masculino',
    altura_cm: 175,
    peso_inicial_kg: 70,
    gordura_corporal_estimada_pct: 14,
    objetivo_principal: 'Hipertrofia muscular com foco em força limpa',
    meta_objetivo: {
      descricao: 'Ganhar 6 kg de massa magra',
      valor_alvo: 76,
      unidade: 'kg',
      prazo_semanas: 24,
      data_alvo: '2027-06-21',
    },
    nivel_experiencia: 'intermediario',
    disponibilidade_dias_semana_lista: ['segunda', 'terca', 'quinta', 'sexta'],
    duracao_sessao_min: { min: 45, max: 75 },
    duracao_por_dia_min: {
      segunda: 70,
      terca: 65,
      quinta: 70,
      sexta: 60,
    },
    janela_horario_preferencial: 'manha',
    equipamentos: 'Academia completa',
    restricoes_movimento: [],
    preferencias_rotina: 'Prefere treinar pela manhã',
    intervalo_revisao_dias: 20,
    data_inicio_creatina: '2027-01-04',
    usa_creatina: true,
    modelo_agente_protocolo: DEFAULT_PROTOCOL_MODEL,
    modelo_assistente_rapido: DEFAULT_FAST_MODEL,
    created_at: '2027-01-04T08:00:00.000Z',
    updated_at: '2027-01-04T08:00:00.000Z',
  };
}

function createNextVersionPlan(base: PlanoAtivo, tipoEvento: 'revisao_20_dias' | 'replanejamento_perfil'): PlanoAtivo {
  const next = structuredClone(base);
  next.versao = base.versao + 1;
  next.data_criacao = '2027-01-24';
  next.data_proxima_revisao = '2027-02-13';
  next.historico_ajustes.push({
    versao: next.versao,
    data: '2027-01-24',
    tipo_evento: tipoEvento,
    resumo_alteracoes: ['Progressão controlada mantida'],
    justificativa_evidencia: 'Aderência acima de 85% e recuperação estável.',
  });
  return next;
}

function createMockTransport(responses: Array<string | Error>) {
  const requests: GeminiInteractionRequest[] = [];
  let idx = 0;
  const transport: GeminiInteractionsTransport = {
    createInteraction: vi.fn(async (req: GeminiInteractionRequest) => {
      requests.push(req);
      const next = responses[Math.min(idx, responses.length - 1)];
      idx += 1;
      if (next instanceof Error) {
        throw next;
      }
      return { output_text: next };
    }),
  };
  return { transport, requests };
}

describe('geminiClient & constants', () => {
  it('uses only current non-deprecated Gemini models as defaults and options', () => {
    expect(DEFAULT_PROTOCOL_MODEL).toBe('gemini-4-neon');
    expect(DEFAULT_FAST_MODEL).toBe('gemini-helium');
    expect(PROTOCOL_MODEL_OPTIONS).toEqual(['gemini-4-neon', 'gemini-4-carbon', 'gemini-helium']);
    expect(FAST_MODEL_OPTIONS).toEqual(['gemini-helium', 'gemini-3.5-flash-lite']);

    const allModels = [...PROTOCOL_MODEL_OPTIONS, ...FAST_MODEL_OPTIONS];
    for (const model of allModels) {
      expect(model).not.toMatch(/gemini-(1\.5|2\.0|2\.5)/);
    }
  });

  it('extractJsonFromOutput strips markdown fences and extracts valid JSON', () => {
    expect(extractJsonFromOutput('{"ok":true,"n":42}')).toEqual({ ok: true, n: 42 });
    expect(extractJsonFromOutput('```json\n{"ok":true}\n```')).toEqual({ ok: true });
    expect(extractJsonFromOutput('Aqui está:\n```\n{"a":[1,2]}\n```\nFim.')).toEqual({ a: [1, 2] });
    expect(() => extractJsonFromOutput('')).toThrow();
    expect(() => extractJsonFromOutput('not valid json at all')).toThrow();
  });

  it('testGeminiApiKey uses store:false and gemini-helium and reports ok/error cleanly', async () => {
    const emptyRes = await testGeminiApiKey('   ');
    expect(emptyRes.ok).toBe(false);
    expect(emptyRes.error).toBeTruthy();

    const { transport, requests } = createMockTransport(['OK']);
    const okRes = await testGeminiApiKey('fake-key-123', transport);
    expect(okRes).toEqual({ ok: true });
    expect(requests).toHaveLength(1);
    expect(requests[0].model).toBe('gemini-helium');
    expect(requests[0].store).toBe(false);

    const failing = createMockTransport([new Error('API_KEY_INVALID')]);
    const failRes = await testGeminiApiKey('bad-key', failing.transport);
    expect(failRes.ok).toBe(false);
    expect(failRes.error).toContain('API_KEY_INVALID');
  });
});

describe('scientific prompt builders', () => {
  it('encodes v1.1.0 rules and filters disabled exercises out of catalog summary', () => {
    const profile = createSampleProfile();
    const disabled = new Set(['agachamento_livre']);
    const initial = buildInitialPlanningPrompt(profile, disabled);

    expect(initial.systemInstruction).toContain('1.1.0');
    expect(initial.systemInstruction).toContain('Creatina Monohidratada');
    expect(initial.systemInstruction).toMatch(/ciclo menstrual/i);
    expect(initial.systemInstruction).toContain('dias_sugeridos');
    expect(initial.systemInstruction).toContain('<sessao_id>:<exercicio_id>');
    const parsedInitial = JSON.parse(initial.userPrompt) as {
      catalogo_ativo: Array<{ exercicio_id: string }>;
      exercicios_desativados_ids: string[];
    };
    expect(parsedInitial.catalogo_ativo.some((e) => e.exercicio_id === 'agachamento_livre')).toBe(false);
    expect(parsedInitial.exercicios_desativados_ids).toContain('agachamento_livre');
    expect(parsedInitial.catalogo_ativo.some((e) => e.exercicio_id === 'supino_inclinado_halter')).toBe(true);

    const plan = createValidSamplePlan();
    const aggregates = computeReviewAggregates(
      plan,
      {
        workoutSessions: [],
        exerciseExecutions: [],
        setLogs: [],
        cardioLogs: [],
        mealLogs: [],
        hydrationLogs: [],
        sleepLogs: [],
        dailyCheckins: [],
      },
      '2027-01-04',
      '2027-01-23'
    );
    const review = buildPeriodicReviewPrompt(plan, aggregates, { total_sessoes: 0 }, disabled);
    expect(review.systemInstruction).toContain('troca_pontual');
    expect(review.systemInstruction).toContain('volume_nao_verificado_series');
    expect(review.userPrompt).toContain('insuficiente_congelar_calorias');

    const replan = buildProfileReplanPrompt(plan, profile, disabled);
    expect(replan.userPrompt).toContain('replanejamento_perfil');

    const mealPrompt = buildMealVisionPrompt('Arroz, feijão e frango grelhado');
    expect(mealPrompt.userPrompt).toContain('Arroz, feijão e frango grelhado');
    expect(mealPrompt.systemInstruction).toContain('fibras_g');

    const avatarPrompt = buildAvatarInsightPrompt({
      dateIso: '2027-01-10',
      streakDays: 6,
      level: 3,
    });
    expect(avatarPrompt.systemInstruction).toContain('BayGym');
    expect(avatarPrompt.systemInstruction).toMatch(/somente leitura|nunca altere/i);
  });
});

describe('protocolAgentService', () => {
  it('generateInitialProtocol sends store:false, uses gemini-4-neon, and returns valid v1.1.0 plan', async () => {
    const validPlan = createValidSamplePlan();
    const payload = JSON.stringify({
      plano_ativo: validPlan,
      resumo_executivo_markdown: '# Plano Inicial\n- Meta: 2800 kcal',
    });
    const { transport, requests } = createMockTransport([payload]);

    const result = await generateInitialProtocol({
      profile: createSampleProfile(),
      transport,
    });

    expect(requests).toHaveLength(1);
    expect(requests[0].model).toBe('gemini-4-neon');
    expect(requests[0].store).toBe(false);
    expect(requests[0].response_format?.mime_type).toBe('application/json');
    expect(result.plan.schema_version).toBe('1.1.0');
    expect(result.plan.versao).toBe(1);
    expect(result.summaryMarkdown).toContain('Plano Inicial');
    expect(result.repairAttempts).toBe(0);
  });

  it('auto-repairs invalid weekly set sum on attempt 1 by sending exact validation errors on attempt 2', async () => {
    const brokenPlan = createValidSamplePlan();
    // Corrupt week 1 total sets to trigger exact-sum validation failure
    brokenPlan.mesociclo_ativo.metas_semanais_dinamicas[0].volume_semanal_total_series_validas = 999;

    const fixedPlan = createValidSamplePlan();

    const { transport, requests } = createMockTransport([
      JSON.stringify({ plano_ativo: brokenPlan, resumo_executivo_markdown: 'Draft' }),
      JSON.stringify({ plano_ativo: fixedPlan, resumo_executivo_markdown: 'Fixed Summary' }),
    ]);

    const result = await generateInitialProtocol({
      profile: createSampleProfile(),
      transport,
    });

    expect(requests).toHaveLength(2);
    expect(requests[1].store).toBe(false);
    expect(typeof requests[1].input).toBe('string');
    expect(requests[1].input as string).toContain('volume_semanal_total_series_validas');
    expect(requests[1].input as string).toContain('999');
    expect(result.repairAttempts).toBe(1);
    expect(result.summaryMarkdown).toBe('Fixed Summary');
    expect(result.plan.mesociclo_ativo.metas_semanais_dinamicas[0].volume_semanal_total_series_validas).toBe(
      fixedPlan.mesociclo_ativo.metas_semanais_dinamicas[0].volume_semanal_total_series_validas
    );
  });

  it('throws ProtocolValidationError after max 2 repair attempts (3 total calls)', async () => {
    const brokenPlan = createValidSamplePlan();
    brokenPlan.mesociclo_ativo.metas_semanais_dinamicas[0].volume_semanal_por_grupo.peito = 77;

    const badPayload = JSON.stringify({
      plano_ativo: brokenPlan,
      resumo_executivo_markdown: 'Still invalid',
    });

    const { transport, requests } = createMockTransport([badPayload, badPayload, badPayload]);

    let caught: unknown;
    try {
      await generateInitialProtocol({
        profile: createSampleProfile(),
        transport,
      });
    } catch (err) {
      caught = err;
    }

    expect(requests).toHaveLength(3);
    expect(caught).toBeInstanceOf(ProtocolValidationError);
    const validationErr = caught as ProtocolValidationError;
    expect(validationErr.validationErrors.length).toBeGreaterThan(0);
    expect(validationErr.validationErrors.some((e) => e.includes('volume_semanal_por_grupo["peito"]'))).toBe(true);
  });

  it('runPeriodicReview enforces versao === currentPlan.versao + 1 and respects disabledExerciseIds', async () => {
    const currentPlan = createValidSamplePlan();
    const wrongVersionPlan = createValidSamplePlan(); // still versao 1!
    wrongVersionPlan.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria.calorias_kcal += 300;
    const validV2 = createNextVersionPlan(currentPlan, 'revisao_20_dias');

    // Also test disabledExerciseIds: disable a catalog exercise NOT in validV2, plus test failure if in plan
    const disabledNotUsed = new Set(['levantamento_terra']);
    const aggregates = computeReviewAggregates(
      currentPlan,
      {
        workoutSessions: [],
        exerciseExecutions: [],
        setLogs: [],
        cardioLogs: [],
        mealLogs: [],
        hydrationLogs: [],
        sleepLogs: [],
        dailyCheckins: [],
      },
      '2027-01-04',
      '2027-01-23'
    );

    const { transport, requests } = createMockTransport([
      JSON.stringify({
        plano_ativo: wrongVersionPlan,
        relatorio_tecnico_markdown: '# Relatório',
        resumo_diferencas_markdown: '- Sem mudanças',
      }),
      JSON.stringify({
        plano_ativo: validV2,
        relatorio_tecnico_markdown: '# Relatório v2',
        resumo_diferencas_markdown: '- Versão atualizada para 2',
      }),
    ]);

    const res = await runPeriodicReview({
      currentPlan,
      aggregates,
      logsSummary: { sessoes: 8 },
      transport,
      model: 'gemini-4-carbon',
      disabledExerciseIds: disabledNotUsed,
    });

    expect(requests).toHaveLength(2);
    expect(requests[0].model).toBe('gemini-4-carbon');
    expect(requests[0].store).toBe(false);
    expect(requests[1].input as string).toContain('versao');
    expect(requests[1].input as string).toContain('Pesagens insuficientes');
    expect(res.plan.versao).toBe(2);
    expect(res.repairAttempts).toBe(1);
    expect(res.reportMarkdown).toContain('Relatório v2');
    expect(res.summaryDiffMarkdown).toContain('Versão atualizada');

    // Reject if a disabledExerciseId is still prescribed
    const disabledUsed = new Set(['supino_inclinado_halter']);
    const blockedTransport = createMockTransport([
      JSON.stringify({
        plano_ativo: validV2,
        relatorio_tecnico_markdown: '# R',
        resumo_diferencas_markdown: '# D',
      }),
    ]);

    await expect(
      runPeriodicReview({
        currentPlan,
        aggregates,
        logsSummary: {},
        transport: blockedTransport.transport,
        disabledExerciseIds: disabledUsed,
      })
    ).rejects.toBeInstanceOf(ProtocolValidationError);
  });

  it('replanFromProfile enforces versao === currentPlan.versao + 1 and disabledExerciseIds', async () => {
    const currentPlan = createValidSamplePlan();
    const updatedProfile = createSampleProfile();
    const validV2 = createNextVersionPlan(currentPlan, 'replanejamento_perfil');

    const { transport, requests } = createMockTransport([
      JSON.stringify({
        plano_ativo: validV2,
        resumo_diferencas_markdown: '- Replanejado conforme novo perfil',
      }),
    ]);

    const res = await replanFromProfile({
      currentPlan,
      updatedProfile,
      transport,
      disabledExerciseIds: new Set(['bom_dia_barra']),
    });

    expect(requests).toHaveLength(1);
    expect(requests[0].model).toBe('gemini-4-neon');
    expect(requests[0].store).toBe(false);
    expect(res.plan.versao).toBe(2);
    expect(res.repairAttempts).toBe(0);
    expect(res.summaryDiffMarkdown).toContain('Replanejado');

    // Must fail when versao is NOT incremented
    const badVersionTransport = createMockTransport([
      JSON.stringify({
        plano_ativo: currentPlan, // versao 1 instead of 2
        resumo_diferencas_markdown: 'Bad',
      }),
    ]);

    await expect(
      replanFromProfile({
        currentPlan,
        updatedProfile,
        transport: badVersionTransport.transport,
      })
    ).rejects.toBeInstanceOf(ProtocolValidationError);
  });
});

describe('macroVisionService & offline meal queue', () => {
  it('estimateMealFromPhotoOrText sends multimodal image + text blocks with gemini-helium and parses fibras_g', async () => {
    const mealJson = JSON.stringify({
      nome_refeicao: 'Almoço Proteico',
      itens: [
        {
          nome: 'Peito de frango grelhado',
          porcao_estimada: '180 g',
          carboidrato_g: 0,
          fibras_g: 0,
          proteina_g: 54,
          gordura_g: 5,
          calorias_kcal: 261,
        },
        {
          nome: 'Arroz branco + feijão carioca',
          porcao_estimada: '200 g + 100 g',
          carboidrato_g: 70,
          fibras_g: 9.5,
          proteina_g: 10,
          gordura_g: 1.5,
          calorias_kcal: 335,
        },
      ],
      carboidrato_g: 70,
      fibras_g: 9.5,
      proteina_g: 64,
      gordura_g: 6.5,
      calorias_kcal: 596,
      confianca: 'alta',
      observacao_curta: 'Boa densidade proteica e aporte de fibras.',
    });

    const { transport, requests } = createMockTransport([mealJson]);

    const res = await estimateMealFromPhotoOrText({
      imageBase64: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
      mimeType: 'image/jpeg',
      textDescription: 'Prato do almoço com frango, arroz e feijão',
      transport,
    });

    expect(requests).toHaveLength(1);
    expect(requests[0].model).toBe('gemini-helium');
    expect(requests[0].store).toBe(false);
    expect(Array.isArray(requests[0].input)).toBe(true);

    const parts = requests[0].input as Array<{ type: string; data?: string; mime_type?: string; text?: string }>;
    expect(parts.some((p) => p.type === 'image' && p.data === '/9j/4AAQSkZJRg==' && p.mime_type === 'image/jpeg')).toBe(
      true
    );
    expect(parts.some((p) => p.type === 'text' && p.text?.includes('frango, arroz e feijão'))).toBe(true);

    expect(res.nome_refeicao).toBe('Almoço Proteico');
    expect(res.fibras_g).toBe(9.5);
    expect(res.proteina_g).toBe(64);
    expect(res.carboidrato_g).toBe(70);
    expect(res.gordura_g).toBe(6.5);
    expect(res.calorias_kcal).toBe(596);
    expect(res.confianca).toBe('alta');
    expect(res.itens).toHaveLength(2);
  });

  it('compressImageToJpegBase64 safely falls back to base64 encoding in non-canvas environments', async () => {
    const blob = new Blob(['fake-image-bytes'], { type: 'image/png' });
    const compressed = await compressImageToJpegBase64(blob);
    expect(compressed.mimeType).toBe('image/jpeg');
    expect(compressed.base64.length).toBeGreaterThan(0);
  });

  it('queues offline meals, processes them into MealLogs, clears succeeded items, and marks failed items', async () => {
    const repo = new WebHyproRepository({ forceMemory: true });

    const photoItem = await queueOfflineMealEstimation(repo, {
      type: 'meal_photo',
      target_date: '2027-01-10',
      text_prompt: 'Pós-treino',
      image_base64: 'AQIDBA==',
      mime_type: 'image/jpeg',
    });
    const textItem = await queueOfflineMealEstimation(repo, {
      type: 'meal_text',
      target_date: '2027-01-10',
      text_prompt: '2 ovos e 2 fatias de pão integral',
      image_base64: null,
      mime_type: null,
    });
    const badItem = await queueOfflineMealEstimation(repo, {
      type: 'meal_text',
      target_date: '2027-01-11',
      text_prompt: 'Falha simulada',
      image_base64: null,
      mime_type: null,
    });

    expect(photoItem.status).toBe('pending');
    expect(textItem.status).toBe('pending');
    expect(badItem.status).toBe('pending');
    expect(await repo.getPendingAiQueue()).toHaveLength(3);
    await repo.updatePendingAiItem({ ...photoItem, status: 'processing' });

    const { transport } = createMockTransport([
      JSON.stringify({
        nome_refeicao: 'Shake Pós-Treino',
        itens: [],
        carboidrato_g: 45,
        fibras_g: 4,
        proteina_g: 32,
        gordura_g: 4,
        calorias_kcal: 344,
        confianca: 'alta',
        observacao_curta: 'Bom pós-treino.',
      }),
      JSON.stringify({
        nome_refeicao: 'Café da Manhã',
        itens: [],
        carboidrato_g: 28,
        fibras_g: 5,
        proteina_g: 18,
        gordura_g: 11,
        calorias_kcal: 283,
        confianca: 'media',
        observacao_curta: 'Estimativa padrão.',
      }),
      new Error('Network offline'),
    ]);

    const outcome = await processPendingMealQueue({ repo, transport });
    expect(outcome).toEqual({ processed: 2, failed: 1 });

    const savedMeals = await repo.getMealLogs('2027-01-10', '2027-01-11');
    expect(savedMeals).toHaveLength(2);
    expect(savedMeals.find((m) => m.nome_refeicao === 'Shake Pós-Treino')?.origem_registro).toBe('foto_gemini');
    expect(savedMeals.find((m) => m.nome_refeicao === 'Café da Manhã')?.origem_registro).toBe('texto_gemini');
    expect(savedMeals.find((m) => m.nome_refeicao === 'Café da Manhã')?.fibras_g).toBe(5);

    const remainingQueue = await repo.getPendingAiQueue();
    expect(remainingQueue).toHaveLength(1);
    expect(remainingQueue[0].id).toBe(badItem.id);
    expect(remainingQueue[0].status).toBe('failed');
    expect(remainingQueue[0].error_message).toContain('Network offline');
  });
});

describe('avatarAssistantService (BayGym Companion)', () => {
  it('generateAvatarInsight uses store:false and gemini-helium to return read-only AvatarInsight', async () => {
    const summary: AvatarContextSummary = {
      userName: 'Janio',
      dateIso: '2027-01-10',
      streakDays: 7,
      level: 4,
      prAchievedRecently: true,
      prExerciseName: 'Supino Inclinado com Halteres',
      hydrationPctToday: 95,
    };

    const { transport, requests } = createMockTransport([
      JSON.stringify({
        mood: 'pr',
        message: 'Olá, Janio! Novo recorde no Supino Inclinado com ótima constância de 7 dias. Mantenha o descanso e a hidratação hoje.',
      }),
    ]);

    const insight = await generateAvatarInsight({ summary, transport });

    expect(requests).toHaveLength(1);
    expect(requests[0].model).toBe('gemini-helium');
    expect(requests[0].store).toBe(false);
    expect(insight.source).toBe('gemini');
    expect(insight.mood).toBe('pr');
    expect(insight.message).toContain('Supino Inclinado');
    expect(insight.id).toBeTruthy();
    expect(insight.created_at).toBeTruthy();
  });

  it('buildLocalDeterministicInsight works 100% offline with accurate moods and BayGym tone', () => {
    const redPain = buildLocalDeterministicInsight({
      dateIso: '2027-01-10',
      streakDays: 4,
      level: 2,
      painAlertZone: 'vermelho',
      painExerciseName: 'Agachamento Livre',
    });
    expect(redPain.source).toBe('local');
    expect(redPain.mood).toBe('atencao');
    expect(redPain.message).toMatch(/paus|avaliação|interromp/i);

    const deload = buildLocalDeterministicInsight({
      dateIso: '2027-01-10',
      streakDays: 10,
      level: 5,
      isDeloadActive: true,
    });
    expect(deload.source).toBe('local');
    expect(deload.mood).toBe('deload');

    const pr = buildLocalDeterministicInsight({
      dateIso: '2027-01-10',
      streakDays: 5,
      level: 3,
      prAchievedRecently: true,
      prExerciseName: 'Leg Press 45°',
    });
    expect(pr.mood).toBe('pr');
    expect(pr.message).toContain('Leg Press 45°');

    const calibracao = buildLocalDeterministicInsight({
      dateIso: '2027-01-10',
      streakDays: 3,
      level: 2,
      calibracaoRirPendente: true,
    });
    expect(calibracao.mood).toBe('calibracao');

    const turbo = buildLocalDeterministicInsight({
      dateIso: '2027-01-10',
      streakDays: 6,
      level: 3,
      lastSetProximityScore: 92,
    });
    expect(turbo.mood).toBe('turbo');

    const neutral = buildLocalDeterministicInsight({
      dateIso: '2027-01-10',
      streakDays: 1,
      level: 1,
    });
    expect(neutral.mood).toBe('neutro');
    expect(neutral.message.length).toBeGreaterThan(10);
  });
});
