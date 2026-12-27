import { getCatalogExercise } from './exerciseCatalog';
import { resolveExerciseWeeklyDelta } from '@/core/engine/schemaValidator';
import { CANONICAL_MUSCLE_GROUPS } from '@/core/types/catalog';
import type {
  DayOfWeek,
  PlanoAtivo,
  PrescribedExercise,
  PrescribedWorkoutSession,
  WarmupSetPrescription,
  WeeklyDynamicTarget,
} from '@/core/types/protocol';

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

const COMPOUND_WARMUP: WarmupSetPrescription[] = [
  { pct_carga_trabalho: 50, reps: '8', descanso_seg: 60 },
  { pct_carga_trabalho: 70, reps: '5', descanso_seg: 90 },
  { pct_carga_trabalho: 85, reps: '2', descanso_seg: 90 },
];

const LIGHT_WARMUP: WarmupSetPrescription[] = [
  { pct_carga_trabalho: 60, reps: '8', descanso_seg: 60 },
];

function makeExercise(
  exercicioId: string,
  ordem: number,
  config: {
    series: number;
    repsMin: number;
    repsMax: number;
    rirMin: number;
    rirMax: number;
    restSeg: number;
    warmup?: WarmupSetPrescription[];
  }
): PrescribedExercise {
  const item = getCatalogExercise(exercicioId);
  if (!item) {
    throw new Error(`Exercício canônico não encontrado no catálogo: ${exercicioId}`);
  }
  return {
    exercicio_id: item.exercicio_id,
    ordem,
    nome: item.nome,
    grupo_primario: item.grupo_primario,
    grupos_sinergistas: [...item.grupos_sinergistas],
    padrao_movimento: item.padrao_movimento,
    carga_axial: item.carga_axial,
    equipamento: item.equipamento,
    possui_modelo_3d: item.possui_modelo_3d,
    series_aquecimento_sugeridas: config.warmup ?? [],
    series_validas_base: config.series,
    reps_alvo_min: config.repsMin,
    reps_alvo_max: config.repsMax,
    rir_alvo_min: config.rirMin,
    rir_alvo_max: config.rirMax,
    descanso_alvo_seg: config.restSeg,
    tipo_serie_padrao: 'trabalho',
    permite_serie_calibracao: item.permite_serie_calibracao,
    notas_tecnicas_biomecanica: item.cues_padrao,
  };
}

/**
 * Generates a 100% schema-valid v1.1.0 PPLUL 5x/week protocol using exclusively canonical IDs
 * from `EXERCISE_CATALOG`. Showcases both real `.glb` 3D anatomical models and machine exercises
 * (objective anatomical SVG map fallback) across every session.
 */
export function createDemoPlanoAtivoV1_1(todayIso: string): PlanoAtivo {
  const creationDate = todayIso.slice(0, 10);
  const nextReviewDate = addDaysIso(creationDate, 20);
  const goalDate = addDaysIso(creationDate, 168);

  const sessoes: PrescribedWorkoutSession[] = [
    {
      sessao_id: 'push_a',
      nome: 'Push A — Peito, Ombros e Tríceps',
      dia_semana: 'segunda',
      duracao_alvo_min: 60,
      exercicios: [
        makeExercise('supino_inclinado_halter', 1, {
          series: 3,
          repsMin: 8,
          repsMax: 12,
          rirMin: 1,
          rirMax: 2,
          restSeg: 150,
          warmup: COMPOUND_WARMUP,
        }),
        makeExercise('flexao_solo', 2, {
          series: 3,
          repsMin: 10,
          repsMax: 15,
          rirMin: 1,
          rirMax: 2,
          restSeg: 90,
        }),
        makeExercise('desenvolvimento_halter', 3, {
          series: 3,
          repsMin: 8,
          repsMax: 12,
          rirMin: 1,
          rirMax: 2,
          restSeg: 120,
          warmup: LIGHT_WARMUP,
        }),
        makeExercise('elevacao_lateral_halter', 4, {
          series: 3,
          repsMin: 12,
          repsMax: 16,
          rirMin: 1,
          rirMax: 2,
          restSeg: 75,
        }),
        makeExercise('triceps_frances_overhead', 5, {
          series: 3,
          repsMin: 10,
          repsMax: 14,
          rirMin: 1,
          rirMax: 2,
          restSeg: 90,
        }),
      ],
    },
    {
      sessao_id: 'pull_a',
      nome: 'Pull A — Costas, Bíceps e Core',
      dia_semana: 'terca',
      duracao_alvo_min: 60,
      exercicios: [
        makeExercise('remada_curvada_barra', 1, {
          series: 3,
          repsMin: 6,
          repsMax: 10,
          rirMin: 2,
          rirMax: 3,
          restSeg: 150,
          warmup: COMPOUND_WARMUP,
        }),
        makeExercise('puxada_alta_aberta', 2, {
          series: 3,
          repsMin: 8,
          repsMax: 12,
          rirMin: 1,
          rirMax: 2,
          restSeg: 120,
        }),
        makeExercise('remada_apoiada_peito', 3, {
          series: 2,
          repsMin: 10,
          repsMax: 14,
          rirMin: 1,
          rirMax: 2,
          restSeg: 90,
        }),
        makeExercise('rosca_direta_barra_w', 4, {
          series: 3,
          repsMin: 10,
          repsMax: 14,
          rirMin: 1,
          rirMax: 2,
          restSeg: 75,
        }),
        makeExercise('abdominal_crunch', 5, {
          series: 3,
          repsMin: 12,
          repsMax: 18,
          rirMin: 1,
          rirMax: 2,
          restSeg: 60,
        }),
      ],
    },
    {
      sessao_id: 'legs_a',
      nome: 'Legs A — Quadríceps, Posterior e Panturrilha',
      dia_semana: 'quarta',
      duracao_alvo_min: 60,
      exercicios: [
        makeExercise('agachamento_livre', 1, {
          series: 3,
          repsMin: 6,
          repsMax: 10,
          rirMin: 2,
          rirMax: 3,
          restSeg: 180,
          warmup: COMPOUND_WARMUP,
        }),
        makeExercise('rdl_barra_halter', 2, {
          series: 3,
          repsMin: 8,
          repsMax: 12,
          rirMin: 2,
          rirMax: 3,
          restSeg: 150,
          warmup: LIGHT_WARMUP,
        }),
        makeExercise('cadeira_extensora', 3, {
          series: 3,
          repsMin: 10,
          repsMax: 15,
          rirMin: 1,
          rirMax: 2,
          restSeg: 90,
        }),
        makeExercise('cadeira_flexora_sentado', 4, {
          series: 3,
          repsMin: 10,
          repsMax: 14,
          rirMin: 1,
          rirMax: 2,
          restSeg: 90,
        }),
        makeExercise('panturrilha_em_pe', 5, {
          series: 4,
          repsMin: 10,
          repsMax: 15,
          rirMin: 1,
          rirMax: 2,
          restSeg: 75,
        }),
      ],
    },
    {
      sessao_id: 'upper_b',
      nome: 'Upper B — Superiores Equilibrado',
      dia_semana: 'quinta',
      duracao_alvo_min: 55,
      exercicios: [
        makeExercise('supino_reto_maquina', 1, {
          series: 3,
          repsMin: 8,
          repsMax: 12,
          rirMin: 1,
          rirMax: 2,
          restSeg: 120,
          warmup: COMPOUND_WARMUP,
        }),
        makeExercise('puxada_neutra_fechada', 2, {
          series: 3,
          repsMin: 8,
          repsMax: 12,
          rirMin: 1,
          rirMax: 2,
          restSeg: 120,
          warmup: LIGHT_WARMUP,
        }),
        makeExercise('elevacao_lateral_halter', 3, {
          series: 3,
          repsMin: 12,
          repsMax: 16,
          rirMin: 1,
          rirMax: 2,
          restSeg: 75,
        }),
        makeExercise('rosca_martelo_halter', 4, {
          series: 3,
          repsMin: 10,
          repsMax: 14,
          rirMin: 1,
          rirMax: 2,
          restSeg: 75,
        }),
        makeExercise('triceps_pulley_corda', 5, {
          series: 3,
          repsMin: 10,
          repsMax: 15,
          rirMin: 1,
          rirMax: 2,
          restSeg: 75,
        }),
      ],
    },
    {
      sessao_id: 'lower_b',
      nome: 'Lower B — Pernas, Glúteos e Core',
      dia_semana: 'sexta',
      duracao_alvo_min: 55,
      exercicios: [
        makeExercise('leg_press_45', 1, {
          series: 3,
          repsMin: 8,
          repsMax: 12,
          rirMin: 1,
          rirMax: 2,
          restSeg: 150,
          warmup: COMPOUND_WARMUP,
        }),
        makeExercise('elevacao_pelvica', 2, {
          series: 3,
          repsMin: 8,
          repsMax: 12,
          rirMin: 1,
          rirMax: 2,
          restSeg: 120,
          warmup: LIGHT_WARMUP,
        }),
        makeExercise('afundo_reverso', 3, {
          series: 3,
          repsMin: 10,
          repsMax: 12,
          rirMin: 1,
          rirMax: 2,
          restSeg: 120,
        }),
        makeExercise('panturrilha_em_pe', 4, {
          series: 4,
          repsMin: 10,
          repsMax: 15,
          rirMin: 1,
          rirMax: 2,
          restSeg: 75,
        }),
        makeExercise('prancha_com_carga', 5, {
          series: 3,
          repsMin: 1,
          repsMax: 1,
          rirMin: 2,
          rirMax: 3,
          restSeg: 60,
        }),
      ],
    },
  ];

  // Compute exact base and effective volumes deterministically
  const baseVolume: Record<string, number> = {};
  const effectiveVolume: Record<string, number> = {};
  for (const g of CANONICAL_MUSCLE_GROUPS) {
    baseVolume[g] = 0;
    effectiveVolume[g] = 0;
  }

  for (const s of sessoes) {
    for (const ex of s.exercicios) {
      baseVolume[ex.grupo_primario] += ex.series_validas_base;
      effectiveVolume[ex.grupo_primario] += ex.series_validas_base;
      for (const syn of ex.grupos_sinergistas) {
        effectiveVolume[syn] = (effectiveVolume[syn] ?? 0) + ex.series_validas_base * 0.5;
      }
    }
  }

  const weekDefs: Array<{
    semana: number;
    foco: string;
    rirCompostos: string;
    rirIsoladores: string;
    ajustes: Record<string, number>;
    calibracao: boolean;
  }> = [
    {
      semana: 1,
      foco: 'Introdução e calibração de cargas iniciais com técnica limpa',
      rirCompostos: '2-3',
      rirIsoladores: '1-2',
      ajustes: {},
      calibracao: false,
    },
    {
      semana: 2,
      foco: 'Progressão de repetições e adição controlada de volume em peito e costas',
      rirCompostos: '1-2',
      rirIsoladores: '1-2',
      ajustes: {
        'push_a:supino_inclinado_halter': 1,
        'pull_a:puxada_alta_aberta': 1,
      },
      calibracao: false,
    },
    {
      semana: 3,
      foco: 'Acúmulo de volume + calibração controlada de percepção de RIR em isoladores seguros',
      rirCompostos: '1-2',
      rirIsoladores: '0-1',
      ajustes: {
        'push_a:supino_inclinado_halter': 1,
        'pull_a:puxada_alta_aberta': 1,
        'legs_a:cadeira_extensora': 1,
        'legs_a:cadeira_flexora_sentado': 1,
      },
      calibracao: true,
    },
    {
      semana: 4,
      foco: 'Pico do mesociclo antes da revisão científica de 20 dias',
      rirCompostos: '1-2',
      rirIsoladores: '0-1',
      ajustes: {
        'push_a:supino_inclinado_halter': 1,
        'pull_a:puxada_alta_aberta': 1,
        'legs_a:cadeira_extensora': 1,
        'legs_a:cadeira_flexora_sentado': 1,
        'upper_b:elevacao_lateral_halter': 1,
      },
      calibracao: false,
    },
  ];

  const metasSemanais: WeeklyDynamicTarget[] = weekDefs.map((w) => {
    const volGrupo: Record<string, number> = {};
    for (const g of CANONICAL_MUSCLE_GROUPS) {
      volGrupo[g] = 0;
    }
    let total = 0;
    for (const s of sessoes) {
      for (const ex of s.exercicios) {
        const delta = resolveExerciseWeeklyDelta(w.ajustes, s.sessao_id, ex.exercicio_id);
        const eff = ex.series_validas_base + delta;
        volGrupo[ex.grupo_primario] += eff;
        total += eff;
      }
    }

    return {
      semana_mesociclo: w.semana,
      foco_semana: w.foco,
      rir_alvo_compostos: w.rirCompostos,
      rir_alvo_isoladores: w.rirIsoladores,
      ajustes_series_por_exercicio: w.ajustes,
      volume_semanal_total_series_validas: total,
      volume_semanal_por_grupo: volGrupo,
      peso_corporal_meta_kg: 78 + (w.semana - 1) * 0.2,
      peso_corporal_faixa_min_kg: 77.5,
      peso_corporal_faixa_max_kg: 79.2,
      observacao_peso: 'Ganho controlado de ~0,25% do peso corporal por semana (opcional).',
      incluir_calibracao_rir: w.calibracao,
    };
  });

  const availableDays: DayOfWeek[] = ['segunda', 'terca', 'quarta', 'quinta', 'sexta'];

  return {
    schema_version: '1.1.0',
    versao: 1,
    intervalo_revisao_dias: 20,
    data_criacao: creationDate,
    data_proxima_revisao: nextReviewDate,
    perfil_resumo: {
      objetivo_principal: 'Hipertrofia muscular com progressão sustentável',
      meta_objetivo: {
        descricao: 'Ganhar 4 kg de massa magra com técnica limpa e controle de fadiga',
        valor_alvo: 4,
        unidade: 'kg',
        prazo_semanas: 24,
        data_alvo: goalDate,
      },
      nivel_experiencia: 'intermediario',
      disponibilidade_dias_semana: 5,
      disponibilidade_dias_semana_lista: availableDays,
      duracao_sessao_min: { min: 50, max: 65 },
      duracao_por_dia_min: {
        segunda: 60,
        terca: 60,
        quarta: 60,
        quinta: 60,
        sexta: 60,
        sabado: null,
        domingo: null,
      },
      janela_horario_preferencial: '07:00 - 08:30',
      peso_referencia_kg: 78,
      gordura_corporal_estimada_pct: 16,
      altura_cm: 178,
      sexo: 'masculino',
      restricoes_movimento: [],
      equipamentos: 'Academia completa (barras, halteres, máquinas e cabos)',
    },
    macrociclo_anual: {
      duracao_semanas: 52,
      fases: [
        {
          id: 'fase_1_acumulacao',
          nome: 'Acumulação Hipertrofia Base',
          tipo: 'acumulacao',
          semanas_inicio: 1,
          semanas_fim: 12,
          foco: 'Construção de volume efetivo e dupla progressão com alta qualidade técnica',
          volume_alvo_faixa: '10-16 séries diretas/grupo/sem',
          rir_alvo_faixa: '1-2 RIR',
          reps_compostos: '6-12',
          reps_isoladores: '10-16',
          descanso_compostos_seg: '120-180s',
          estrategia_nutricional: 'Superávit leve (+200 kcal), proteína 1,8-2,0 g/kg',
          condicional: false,
          condicao_ativacao: null,
        },
        {
          id: 'fase_2_deload',
          nome: 'Deload Reativo / Programado',
          tipo: 'deload',
          semanas_inicio: 13,
          semanas_fim: 13,
          foco: 'Dissipação de fadiga sistêmica mantendo cargas em 3-4 RIR',
          volume_alvo_faixa: '50% do volume habitual',
          rir_alvo_faixa: '3-4 RIR',
          reps_compostos: '6-10',
          reps_isoladores: '10-12',
          descanso_compostos_seg: '120s',
          estrategia_nutricional: 'Manutenção calórica com proteína preservada',
          condicional: true,
          condicao_ativacao: 'Fadiga >= 4/5 ou queda de e1RM em >= 2 sessões',
        },
      ],
    },
    mesociclo_ativo: {
      id: 'meso_1_pplul',
      nome: 'Mesociclo 1 — PPLUL 5x Acumulação',
      tipo_fase: 'acumulacao',
      duracao_semanas: 4,
      semana_atual: 1,
      parametros_fixos_ciclo: {
        divisao_treino: 'PPLUL 5x (Push / Pull / Legs / Upper / Lower)',
        dias_semana_mapa: [
          { dia_semana: 'segunda', tipo_dia: 'treino', sessao_id: 'push_a' },
          { dia_semana: 'terca', tipo_dia: 'treino', sessao_id: 'pull_a' },
          { dia_semana: 'quarta', tipo_dia: 'treino', sessao_id: 'legs_a' },
          { dia_semana: 'quinta', tipo_dia: 'treino', sessao_id: 'upper_b' },
          { dia_semana: 'sexta', tipo_dia: 'treino', sessao_id: 'lower_b' },
          { dia_semana: 'sabado', tipo_dia: 'descanso_cardio', sessao_id: null },
          { dia_semana: 'domingo', tipo_dia: 'descanso_total', sessao_id: null },
        ],
        grupos_musculares_canonicos: [...CANONICAL_MUSCLE_GROUPS],
        volume_semanal_base_por_grupo: baseVolume,
        volume_efetivo_estimado_base_por_grupo: effectiveVolume,
        protocolo_aquecimento_especifico: {
          aquecimento_geral_min: 5,
          mobilidade_dinamica: 'Mobilidade articular leve para ombros, quadril e coluna torácica (3 min).',
          primeiro_composto_por_padrao: [
            { serie: 1, pct_carga_trabalho: 50, reps: '8', descanso_seg: 60, rir_minimo: 6 },
            { serie: 2, pct_carga_trabalho: 70, reps: '5', descanso_seg: 90, rir_minimo: 5 },
            { serie: 3, pct_carga_trabalho: 85, reps: '2', descanso_seg: 90, rir_minimo: 4 },
          ],
          exercicios_subsequentes_mesmo_grupo: '1 série leve de reconhecimento (60% carga) ou iniciar direto se já aquecido.',
          regra_registro_app: 'Séries de aquecimento são registradas separadamente e nunca contam no volume semanal.',
        },
        regra_progressao: {
          metodo: 'Dupla progressão com amplitude completa',
          criterio_subida_carga: 'Atingir o topo da faixa de reps em todas as séries válidas com RIR na faixa e ROM completa (+2,5 kg a +5 kg).',
        },
        regras_decisao: {
          gate_clinico_dor: 'Verde (0-2), Amarelo (3-4 por >=2 sessões: adaptar biomecânica), Vermelho (>=5 ou red flag: interromper e avaliar).',
          gatilhos_deload: 'Fadiga mediana >= 4/5 ou regressão de e1RM em >= 2 grupos simultâneos.',
          gatilhos_ajuste_volume: 'Aumentar +1 a +2 séries/semana apenas com recuperação adequada e aderência >= 80%.',
          gatilhos_troca_exercicio: 'Dor persistente amarela ou limitação de equipamento com substituição canônica equivalente.',
          gatilhos_nutricao: 'Ajustar ±150 kcal somente com tendência OLS válida em 28-40 dias (>= 3 pesagens/sem).',
        },
      },
      metas_diarias_e_por_serie: {
        nutricao_diaria: {
          calorias_kcal: 2750,
          proteina_g: 155,
          carboidrato_g: 365,
          gordura_g: 74,
          fibras_g: 38,
          diferenciar_dia_treino_descanso: false,
          observacao: 'Distribuir proteína em 3 a 5 refeições (30-45 g por refeição).',
        },
        hidratacao_meta_ml: 3200,
        sono_horas_meta: { min: 7, ideal: 8 },
        cardio_prescricao: {
          frequencia_semanal: 3,
          duracao_sessao_min: 25,
          modalidades_sugeridas: ['Caminhada Inclinada', 'Bicicleta Ergométrica', 'Elíptico'],
          intensidade: 'Z2 (conversa confortável, ~60-70% FCmáx)',
          impacto: 'baixo',
          relacao_treino: 'Preferencialmente em dias de superiores, descanso ou separado >= 3h de pernas.',
          dias_sugeridos: ['terca', 'quinta', 'sabado'],
        },
        suplementacao_diaria: [
          {
            nome: 'Creatina Monohidratada',
            dose: '5 g/dia',
            frequencia: 'diaria',
            observacao: 'Uso contínuo diário no mesmo horário para saturação muscular.',
          },
        ],
        sessoes_treino: sessoes,
      },
      metas_semanais_dinamicas: metasSemanais,
    },
    override_temporario: {
      ativo: false,
      tipo: null,
      data_inicio: null,
      data_fim: null,
      multiplicador_series: null,
      rir_alvo: null,
      auto_reverter: true,
      motivo: null,
    },
    estado_controle: {
      sinal_pendente_dieta: null,
      sinal_pendente_volume: null,
      mediana_fadiga_pessoal: null,
      exercicios_bloqueados: [],
      ultima_calibracao_rir: null,
      tendencia_peso_28_40d_kg_sem: null,
      data_inicio_creatina: creationDate,
      alerta_clinico_resumo: null,
    },
    historico_ajustes: [
      {
        versao: 1,
        data: creationDate,
        tipo_evento: 'planejamento_inicial',
        resumo_alteracoes: [
          'Protocolo modelo PPLUL 5x/semana v1.1.0 inicializado no BayGym.',
          'Mix de modelos anatômicos 3D (.glb) e máquinas com mapa anatômico técnico.',
        ],
        justificativa_evidencia:
          'Frequência 2x/semana por grupo muscular com volume moderado (10-16 séries), dupla progressão e controle de carga axial.',
        orientacao_clinica_curta: null,
      },
    ],
  };
}
