import type { AxialLoad, MuscleGroup } from './catalog';

export type DayOfWeek =
  | 'segunda'
  | 'terca'
  | 'quarta'
  | 'quinta'
  | 'sexta'
  | 'sabado'
  | 'domingo';

export const DAYS_OF_WEEK: readonly DayOfWeek[] = [
  'segunda',
  'terca',
  'quarta',
  'quinta',
  'sexta',
  'sabado',
  'domingo',
] as const;

export type ExperienceLevel =
  | 'iniciante'
  | 'destreinado_retorno'
  | 'intermediario'
  | 'avancado';

export type BiologicalSex = 'masculino' | 'feminino' | 'outro';

export type PhaseType =
  | 'adaptacao'
  | 'acumulacao'
  | 'intensificacao'
  | 'especializacao'
  | 'mini_cut'
  | 'manutencao'
  | 'deload';

export type ActiveMesocyclePhaseType = Exclude<PhaseType, 'deload'>;

export interface MetaObjetivo {
  descricao?: string | null;
  valor_alvo?: number | null;
  unidade?: string | null;
  prazo_semanas?: number | null;
  data_alvo?: string | null;
}

export type DurationPerDayMap = Partial<Record<DayOfWeek, number | null>>;

export interface PerfilResumo {
  objetivo_principal: string;
  meta_objetivo?: MetaObjetivo | null;
  nivel_experiencia: ExperienceLevel;
  disponibilidade_dias_semana: number;
  disponibilidade_dias_semana_lista: DayOfWeek[];
  duracao_sessao_min: { min: number; max: number };
  duracao_por_dia_min?: DurationPerDayMap | null;
  janela_horario_preferencial?: string | null;
  peso_referencia_kg?: number | null;
  gordura_corporal_estimada_pct?: number | null;
  altura_cm?: number | null;
  sexo?: BiologicalSex;
  restricoes_movimento: string[];
  equipamentos?: string;
}

export interface MacrocyclePhase {
  id: string;
  nome: string;
  tipo: PhaseType;
  semanas_inicio: number;
  semanas_fim: number;
  foco: string;
  volume_alvo_faixa: string;
  rir_alvo_faixa: string;
  reps_compostos: string;
  reps_isoladores: string;
  descanso_compostos_seg: string;
  estrategia_nutricional: string;
  condicional: boolean;
  condicao_ativacao?: string | null;
}

export interface DayScheduleSlot {
  dia_semana: DayOfWeek;
  tipo_dia: 'treino' | 'descanso_cardio' | 'descanso_total';
  sessao_id: string | null;
}

export interface WarmupSetPrescription {
  pct_carga_trabalho: number;
  reps: string;
  descanso_seg: number;
}

export interface IndividualSet {
  tipo_serie: 'trabalho' | 'drop_set' | 'ate_falha';
  reps_alvo: number;
  rir_alvo: number;
  carga_alvo_kg: number | null;
  descanso_seg: number;
}

export interface PrescribedExercise {
  series_personalizadas?: IndividualSet[];
  exercicio_id: string;
  ordem: number;
  nome: string;
  grupo_primario: MuscleGroup;
  grupos_sinergistas: MuscleGroup[];
  padrao_movimento: string;
  carga_axial: AxialLoad;
  equipamento?: string;
  possui_modelo_3d?: boolean;
  series_aquecimento_sugeridas: WarmupSetPrescription[];
  series_validas_base: number;
  reps_alvo_min: number;
  reps_alvo_max: number;
  rir_alvo_min: number;
  rir_alvo_max: number;
  descanso_alvo_seg: number;
  descanso_min_seg?: number;
  descanso_max_seg?: number;
  tipo_serie_padrao: 'trabalho';
  permite_serie_calibracao?: boolean;
  notas_tecnicas_biomecanica?: string;
}

export interface PrescribedWorkoutSession {
  sessao_id: string;
  nome: string;
  dia_semana: DayOfWeek;
  duracao_alvo_min: number;
  exercicios: PrescribedExercise[];
}

export type MealSlotCategory = 'cafe' | 'almoco' | 'lanche' | 'jantar' | 'ceia' | 'outro';

export interface RestDayNutritionTarget {
  calorias_kcal: number;
  proteina_g: number;
  carboidrato_g: number;
  gordura_g: number;
  fibras_g: number;
}

export interface MealPlanSlot {
  id: string;
  nome: string;
  categoria: MealSlotCategory;
  horario_sugerido?: string | null;
  calorias_kcal: number;
  proteina_g: number;
  carboidrato_g: number;
  gordura_g: number;
  fibras_g: number;
  alimentos_sugeridos?: string | null;
  dias_aplicaveis?: 'todos' | 'treino' | 'descanso';
}

export interface DailyNutritionTarget {
  calorias_kcal: number;
  proteina_g: number;
  carboidrato_g: number;
  gordura_g: number;
  fibras_g: number;
  diferenciar_dia_treino_descanso: boolean;
  metas_dia_descanso?: RestDayNutritionTarget | null;
  plano_refeicoes?: MealPlanSlot[];
  observacao?: string;
}

export interface CardioPrescription {
  frequencia_semanal: number;
  duracao_sessao_min: number;
  modalidades_sugeridas: string[];
  intensidade: string;
  impacto: 'baixo' | 'moderado' | 'alto';
  relacao_treino: string;
  dias_sugeridos?: DayOfWeek[] | null;
}

export interface CreatineSupplement {
  nome: 'Creatina Monohidratada';
  dose: string;
  frequencia: string;
  observacao: string;
}

export interface WeeklyDynamicTarget {
  semana_mesociclo: number;
  foco_semana: string;
  rir_alvo_compostos: string;
  rir_alvo_isoladores: string;
  ajustes_series_por_exercicio: Record<string, number>;
  volume_semanal_total_series_validas: number;
  volume_semanal_por_grupo: Record<string, number>;
  peso_corporal_meta_kg: number | null;
  peso_corporal_faixa_min_kg: number | null;
  peso_corporal_faixa_max_kg: number | null;
  observacao_peso?: string;
  incluir_calibracao_rir: boolean;
}

export interface TemporaryOverride {
  ativo: boolean;
  tipo: 'deload' | 'retomada_pos_pausa' | 'ajuste_sono' | null;
  data_inicio: string | null;
  data_fim: string | null;
  multiplicador_series: number | null;
  rir_alvo: string | null;
  auto_reverter: boolean;
  motivo: string | null;
}

export interface BlockedExerciseEntry {
  exercicio_id: string;
  nome: string;
  motivo: string;
  data_bloqueio: string;
  origem?: 'auditoria_agente' | 'usuario_manual';
}

export interface ControlState {
  sinal_pendente_dieta: string | null;
  sinal_pendente_volume: Record<string, unknown> | null;
  mediana_fadiga_pessoal: number | null;
  exercicios_bloqueados: BlockedExerciseEntry[];
  ultima_calibracao_rir: string | null;
  tendencia_peso_28_40d_kg_sem: number | null;
  data_inicio_creatina?: string | null;
  alerta_clinico_resumo?: string | null;
}

export type AdjustmentEventType =
  | 'planejamento_inicial'
  | 'revisao_20_dias'
  | 'revisao_periodica'
  | 'replanejamento_perfil'
  | 'alerta_clinico_intraciclo';

export interface AdjustmentHistoryEntry {
  versao: number;
  data: string;
  tipo_evento: AdjustmentEventType;
  resumo_alteracoes: string[];
  justificativa_evidencia: string;
  orientacao_clinica_curta?: string | null;
}

export interface PlanoAtivo {
  schema_version: '1.1.0';
  versao: number;
  intervalo_revisao_dias: number | null;
  data_criacao: string;
  data_proxima_revisao: string | null;
  perfil_resumo: PerfilResumo;
  macrociclo_anual: {
    duracao_semanas: number;
    fases: MacrocyclePhase[];
  };
  mesociclo_ativo: {
    id: string;
    nome: string;
    tipo_fase: ActiveMesocyclePhaseType;
    duracao_semanas: number;
    semana_atual: number;
    parametros_fixos_ciclo: {
      divisao_treino: string;
      dias_semana_mapa: DayScheduleSlot[];
      grupos_musculares_canonicos: MuscleGroup[];
      volume_semanal_base_por_grupo: Record<string, number>;
      volume_efetivo_estimado_base_por_grupo: Record<string, number>;
      protocolo_aquecimento_especifico: {
        aquecimento_geral_min: number;
        mobilidade_dinamica: string;
        primeiro_composto_por_padrao: Array<{
          serie: number;
          pct_carga_trabalho: number;
          reps: string;
          descanso_seg: number;
          rir_minimo: number;
        }>;
        exercicios_subsequentes_mesmo_grupo: string;
        regra_registro_app: string;
      };
      regra_progressao: Record<string, unknown>;
      regras_decisao: {
        gate_clinico_dor: unknown;
        gatilhos_deload: string;
        gatilhos_ajuste_volume: string;
        gatilhos_troca_exercicio: string;
        gatilhos_nutricao: string;
      };
      [key: string]: unknown;
    };
    metas_diarias_e_por_serie: {
      nutricao_diaria: DailyNutritionTarget;
      hidratacao_meta_ml: number;
      sono_horas_meta: { min: number; ideal: number };
      cardio_prescricao: CardioPrescription;
      suplementacao_diaria: CreatineSupplement[];
      sessoes_treino: PrescribedWorkoutSession[];
    };
    metas_semanais_dinamicas: WeeklyDynamicTarget[];
  };
  override_temporario: TemporaryOverride;
  estado_controle: ControlState;
  historico_ajustes: AdjustmentHistoryEntry[];
}
