import type {
  ActiveTimerSnapshot,
  AvatarInsight,
  CardioLog,
  DailyCheckinLog,
  DisabledExerciseRecord,
  ExerciseExecutionLog,
  GamificationEvent,
  GamificationState,
  HydrationLog,
  MealFavorite,
  MealLog,
  PendingAiQueueItem,
  PlanVersionRecord,
  ProgressPhotoRecord,
  SetLog,
  SleepLog,
  UserProfile,
  WorkoutSessionLog,
} from '@/core/types/logs';

export type ClinicalFlagStatus = 'alerta_amarelo' | 'alerta_vermelho' | 'liberado_manualmente';

export interface ClinicalFlagRecord {
  exercicio_id: string;
  status: ClinicalFlagStatus;
  updated_at: string;
  note: string | null;
}

export interface HyproDatabaseSnapshot {
  user_profile: UserProfile | null;
  plan_versions: PlanVersionRecord[];
  disabled_exercises: DisabledExerciseRecord[];
  clinical_flags: ClinicalFlagRecord[];
  workout_sessions: WorkoutSessionLog[];
  exercise_executions: ExerciseExecutionLog[];
  set_logs: SetLog[];
  cardio_logs: CardioLog[];
  meal_logs: MealLog[];
  meal_favorites: MealFavorite[];
  pending_ai_queue: PendingAiQueueItem[];
  hydration_logs: HydrationLog[];
  sleep_logs: SleepLog[];
  daily_checkins: DailyCheckinLog[];
  gamification_state: GamificationState;
  gamification_events: GamificationEvent[];
  avatar_insights: AvatarInsight[];
  progress_photos: ProgressPhotoRecord[];
  active_timer: ActiveTimerSnapshot | null;
}

export function createDefaultGamificationState(): GamificationState {
  return {
    id: 'default',
    total_xp: 0,
    level: 1,
    current_streak_days: 0,
    longest_streak_days: 0,
    badges: [],
    last_active_date: null,
  };
}

export function createEmptyDatabaseSnapshot(): HyproDatabaseSnapshot {
  return {
    user_profile: null,
    plan_versions: [],
    disabled_exercises: [],
    clinical_flags: [],
    workout_sessions: [],
    exercise_executions: [],
    set_logs: [],
    cardio_logs: [],
    meal_logs: [],
    meal_favorites: [],
    pending_ai_queue: [],
    hydration_logs: [],
    sleep_logs: [],
    daily_checkins: [],
    gamification_state: createDefaultGamificationState(),
    gamification_events: [],
    avatar_insights: [],
    progress_photos: [],
    active_timer: null,
  };
}

export interface WorkoutSessionDeleteOptions {
  clearActiveTimer?: boolean;
  gamificationState?: GamificationState;
  removeGamificationEventIds?: string[];
  clinicalFlagsToReplace?: ClinicalFlagRecord[];
}

export interface MealLogDeleteOptions {
  gamificationState?: GamificationState;
  removeGamificationEventIds?: string[];
}

export interface HyproRepository {
  // 1. User Profile
  getUserProfile(): Promise<UserProfile | null>;
  saveUserProfile(profile: UserProfile, checkin?: DailyCheckinLog): Promise<void>;

  // 2. Plan Versions
  getPlanVersions(): Promise<PlanVersionRecord[]>;
  getActivePlanVersion(): Promise<PlanVersionRecord | null>;
  savePlanVersion(record: PlanVersionRecord, profile?: UserProfile, checkin?: DailyCheckinLog): Promise<void>;
  setActivePlanVersion(versionId: string): Promise<void>;

  // 3. Disabled Exercises (synced with exercicios_bloqueados on review/replan)
  setExerciseDisabled(exercicioId: string, disabled: boolean, motivo?: string): Promise<void>;
  getDisabledExercises(): Promise<DisabledExerciseRecord[]>;

  // 4. Clinical Flags
  saveClinicalFlag(flag: ClinicalFlagRecord): Promise<void>;
  deleteClinicalFlag(exercicioId: string): Promise<void>;
  getClinicalFlags(): Promise<ClinicalFlagRecord[]>;

  // 5. Workout Sessions
  saveWorkoutSession(session: WorkoutSessionLog, initialExercises?: ExerciseExecutionLog[]): Promise<void>;
  deleteWorkoutSession(sessionId: string, options?: WorkoutSessionDeleteOptions): Promise<void>;
  getWorkoutSessions(fromDate?: string, toDate?: string): Promise<WorkoutSessionLog[]>;
  getWorkoutSessionById(id: string): Promise<WorkoutSessionLog | null>;

  // 6. Exercise Executions
  saveExerciseOrder(rows: ExerciseExecutionLog[]): Promise<void>;
  saveExerciseExecution(execution: ExerciseExecutionLog, endTimer?: { rest?: SetLog }): Promise<void>;
  getExerciseExecutionsBySession(sessionId: string): Promise<ExerciseExecutionLog[]>;
  getAllExerciseExecutions(): Promise<ExerciseExecutionLog[]>;

  // 7. Set Logs
  saveSetLog(setLog: SetLog): Promise<void>;
  deleteSetLog(id: string): Promise<void>;
  getSetLogsByExecution(executionId: string): Promise<SetLog[]>;
  getAllSetLogs(): Promise<SetLog[]>;
  getLastWorkingLoadsByExercise(): Promise<Record<string, number>>;

  // 8. Cardio Logs
  saveCardioLog(log: CardioLog): Promise<void>;
  getCardioLogs(fromDate?: string, toDate?: string): Promise<CardioLog[]>;

  // 9. Meal Logs
  saveMealLog(log: MealLog): Promise<void>;
  deleteMealLog(id: string, options?: MealLogDeleteOptions): Promise<void>;
  getMealLogs(fromDate?: string, toDate?: string): Promise<MealLog[]>;

  // 10. Meal Favorites
  saveMealFavorite(favorite: MealFavorite): Promise<void>;
  deleteMealFavorite(id: string): Promise<void>;
  getMealFavorites(): Promise<MealFavorite[]>;

  // 11. Pending AI Offline Queue
  enqueuePendingAiItem(item: PendingAiQueueItem): Promise<void>;
  updatePendingAiItem(item: PendingAiQueueItem): Promise<void>;
  removePendingAiItem(id: string): Promise<void>;
  getPendingAiQueue(): Promise<PendingAiQueueItem[]>;

  // 12. Hydration Logs
  saveHydrationLog(log: HydrationLog): Promise<void>;
  deleteHydrationLog(id: string): Promise<void>;
  getHydrationLogs(fromDate?: string, toDate?: string): Promise<HydrationLog[]>;

  // 13. Sleep Logs (unique per date)
  saveSleepLog(log: SleepLog): Promise<void>;
  getSleepLogs(fromDate?: string, toDate?: string): Promise<SleepLog[]>;

  // 14. Daily Checkins (unique per date)
  saveDailyCheckin(log: DailyCheckinLog): Promise<void>;
  getDailyCheckins(fromDate?: string, toDate?: string): Promise<DailyCheckinLog[]>;

  // 15. Gamification State & Events
  getGamificationState(): Promise<GamificationState>;
  saveGamificationState(state: GamificationState): Promise<void>;
  addGamificationEvent(event: GamificationEvent): Promise<void>;
  saveGamificationAward(state: GamificationState, event: GamificationEvent): Promise<void>;
  getGamificationEvents(): Promise<GamificationEvent[]>;

  // 16. Avatar Insights
  saveAvatarInsight(insight: AvatarInsight): Promise<void>;
  getAvatarInsights(limit?: number): Promise<AvatarInsight[]>;

  // 17. Local Progress Photos (100% offline/on-device)
  saveProgressPhoto(photo: ProgressPhotoRecord): Promise<void>;
  deleteProgressPhoto(id: string): Promise<void>;
  getProgressPhotos(): Promise<ProgressPhotoRecord[]>;

  // Active Timer Persistence (background/reload safe)
  saveActiveTimer(timer: ActiveTimerSnapshot): Promise<void>;
  getActiveTimer(): Promise<ActiveTimerSnapshot | null>;
  clearActiveTimer(): Promise<void>;

  // Lifecycle & Atomic Snapshot Export / Import
  getLoadError?(): Error | null;
  closeConnection?(): Promise<void>;
  exportSnapshot(): Promise<HyproDatabaseSnapshot>;
  replaceAllData(snapshot: HyproDatabaseSnapshot): Promise<void>;
  clearAll(): Promise<void>;
}
