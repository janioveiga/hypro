import type { ExtraMeasurements, InitialMeasurements } from './measurements';
import type { IndividualSet, DayOfWeek, DurationPerDayMap, ExperienceLevel, BiologicalSex, MetaObjetivo } from './protocol';

export type SetType = 'aquecimento' | 'calibracao' | IndividualSet['tipo_serie'];
export const setLabels: Record<SetType, string> = {
  aquecimento: 'Aquecimento', trabalho: 'Trabalho', calibracao: 'Calibração',
  drop_set: 'Drop set', ate_falha: 'Até a falha',
};
export type SetStatus = 'concluida' | 'pulada' | 'extra';
export type RomRating = 'completa' | 'parcial' | 'comprometida';

export type RedFlag =
  | 'dor_subita_estalo'
  | 'irradiacao_formigamento'
  | 'inchaco_articular'
  | 'perda_aguda_forca_rom'
  | 'dor_noturna';

export type CardioIntensity = 'Z2' | 'moderada' | 'alta';
export type CardioImpact = 'baixo' | 'moderado' | 'alto';
export type CardioTrainingRelation = 'antes' | 'pos' | 'separado_3h+' | 'descanso';

export type MealOrigin = 'manual' | 'foto_gemini' | 'texto_gemini' | 'foto_ia' | 'texto_ia' | 'favorito';
export type HydrationMode = 'copos' | 'estimativa_fim_dia';
export type ExceptionType = 'nenhuma' | 'doenca' | 'viagem' | 'semana_atipica' | 'outra';

export interface UserProfile {
  medidas_iniciais?: InitialMeasurements;
  modo?: 'manual' | 'assistente';
  id: 'default';
  nome: string;
  idade: number;
  sexo: BiologicalSex;
  altura_cm: number | null;
  peso_inicial_kg: number | null;
  gordura_corporal_estimada_pct: number | null;
  objetivo_principal: string;
  meta_objetivo: MetaObjetivo | null;
  nivel_experiencia: ExperienceLevel;
  disponibilidade_dias_semana_lista: DayOfWeek[];
  duracao_sessao_min: { min: number; max: number };
  duracao_por_dia_min: DurationPerDayMap | null;
  janela_horario_preferencial: string | null;
  equipamentos: string;
  restricoes_movimento: string[];
  preferencias_rotina: string;
  intervalo_revisao_dias: number | null;
  data_inicio_creatina: string | null;
  usa_creatina: boolean;
  modelo_agente_protocolo: string;
  modelo_assistente_rapido: string;
  created_at: string;
  updated_at: string;
}

export interface PlanVersionRecord {
  id: string;
  version: number;
  schema_version: string;
  created_at: string;
  next_review_date: string | null;
  trigger_event: string;
  plan_json: string;
  original_json?: string;
  report_markdown: string | null;
  summary_diff_markdown: string | null;
  is_active: boolean;
}

export interface WorkoutSessionLog {
  id: string;
  date: string; // YYYY-MM-DD
  plan_version: number;
  sessao_id: string;
  started_at: string; // ISO
  finished_at: string | null;
  paused_at?: string | null;
  accumulated_paused_ms?: number;
  tempo_total_treino_min: number | null;
  override_type_applied: string | null;
  status: 'in_progress' | 'completed' | 'abandoned';
}

export interface ExerciseExecutionLog {
  id: string;
  session_id: string;
  exercicio_id: string;
  substituted_exercicio_id: string | null;
  substitution_reason: string | null;
  ordem_prescrita: number;
  ordem_executada: number;
  concluido_direto: boolean;
  encerramento?: { tipo: 'concluido' | 'antecipado'; registrado_em: string };
  prescribed_sets: number;
  prescribed_reps_min: number;
  prescribed_reps_max: number;
  prescribed_rir_min: number;
  prescribed_rir_max: number;
  prescribed_rest_seg: number;
}

export const setRatings = {
  facil: 'Fácil',
  adequada: 'Adequada',
  dificil: 'Difícil',
  falha_tecnica: 'Perdi a técnica',
} as const;
export type SetRating = keyof typeof setRatings;

export interface SetLog {
  observacao_padrao?: SetRating | null;
  observacao_personalizada?: string | null;
  meta_individual?: IndividualSet;
  id: string;
  exercise_execution_id: string;
  set_index: number;
  tipo_serie: SetType;
  status_serie: SetStatus;
  carga_kg: number | null;
  reps_feitas: number | null;
  rir_real: number | null;
  tempo_execucao_serie_seg: number | null;
  descanso_real_seg: number | null;
  amplitude_rom: RomRating | null;
  fadiga_alta_serie: boolean;
  dor_0_10: number | null;
  red_flags: RedFlag[];
  started_at: string;
  finished_at: string | null;
}

export interface DisabledExerciseRecord {
  exercicio_id: string;
  motivo: string;
  disabled_at: string;
}

export interface CardioLog {
  id: string;
  date: string;
  is_alternativo: boolean;
  origem_registro?: 'manual' | 'cronometro';
  distancia_km?: number | null;
  modalidade: string;
  intensidade: CardioIntensity;
  impacto: CardioImpact;
  relacao_treino: CardioTrainingRelation;
  duracao_meta_min: number;
  duracao_real_seg: number;
  tempo_prolongado_seg: number;
  started_at: string;
  finished_at: string | null;
}

export interface MealFoodItem {
  nome: string;
  porcao_estimada: string;
  carboidrato_g: number;
  fibras_g: number;
  proteina_g: number;
  gordura_g: number;
  calorias_kcal: number;
}

export type MealCategory = 'cafe' | 'almoco' | 'lanche' | 'jantar' | 'ceia' | 'outro';

export interface MealLog {
  id: string;
  date: string;
  logged_at: string;
  nome_refeicao: string;
  carboidrato_g: number;
  fibras_g: number;
  proteina_g: number;
  gordura_g: number;
  calorias_kcal: number;
  origem_registro: MealOrigin;
  confianca_ia: 'baixa' | 'media' | 'alta' | null;
  itens: MealFoodItem[];
  observacao_curta?: string | null;
}

export interface MealFavorite {
  id: string;
  nome_refeicao: string;
  categoria?: MealCategory;
  observacao?: string | null;
  carboidrato_g: number;
  fibras_g: number;
  proteina_g: number;
  gordura_g: number;
  calorias_kcal: number;
  itens: MealFoodItem[];
  created_at: string;
}

export interface PendingAiQueueItem {
  id: string;
  type: 'meal_photo' | 'meal_text';
  target_date: string;
  text_prompt: string | null;
  image_base64: string | null;
  mime_type: string | null;
  status: 'pending' | 'processing' | 'failed';
  error_message: string | null;
  created_at: string;
}

export interface HydrationLog {
  id: string;
  date: string;
  logged_at: string;
  agua_ml: number;
  modo_registro: HydrationMode;
}

export interface SleepLog {
  id: string;
  date: string;
  horas_sono: number;
  qualidade_sono: 1 | 2 | 3 | 4 | 5;
  observacao: string | null;
}

export interface DailyCheckinLog extends ExtraMeasurements {
  id: string;
  date: string;
  fadiga_1_5: 1 | 2 | 3 | 4 | 5 | null;
  nota_excecao_tipo: ExceptionType;
  nota_excecao_texto: string | null;
  creatina_tomada: boolean | null;
  peso_jejum_kg: number | null;
  cintura_cm: number | null;
}

export interface GamificationEvent {
  id: string;
  date: string;
  created_at: string;
  category: 'treino' | 'cardio' | 'macros' | 'hidratacao' | 'sono' | 'autoavaliacao' | 'deload';
  xp: number;
  label: string;
  precision_bonus: boolean;
  session_id?: string | null;
  meal_id?: string | null;
}

export interface GamificationState {
  id: 'default';
  total_xp: number;
  level: number;
  current_streak_days: number;
  longest_streak_days: number;
  badges: string[];
  last_active_date: string | null;
}

export interface AvatarInsight {
  id: string;
  created_at: string;
  source: 'local' | 'gemini';
  mood: 'turbo' | 'pr' | 'calibracao' | 'deload' | 'atencao' | 'neutro';
  message: string;
}

export interface ActiveTimerSnapshot {
  kind: 'workout_set' | 'workout_rest' | 'cardio';
  ref_id: string;
  started_at: string;
  paused_at: string | null;
  accumulated_paused_ms: number;
  target_sec: number;
  cardio_meta?: {
    isAlternativo: boolean;
    modalidade: string;
    intensidade: CardioIntensity;
    impacto: CardioImpact;
    duracaoMetaMin: number;
    prolonging: boolean;
  };
  set_execution?: { started_at: string; elapsed_sec: number };
}

export type ProgressPhotoAngle = 'frente' | 'lado' | 'costas' | 'outro';

export interface ProgressPhotoRecord {
  id: string;
  date: string; // YYYY-MM-DD
  taken_at: string; // ISO timestamp
  image_base64: string;
  mime_type: string;
  angle: ProgressPhotoAngle;
  note: string | null;
}
